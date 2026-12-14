/**
 * Member referrals.
 *
 * The behaviours worth pinning down are the ones that cost a gym money or
 * an argument: a member must not be able to earn the same reward twice, a
 * reward must not be payable before the friend has actually joined, and the
 * free days must land on the referrer's own membership rather than being
 * recorded as granted and never applied.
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
  recordReferral,
  listReferrals,
  getReferralSummary,
  grantReferralReward,
  markReferralJoined,
  markReferralLost,
  convertLead,
  listLeads,
  AppError,
} from '@gym/core';
import { recordReferralInput, grantReferralRewardInput } from '@gym/contracts';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = 'correct horse battery staple 47';

let ctx: { organizationId: string; userId: string };
let owner: Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];
let planId: string;
const createdOrgIds: string[] = [];

const phone = () => `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`;

const member = async (first = `M${unique()}`) =>
  createMember(ctx, owner, { firstName: first, phone: phone(), allowDuplicate: true } as any);

/** A member with a live membership, which is what free days attach to. */
async function payingMember(first = `P${unique()}`) {
  const m = await member(first);
  await sellMembership(ctx, owner, {
    memberId: m.id,
    planId,
    payment: { amount: '1000', method: 'CASH' },
  } as any);
  return m;
}

beforeAll(async () => {
  const gym = await registerGym({
    gymName: `Referral Gym ${unique()}`,
    ownerName: 'Referral Owner',
    email: `referral.${unique()}@example.com`,
    phone: '9876534444',
    password: PASSWORD,
    planKey: 'PROFESSIONAL',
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

  const plan = await createPlan(ctx, owner, {
    name: 'Monthly',
    durationUnit: 'MONTH',
    durationValue: 1,
    price: '1000',
  } as any);
  planId = plan.id;
});

afterAll(async () => {
  for (const id of createdOrgIds) {
    await db.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await db.$disconnect();
});

describe('recording a referral', () => {
  it('creates an enquiry so the friend appears in the follow-up list', async () => {
    const referrer = await member('Anil');
    const friendPhone = phone();

    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Sunil',
      friendPhone,
    });

    expect(referral.leadId).toBeTruthy();

    const { rows } = await listLeads(ctx, owner, { page: 1, pageSize: 50, search: friendPhone });
    const lead = rows.find((r) => r.phone === friendPhone);
    expect(lead).toBeDefined();
    expect(lead!.source).toBe('REFERRAL');
  });

  it('refuses the same member naming the same number twice', async () => {
    const referrer = await member();
    const friendPhone = phone();

    await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'First time',
      friendPhone,
    });

    await expect(
      recordReferral(ctx, owner, {
        referrerMemberId: referrer.id,
        friendName: 'Second time',
        friendPhone,
      }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_REFERRAL' });
  });

  it('lets two different members refer the same person', async () => {
    const a = await member();
    const b = await member();
    const friendPhone = phone();

    await recordReferral(ctx, owner, {
      referrerMemberId: a.id,
      friendName: 'Popular friend',
      friendPhone,
    });
    const second = await recordReferral(ctx, owner, {
      referrerMemberId: b.id,
      friendName: 'Popular friend',
      friendPhone,
    });

    expect(second.id).toBeTruthy();
  });

  it('reuses an open enquiry rather than creating a second row for one person', async () => {
    const a = await member();
    const b = await member();
    const friendPhone = phone();

    const first = await recordReferral(ctx, owner, {
      referrerMemberId: a.id,
      friendName: 'Shared',
      friendPhone,
    });
    const second = await recordReferral(ctx, owner, {
      referrerMemberId: b.id,
      friendName: 'Shared',
      friendPhone,
    });

    expect(second.leadId).toBe(first.leadId);
  });

  it('refuses to refer somebody who is already a member', async () => {
    const referrer = await member();
    const existing = await member();
    const existingPhone = await withTenant(ctx, (tx) =>
      tx.member.findUniqueOrThrow({ where: { id: existing.id }, select: { phone: true } }),
    );

    await expect(
      recordReferral(ctx, owner, {
        referrerMemberId: referrer.id,
        friendName: 'Already here',
        friendPhone: existingPhone.phone,
      }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_REFERRAL' });
  });

  it('reports an unknown referrer as not found', async () => {
    await expect(
      recordReferral(ctx, owner, {
        referrerMemberId: '00000000-0000-0000-0000-0000000000ff',
        friendName: 'Nobody',
        friendPhone: phone(),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('the enquiry pipeline closing the loop', () => {
  it('marks the referral as joined when its lead is converted', async () => {
    const referrer = await member();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Converts',
      friendPhone: phone(),
    });

    await convertLead(ctx, owner, { leadId: referral.leadId, allowDuplicate: true });

    const { rows } = await listReferrals(ctx, owner, { referrerMemberId: referrer.id });
    const row = rows.find((r) => r.id === referral.id);
    expect(row!.status).toBe('JOINED');
    expect(row!.joinedAt).not.toBeNull();
    expect(row!.referredMember).not.toBeNull();
  });
});

describe('paying the referrer', () => {
  it('adds the free days to the referrer’s own membership', async () => {
    const referrer = await payingMember();
    const before = await withTenant(ctx, (tx) =>
      tx.member.findUniqueOrThrow({
        where: { id: referrer.id },
        select: { membershipExpiresAt: true },
      }),
    );

    const friend = await member();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Joiner',
      friendPhone: phone(),
    });
    await markReferralJoined(ctx, owner, { referralId: referral.id, referredMemberId: friend.id });

    const result = await grantReferralReward(ctx, owner, { referralId: referral.id, days: 10 });
    expect(result.status).toBe('REWARDED');

    const after = await withTenant(ctx, (tx) =>
      tx.member.findUniqueOrThrow({
        where: { id: referrer.id },
        select: { membershipExpiresAt: true },
      }),
    );

    const added =
      (after.membershipExpiresAt!.getTime() - before.membershipExpiresAt!.getTime()) / 86_400_000;
    expect(Math.round(added)).toBe(10);
  });

  it('refuses to pay twice for one referral', async () => {
    const referrer = await payingMember();
    const friend = await member();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Paid once',
      friendPhone: phone(),
    });
    await markReferralJoined(ctx, owner, { referralId: referral.id, referredMemberId: friend.id });
    await grantReferralReward(ctx, owner, { referralId: referral.id, days: 7 });

    await expect(
      grantReferralReward(ctx, owner, { referralId: referral.id, days: 7 }),
    ).rejects.toMatchObject({ code: 'ALREADY_REWARDED' });
  });

  it('refuses to pay for a friend who has not joined', async () => {
    const referrer = await payingMember();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Still thinking',
      friendPhone: phone(),
    });

    await expect(
      grantReferralReward(ctx, owner, { referralId: referral.id, days: 7 }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('refuses to pay for a friend who decided against it', async () => {
    const referrer = await payingMember();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Walked away',
      friendPhone: phone(),
    });
    await markReferralLost(ctx, owner, { referralId: referral.id, reason: 'Too far' });

    await expect(
      grantReferralReward(ctx, owner, { referralId: referral.id, days: 7 }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('says so when the referrer has no membership to add days to', async () => {
    const referrer = await member();
    const friend = await member();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Joined anyway',
      friendPhone: phone(),
    });
    await markReferralJoined(ctx, owner, { referralId: referral.id, referredMemberId: friend.id });

    await expect(
      grantReferralReward(ctx, owner, { referralId: referral.id, days: 7 }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('leaves the referral unrewarded when the days could not be granted', async () => {
    const referrer = await member();
    const friend = await member();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'No membership',
      friendPhone: phone(),
    });
    await markReferralJoined(ctx, owner, { referralId: referral.id, referredMemberId: friend.id });
    await grantReferralReward(ctx, owner, { referralId: referral.id, days: 7 }).catch(() => undefined);

    const { rows } = await listReferrals(ctx, owner, { referrerMemberId: referrer.id });
    expect(rows.find((r) => r.id === referral.id)!.status).toBe('JOINED');
  });

  it('refuses a reward of nought days', async () => {
    const referrer = await payingMember();
    const friend = await member();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Zero',
      friendPhone: phone(),
    });
    await markReferralJoined(ctx, owner, { referralId: referral.id, referredMemberId: friend.id });

    await expect(
      grantReferralReward(ctx, owner, { referralId: referral.id, days: 0 }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('refuses a reward longer than a year', async () => {
    const referrer = await payingMember();
    const friend = await member();
    const referral = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Typo',
      friendPhone: phone(),
    });
    await markReferralJoined(ctx, owner, { referralId: referral.id, referredMemberId: friend.id });

    await expect(
      grantReferralReward(ctx, owner, { referralId: referral.id, days: 4000 }),
    ).rejects.toBeInstanceOf(AppError);
  });
});

describe('the summary', () => {
  it('counts each state and totals the days actually given', async () => {
    const referrer = await payingMember();
    const friend = await member();

    const rewarded = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Rewarded',
      friendPhone: phone(),
    });
    await markReferralJoined(ctx, owner, { referralId: rewarded.id, referredMemberId: friend.id });
    await grantReferralReward(ctx, owner, { referralId: rewarded.id, days: 15 });

    await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Waiting',
      friendPhone: phone(),
    });

    const lost = await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Lost',
      friendPhone: phone(),
    });
    await markReferralLost(ctx, owner, { referralId: lost.id });

    const summary = await getReferralSummary(ctx, owner, { referrerMemberId: referrer.id });
    expect(summary.rewarded).toBe(1);
    expect(summary.pending).toBe(1);
    expect(summary.lost).toBe(1);
    expect(summary.rewardDaysGiven).toBe(15);
  });

  it('filters the list by status', async () => {
    const referrer = await member();
    await recordReferral(ctx, owner, {
      referrerMemberId: referrer.id,
      friendName: 'Pending one',
      friendPhone: phone(),
    });

    const { rows } = await listReferrals(ctx, owner, {
      referrerMemberId: referrer.id,
      status: 'REWARDED',
    });
    expect(rows).toHaveLength(0);
  });
});

describe('what the schemas accept', () => {
  it('requires a name and a usable phone number', () => {
    expect(
      recordReferralInput.safeParse({
        referrerMemberId: '00000000-0000-0000-0000-0000000000aa',
        friendName: '  ',
        friendPhone: '9876543210',
      }).success,
    ).toBe(false);

    expect(
      recordReferralInput.safeParse({
        referrerMemberId: '00000000-0000-0000-0000-0000000000aa',
        friendName: 'Someone',
        friendPhone: '12',
      }).success,
    ).toBe(false);
  });

  it('takes the days as a number even when a form sends a string', () => {
    const parsed = grantReferralRewardInput.safeParse({
      referralId: '00000000-0000-0000-0000-0000000000aa',
      days: '14',
    });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.days).toBe(14);
  });

  it('rejects a fractional number of days', () => {
    expect(
      grantReferralRewardInput.safeParse({
        referralId: '00000000-0000-0000-0000-0000000000aa',
        days: 2.5,
      }).success,
    ).toBe(false);
  });

  it('leaves the optional note out rather than turning it into NaN', () => {
    const parsed = grantReferralRewardInput.safeParse({
      referralId: '00000000-0000-0000-0000-0000000000aa',
      days: 7,
    });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.note).toBeUndefined();
  });
});
