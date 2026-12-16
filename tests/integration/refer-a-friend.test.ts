/**
 * Refer and earn, from the member's side.
 *
 * One idea decides this file, the same one the rest of the portal rests on:
 * the referring member comes from the session and never from an argument.
 * A form that accepted a referrer id would let any member credit a referral
 * to anybody, and no permission check fixes that -- the permission would be
 * perfectly real.
 *
 * The other thing worth pinning down is the ceiling. This form writes rows
 * into the gym's enquiry list from outside the gym, and a form that does
 * that without a bound is a way to put four hundred invented names in front
 * of the front desk.
 */

import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { authPrisma } from '@gym/db';
import {
  registerGym,
  createSession,
  resolveSession,
  createMember,
  createPlan,
  sellMembership,
  requestMemberOtp,
  verifyMemberOtp,
  listLeads,
  listReferrals,
  grantReferralReward,
  markReferralJoined,
  myReferrals,
  referFriendAsMember,
  AppError,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = 'correct horse battery staple 47';
const createdOrgIds: string[] = [];
const phone = () => `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`;

type Signed = {
  ctx: { organizationId: string; userId: string; memberId: string };
  permissions: Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];
};

let gym: {
  ctx: { organizationId: string; userId: string };
  slug: string;
  owner: Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];
  planId: string;
};
let anil: Signed;
let sunita: Signed;

async function makeGym(label: string) {
  const registered = await registerGym({
    gymName: `${label} ${unique()}`,
    ownerName: `${label} Owner`,
    email: `refer.${unique()}@example.com`,
    phone: phone(),
    password: PASSWORD,
    planKey: 'PROFESSIONAL',
    acceptedTerms: true,
    ipAddress: nextTestAddress(),
  });
  createdOrgIds.push(registered.organizationId);

  const ctx = { organizationId: registered.organizationId, userId: registered.userId };
  const session = await createSession(authPrisma, {
    userId: registered.userId,
    organizationId: registered.organizationId,
    type: 'WEB',
  });
  const owner = (await resolveSession(authPrisma, session.token)).actor.permissions;

  const plan = await createPlan(ctx, owner, {
    name: 'Monthly',
    durationUnit: 'MONTH',
    durationValue: 1,
    price: '1000',
  } as any);

  return { ctx, slug: registered.organizationSlug, owner, planId: plan.id };
}

/** A paying member, signed in the way the portal signs them in. */
async function payingMemberSignedIn(
  home: Awaited<ReturnType<typeof makeGym>>,
  firstName: string,
): Promise<Signed> {
  const memberPhone = phone();
  const member = await createMember(home.ctx, home.owner, {
    firstName,
    phone: memberPhone,
    allowDuplicate: true,
  } as any);

  await sellMembership(home.ctx, home.owner, {
    memberId: member.id,
    planId: home.planId,
    payment: { amount: '1000', method: 'CASH' },
  } as any);

  const request = await requestMemberOtp({
    identifier: memberPhone,
    organizationSlug: home.slug,
  });
  const login = await verifyMemberOtp({
    identifier: memberPhone,
    organizationSlug: home.slug,
    code: request.code!,
  });
  const resolved = await resolveSession(authPrisma, login.session.token);

  return {
    ctx: {
      organizationId: login.organizationId,
      userId: login.userId,
      memberId: resolved.actor.memberId!,
    },
    permissions: resolved.actor.permissions,
  };
}

beforeAll(async () => {
  gym = await makeGym('Refer Gym');
  anil = await payingMemberSignedIn(gym, 'Anil');
  sunita = await payingMemberSignedIn(gym, 'Sunita');
}, 90_000);

