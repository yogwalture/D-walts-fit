/**
 * Insights.
 *
 * The figures here are rates, and a rate is wrong in two directions. It can
 * be wrong by counting something that did not happen -- a membership called
 * renewed because the member bought another one a year later -- and it can
 * be wrong by printing 0% for a month in which nothing happened at all,
 * which tells an owner they lost everybody.
 *
 * Both of those are what these tests pin down, along with the thing every
 * tenant-scoped query has to prove: one gym's renewal rate is not quietly
 * computed over another gym's memberships.
 */

import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { authPrisma, withTenant } from '@gym/db';
import {
  registerGym,
  createSession,
  resolveSession,
  createMember,
  createPlan,
  sellMembership,
  getInsights,
  perMember,
  rate,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = 'correct horse battery staple 47';

type Ctx = { organizationId: string; userId: string };
type Perms = Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];

const createdOrgIds: string[] = [];
const phone = () => `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`;

let a: { ctx: Ctx; perms: Perms; planId: string };
let b: { ctx: Ctx; perms: Perms; planId: string };

async function makeGym(label: string) {
  const gym = await registerGym({
    gymName: `${label} ${unique()}`,
    ownerName: `${label} Owner`,
    email: `insights.${unique()}@example.com`,
    phone: phone(),
    password: PASSWORD,
    planKey: 'PROFESSIONAL',
    acceptedTerms: true,
    ipAddress: nextTestAddress(),
  });
  createdOrgIds.push(gym.organizationId);

  const ctx: Ctx = { organizationId: gym.organizationId, userId: gym.userId };
  const session = await createSession(authPrisma, {
    userId: gym.userId,
    organizationId: gym.organizationId,
    type: 'WEB',
  });
  const perms = (await resolveSession(authPrisma, session.token)).actor.permissions;

  const plan = await createPlan(ctx, perms, {
    name: 'Monthly',
    durationUnit: 'MONTH',
    durationValue: 1,
    price: '1000',
  } as any);

  return { ctx, perms, planId: plan.id };
}

/** A member whose first membership ended `daysAgo` days ago. */
async function memberWhoseMembershipEnded(
  gym: { ctx: Ctx; perms: Perms; planId: string },
  daysAgo: number,
) {
  const member = await createMember(gym.ctx, gym.perms, {
    firstName: `M${unique()}`,
    phone: phone(),
    allowDuplicate: true,
  } as any);

  const sold = await sellMembership(gym.ctx, gym.perms, {
    memberId: member.id,
    planId: gym.planId,
    payment: { amount: '1000', method: 'CASH' },
  } as any);

  // Backdated directly: the service will not sell a membership that has
  // already ended, and the point of the fixture is a membership that has.
  const ended = new Date();
  ended.setUTCDate(ended.getUTCDate() - daysAgo);
  await withTenant(gym.ctx, async (tx) => {
    await tx.subscription.update({
      where: { id: sold.subscriptionId },
      data: { endDate: ended, status: 'EXPIRED' },
    });
  });

  return { memberId: member.id, subscriptionId: sold.subscriptionId };
}

beforeAll(async () => {
  a = await makeGym('Insights Gym');
  b = await makeGym('Other Gym');
}, 60_000);

afterAll(async () => {
  for (const id of createdOrgIds) {
    await db.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await db.$disconnect();
});

describe('a gym with no history', () => {
  it('returns the months asked for, at zero, rather than an empty list', async () => {
    const empty = await makeGym('Empty Gym');
    const insights = await getInsights(empty.ctx, empty.perms, { months: 6 });

    expect(insights.months).toHaveLength(6);
    expect(insights.months.every((m) => m.expired === 0 && m.renewed === 0)).toBe(true);
    expect(insights.rhythmIsEmpty).toBe(true);
  });

  it('carries every weekday and every hour, so a chart has no holes', async () => {
    const empty = await makeGym('Gapless Gym');
    const insights = await getInsights(empty.ctx, empty.perms, {});

    expect(insights.byWeekday).toHaveLength(7);
    expect(insights.byHour).toHaveLength(24);
    expect(insights.byWeekday.every((d) => d.visits === 0)).toBe(true);
  });
});

describe('what counts as a renewal', () => {
  it('counts a membership the member replaced soon after it ended', async () => {
    const gym = await makeGym('Renewing Gym');
    const { memberId } = await memberWhoseMembershipEnded(gym, 10);

    // Replaced now, which is inside the thirty days after it ended.
    await sellMembership(gym.ctx, gym.perms, {
      memberId,
      planId: gym.planId,
      payment: { amount: '1000', method: 'CASH' },
    } as any);

    const insights = await getInsights(gym.ctx, gym.perms, { months: 6 });
    const expired = insights.months.reduce((sum, m) => sum + m.expired, 0);
    const renewed = insights.months.reduce((sum, m) => sum + m.renewed, 0);

    expect(expired).toBe(1);
    expect(renewed).toBe(1);
  });

  it('does not count one they replaced two months later', async () => {
    const gym = await makeGym('Lapsed Gym');
    const { memberId } = await memberWhoseMembershipEnded(gym, 70);

    // Seventy days after it ended is somebody coming back, not renewing.
    // Counting it as a renewal would make a gym that loses people for two
    // months at a time look like one that never loses anybody.
    await sellMembership(gym.ctx, gym.perms, {
      memberId,
      planId: gym.planId,
      payment: { amount: '1000', method: 'CASH' },
    } as any);

    const insights = await getInsights(gym.ctx, gym.perms, { months: 6 });
    const expired = insights.months.reduce((sum, m) => sum + m.expired, 0);
    const renewed = insights.months.reduce((sum, m) => sum + m.renewed, 0);

    expect(expired).toBe(1);
    expect(renewed).toBe(0);
  });
});

describe('one gym’s rates are not another gym’s', () => {
  it('counts only the asking gym’s memberships', async () => {
    const { memberId } = await memberWhoseMembershipEnded(a, 10);
    await sellMembership(a.ctx, a.perms, {
      memberId,
      planId: a.planId,
      payment: { amount: '1000', method: 'CASH' },
    } as any);

    await memberWhoseMembershipEnded(b, 10);

    const mine = await getInsights(a.ctx, a.perms, { months: 6 });
    const theirs = await getInsights(b.ctx, b.perms, { months: 6 });

    const sum = (rows: typeof mine.months, key: 'expired' | 'renewed') =>
      rows.reduce((total, m) => total + m[key], 0);

    expect(sum(mine.months, 'expired')).toBe(1);
    expect(sum(mine.months, 'renewed')).toBe(1);

    // The other gym has an expiry of its own and no renewal. If the query
    // leaked, both would read the same.
    expect(sum(theirs.months, 'expired')).toBe(1);
    expect(sum(theirs.months, 'renewed')).toBe(0);
  });
});

describe('a rate with nothing to measure', () => {
  it('is null rather than zero', () => {
    // 0% and "no data" look the same on a chart and mean opposite things.
    expect(rate(0, 0)).toBeNull();
    expect(rate(0, 4)).toBe(0);
    expect(rate(3, 4)).toBe(75);
    expect(perMember(5000, 0)).toBeNull();
    expect(perMember(5000, 10)).toBe(500);
  });

  it('rounds to one decimal, so a rate reads as a rate', () => {
    expect(rate(1, 3)).toBe(33.3);
  });
});

describe('the window is bounded', () => {
  it('refuses to be asked for a decade of months', async () => {
    const insights = await getInsights(a.ctx, a.perms, { months: 500, windowDays: 9999 });
    expect(insights.months.length).toBe(24);
    expect(insights.windowDays).toBe(365);
  });
});
