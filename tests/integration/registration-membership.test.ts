/**
 * Selling a membership at the moment someone registers.
 *
 * Reception used to register a member and then go somewhere else to sell
 * them a plan, which is two screens for one conversation at the desk. The
 * registration now carries an optional membership, with a discount code and
 * a running price.
 *
 * The tests that matter most here are not about the form. They are about
 * the quote and the sale agreeing. Those were two separate implementations
 * of the discount rules: the sale enforced validity dates, usage caps and
 * which plans a coupon covers, and the quote enforced none of them and
 * silently treated an unusable code as no code at all. So the desk could be
 * shown one number and the till could charge another.
 */

import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { authPrisma, getJobsClient, withTenant } from '@gym/db';
import {
  registerGym,
  createSession,
  resolveSession,
  createMember,
  createPlan,
  quotePlan,
  sellMembership,
  type ResolvedPermissions,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const db = getJobsClient() as unknown as PrismaClient;

let ctx: { organizationId: string; userId: string };
let owner: ResolvedPermissions;
let planId: string;
let noDiscountPlanId: string;
const createdOrgIds: string[] = [];

const unique = () => `${Date.now()}${Math.floor(Math.random() * 10_000)}`;

beforeAll(async () => {
  const gym = await registerGym({
    gymName: `Quote Gym ${unique()}`,
    ownerName: 'Quote Owner',
    email: `quote-${unique()}@example.invalid`,
    phone: '9876530000',
    password: 'correct horse battery staple 47',
    planKey: 'PROFESSIONAL' as never,
    acceptedTerms: true,
    ipAddress: nextTestAddress(),
  });
  createdOrgIds.push(gym.organizationId);
  ctx = { organizationId: gym.organizationId, userId: gym.userId };

  const session = await createSession(authPrisma, {
    userId: gym.userId,
    organizationId: gym.organizationId,
    type: 'WEB',
  });
  owner = (await resolveSession(authPrisma, session.token)).actor.permissions;

  const rate = await db.taxRate.findFirstOrThrow({
    where: { organizationId: gym.organizationId },
  });

  const plan = await createPlan(ctx, owner, {
    name: 'Quarterly',
    durationUnit: 'MONTH',
    durationValue: 3,
    price: '6000.00',
    taxRateId: rate.id,
    priceIncludesTax: true,
    graceDays: 3,
  });
  planId = plan.id;

  const strict = await createPlan(ctx, owner, {
    name: 'Fixed price',
    durationUnit: 'MONTH',
    durationValue: 1,
    price: '2000.00',
    taxRateId: rate.id,
    priceIncludesTax: true,
    graceDays: 0,
    discountAllowed: false,
  });
  noDiscountPlanId = strict.id;
});

afterAll(async () => {
  for (const organizationId of createdOrgIds) {
    await db.organization.deleteMany({ where: { id: organizationId } });
  }
});

/** A coupon, written straight to the table the rules read. */
const makeDiscount = async (overrides: Record<string, unknown>) =>
  withTenant(ctx, (tx) =>
    tx.discount.create({
      data: {
        organizationId: ctx.organizationId,
        code: `D${unique()}`.slice(0, 20),
        name: 'Test discount',
        discountType: 'PERCENTAGE',
        value: '10',
        isActive: true,
        ...overrides,
      },
      select: { id: true, code: true },
    }),
  );

const newMember = async (name: string) =>
  createMember(ctx, owner, {
    firstName: name,
    phone: `98${Math.floor(10_000_000 + Math.random() * 89_999_999)}`,
  });

describe('the quote and the till agree', () => {
  it('takes the same amount off as the sale does', async () => {
    const coupon = await makeDiscount({});
    const quote = await quotePlan(ctx, { planId, discountCode: coupon.code });

    const member = await newMember('Agreeing');
    const sale = await sellMembership(ctx, owner, {
      memberId: member.id,
      planId,
      discountCode: coupon.code,
    });

    expect(quote.discount).toBe('600.00');
    expect(sale.total).toBe(quote.total);
  });

  it('refuses an expired code rather than quietly quoting full price', async () => {
    const expired = await makeDiscount({
      validUntil: new Date('2020-01-01T00:00:00.000Z'),
    });
    await expect(quotePlan(ctx, { planId, discountCode: expired.code })).rejects.toThrow(
      /expired/i,
    );
  });

  it('refuses a code that does not cover this plan', async () => {
    const elsewhere = await makeDiscount({ applicablePlanIds: [noDiscountPlanId] });
    await expect(quotePlan(ctx, { planId, discountCode: elsewhere.code })).rejects.toThrow(
      /does not apply/i,
    );
  });

  it('refuses a code that has been used up', async () => {
    const spent = await makeDiscount({ maxUses: 1, usedCount: 1 });
    await expect(quotePlan(ctx, { planId, discountCode: spent.code })).rejects.toThrow(
      /fully used/i,
    );
  });

  it('refuses a code on a plan that takes no discounts', async () => {
    const coupon = await makeDiscount({});
    await expect(
      quotePlan(ctx, { planId: noDiscountPlanId, discountCode: coupon.code }),
    ).rejects.toThrow(/does not accept discounts/i);
  });

  it('refuses a code that does not exist', async () => {
    await expect(quotePlan(ctx, { planId, discountCode: 'NOPE-NOT-REAL' })).rejects.toThrow(
      /not valid/i,
    );
  });

  it('quotes without spending a single-use coupon', async () => {
    const once = await makeDiscount({ maxUses: 1 });

    const first = await quotePlan(ctx, { planId, discountCode: once.code });
    const second = await quotePlan(ctx, { planId, discountCode: once.code });
    expect(second.total).toBe(first.total);

    // Still sellable: comparing two plans at the desk must not burn the code.
    const member = await newMember('Comparer');
    const sale = await sellMembership(ctx, owner, {
      memberId: member.id,
      planId,
      discountCode: once.code,
    });
    // The price quoted twice beforehand is the price actually charged.
    expect(sale.total).toBe(first.total);

    // And now it is spent, so the next sale cannot have it.
    const another = await newMember('TooLate');
    await expect(
      sellMembership(ctx, owner, { memberId: another.id, planId, discountCode: once.code }),
    ).rejects.toThrow(/fully used/i);
  });

  it('prices a negotiated override the same way both sides', async () => {
    const quote = await quotePlan(ctx, { planId, overridePrice: '5000.00' });
    const member = await newMember('Negotiated');
    const sale = await sellMembership(ctx, owner, {
      memberId: member.id,
      planId,
      overridePrice: '5000.00',
    });
    expect(sale.total).toBe(quote.total);
  });
});