afterAll(async () => {
  for (const id of createdOrgIds) {
    await db.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await db.$disconnect();
});

describe('a member referring somebody', () => {
  it('puts the friend into the gym’s enquiry list', async () => {
    const friendPhone = phone();

    await referFriendAsMember(anil.ctx, anil.permissions, {
      friendName: 'Ravi',
      friendPhone,
    });

    // The point of riding the normal pipeline: reception sees it beside
    // every other enquiry rather than in a second place they must remember.
    const { rows } = await listLeads(gym.ctx, gym.owner, {
      page: 1,
      pageSize: 50,
      search: friendPhone,
    });
    const lead = rows.find((row) => row.phone === friendPhone);
    expect(lead).toBeTruthy();
    expect(lead?.source).toBe('REFERRAL');
  });

  it('shows it back to the member who made it', async () => {
    const friendPhone = phone();
    await referFriendAsMember(anil.ctx, anil.permissions, {
      friendName: 'Meera',
      friendPhone,
    });

    const mine = await myReferrals(anil.ctx, anil.permissions);
    const row = mine.rows.find((r) => r.friendName === 'Meera');
    expect(row).toBeTruthy();
    expect(row?.status).toBe('PENDING');
  });

  it('masks the friend’s number, which is somebody else’s', async () => {
    const friendPhone = phone();
    await referFriendAsMember(anil.ctx, anil.permissions, {
      friendName: 'Kiran',
      friendPhone,
    });

    const mine = await myReferrals(anil.ctx, anil.permissions);
    const row = mine.rows.find((r) => r.friendName === 'Kiran');

    expect(row?.friendPhone).not.toBe(friendPhone);
    expect(row?.friendPhone).toContain(friendPhone.slice(-4));
  });

  it('refuses the same number twice', async () => {
    const friendPhone = phone();
    await referFriendAsMember(anil.ctx, anil.permissions, {
      friendName: 'Deepak',
      friendPhone,
    });

    await expect(
      referFriendAsMember(anil.ctx, anil.permissions, {
        friendName: 'Deepak again',
        friendPhone,
      }),
    ).rejects.toThrow(AppError);
  });
});

describe('what a member can see', () => {
  it('sees only their own referrals, never another member’s', async () => {
    const mine = phone();
    await referFriendAsMember(sunita.ctx, sunita.permissions, {
      friendName: 'Sunita’s cousin',
      friendPhone: mine,
    });

    const hers = await myReferrals(sunita.ctx, sunita.permissions);
    const his = await myReferrals(anil.ctx, anil.permissions);

    expect(hers.rows.map((r) => r.friendName)).toContain('Sunita’s cousin');
    expect(his.rows.map((r) => r.friendName)).not.toContain('Sunita’s cousin');
  });

  it('is refused when the caller is not a member at all', async () => {
    // The gym owner holds the staff keys, not a member identity. There is no
    // member whose referrals these would be.
    await expect(
      myReferrals({ ...gym.ctx, memberId: null }, gym.owner),
    ).rejects.toThrow(AppError);
  });
});

describe('the days a member has earned', () => {
  it('counts only what the gym actually gave', async () => {
    const home = await makeGym('Reward Gym');
    const member = await payingMemberSignedIn(home, 'Pooja');
    const friendPhone = phone();

    await referFriendAsMember(member.ctx, member.permissions, {
      friendName: 'Pooja’s friend',
      friendPhone,
    });

    // Nothing promised is nothing earned: a scheme that shows a balance
    // before the gym has honoured it is the argument that ends the scheme.
    expect((await myReferrals(member.ctx, member.permissions)).daysEarned).toBe(0);

    const { rows } = await listReferrals(home.ctx, home.owner, { page: 1, pageSize: 10 });
    const referral = rows.find((r) => r.friendPhone === friendPhone)!;

    await markReferralJoined(home.ctx, home.owner, { referralId: referral.id } as any);
    await grantReferralReward(home.ctx, home.owner, {
      referralId: referral.id,
      days: 15,
    } as any);

    const after = await myReferrals(member.ctx, member.permissions);
    expect(after.daysEarned).toBe(15);
    expect(after.rows.find((r) => r.id === referral.id)?.rewardDays).toBe(15);
  });
});

describe('the ceiling on outstanding referrals', () => {
  it('stops at ten the gym has not dealt with yet', async () => {
    const home = await makeGym('Enthusiastic Gym');
    const member = await payingMemberSignedIn(home, 'Vikram');

    for (let i = 0; i < 10; i += 1) {
      await referFriendAsMember(member.ctx, member.permissions, {
        friendName: `Friend ${i}`,
        friendPhone: phone(),
      });
    }

    const mine = await myReferrals(member.ctx, member.permissions);
    expect(mine.pending).toBe(10);
    expect(mine.canReferMore).toBe(false);

    await expect(
      referFriendAsMember(member.ctx, member.permissions, {
        friendName: 'Eleventh',
        friendPhone: phone(),
      }),
    ).rejects.toThrow(AppError);
  }, 60_000);
});
