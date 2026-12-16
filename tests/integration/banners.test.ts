/**
 * Promotional banners.
 *
 * A banner is shown to a member without anybody pressing send, which makes
 * the targeting the whole risk. A renewal offer on the home screen of
 * somebody who renewed yesterday is worse than no offer: it tells them the
 * gym is not paying attention. So most of this file is about who sees what.
 *
 * The audience rule exists twice -- once as a Prisma query, for picking the
 * audience of an announcement, and once as a function over a member already
 * loaded, for deciding whether to draw a banner. One of these tests exists
 * only to stop those two drifting apart.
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
  createBanner,
  listBanners,
  retireBanner,
  bannersForMember,
  audienceWhere,
  matchesAudience,
  AppError,
  type Audience,
  type MemberAudienceState,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = 'correct horse battery staple 47';

type Ctx = { organizationId: string; userId: string };
type Perms = Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];

const createdOrgIds: string[] = [];
const phone = () => `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const inDays = (days: number) => iso(new Date(Date.now() + days * 86_400_000));

let a: { ctx: Ctx; perms: Perms; planId: string };
let b: { ctx: Ctx; perms: Perms; planId: string };

async function makeGym(label: string) {
  const gym = await registerGym({
    gymName: `${label} ${unique()}`,
    ownerName: `${label} Owner`,
    email: `banner.${unique()}@example.com`,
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

/** A member whose membership expires `days` from today. Negative is past. */
async function memberExpiringIn(
  gym: { ctx: Ctx; perms: Perms; planId: string },
  days: number,
  extra: { outstandingAmount?: number } = {},
) {
  const member = await createMember(gym.ctx, gym.perms, {
    firstName: `M${unique()}`,
    phone: phone(),
    allowDuplicate: true,
  } as any);

  await sellMembership(gym.ctx, gym.perms, {
    memberId: member.id,
    planId: gym.planId,
    payment: { amount: '1000', method: 'CASH' },
  } as any);

  await withTenant(gym.ctx, async (tx) => {
    await tx.member.update({
      where: { id: member.id },
      data: {
        membershipExpiresAt: new Date(`${inDays(days)}T00:00:00.000Z`),
        ...(extra.outstandingAmount !== undefined
          ? { outstandingAmount: extra.outstandingAmount }
          : {}),
      },
    });
  });

  return member.id;
}

const banner = (over: Partial<Parameters<typeof createBanner>[2]> = {}) => ({
  title: `Offer ${unique()}`,
  audience: 'all' as Audience,
  startsOn: inDays(0),
  endsOn: inDays(14),
  ...over,
});

beforeAll(async () => {
  a = await makeGym('Banner Gym');
  b = await makeGym('Rival Gym');
}, 60_000);

afterAll(async () => {
  for (const id of createdOrgIds) {
    await db.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await db.$disconnect();
});

describe('when a banner shows', () => {
  it('shows one whose dates cover today', async () => {
    const gym = await makeGym('Live Gym');
    const memberId = await memberExpiringIn(gym, 20);
    await createBanner(gym.ctx, gym.perms, banner({ title: 'Showing now' }));

    const seen = await bannersForMember(gym.ctx, memberId);
    expect(seen.map((x) => x.title)).toContain('Showing now');
  });

  it('does not show one that has not started', async () => {
    const gym = await makeGym('Future Gym');
    const memberId = await memberExpiringIn(gym, 20);
    await createBanner(
      gym.ctx,
      gym.perms,
      banner({ title: 'Next month', startsOn: inDays(10), endsOn: inDays(20) }),
    );

    expect(await bannersForMember(gym.ctx, memberId)).toHaveLength(0);
  });

  it('takes itself down once it has ended', async () => {
    const gym = await makeGym('Past Gym');
    const memberId = await memberExpiringIn(gym, 20);

    // Written with past dates directly: the whole promise of a banner is
    // that nobody has to remember to remove it.
    await withTenant(gym.ctx, async (tx) => {
      await tx.promoBanner.create({
        data: {
          organizationId: gym.ctx.organizationId,
          title: 'Diwali offer',
          audience: 'all',
          startsOn: new Date(`${inDays(-40)}T00:00:00.000Z`),
          endsOn: new Date(`${inDays(-10)}T00:00:00.000Z`),
          updatedAt: new Date(),
        },
      });
    });

    expect(await bannersForMember(gym.ctx, memberId)).toHaveLength(0);

    // Still listed for the owner, who wants to know what they ran.
    const listed = await listBanners(gym.ctx, gym.perms);
    expect(listed.find((x) => x.title === 'Diwali offer')?.state).toBe('ended');
  });

  it('stops showing once it is taken down', async () => {
    const gym = await makeGym('Retire Gym');
    const memberId = await memberExpiringIn(gym, 20);
    const { id } = await createBanner(gym.ctx, gym.perms, banner({ title: 'Pulled' }));

    expect(await bannersForMember(gym.ctx, memberId)).toHaveLength(1);

    await retireBanner(gym.ctx, gym.perms, id);
    expect(await bannersForMember(gym.ctx, memberId)).toHaveLength(0);

    const listed = await listBanners(gym.ctx, gym.perms);
    expect(listed.find((x) => x.id === id)?.state).toBe('retired');
  });
});

describe('who a banner reaches', () => {
  it('reaches the targeted member and not the others', async () => {
    const gym = await makeGym('Targeted Gym');
    const expiring = await memberExpiringIn(gym, 3);
    const comfortable = await memberExpiringIn(gym, 200);

    await createBanner(
      gym.ctx,
      gym.perms,
      banner({ title: 'Renew and save', audience: 'expiring' }),
    );

    expect((await bannersForMember(gym.ctx, expiring)).map((x) => x.title)).toEqual([
      'Renew and save',
    ]);
    // The member with six months left must not be told to renew.
    expect(await bannersForMember(gym.ctx, comfortable)).toHaveLength(0);
  });

  it('reaches a member who owes money when that is the audience', async () => {
    const gym = await makeGym('Dues Gym');
    const owing = await memberExpiringIn(gym, 60, { outstandingAmount: 500 });
    const settled = await memberExpiringIn(gym, 60, { outstandingAmount: 0 });

    await createBanner(gym.ctx, gym.perms, banner({ title: 'Clear your dues', audience: 'unpaid' }));

    expect(await bannersForMember(gym.ctx, owing)).toHaveLength(1);
    expect(await bannersForMember(gym.ctx, settled)).toHaveLength(0);
  });
});

/**
 * The fork guard.
 *
 * Both expressions of the audience rule are exercised against the same
 * member. If somebody changes the query and not the matcher, a banner starts
 * reaching a set of people nobody chose, and nothing else in the suite
 * notices.
 */
describe('the query and the matcher agree', () => {
  const AUDIENCES: Audience[] = [
    'all',
    'active',
    'expiring',
    'expired',
    'unpaid',
    'lapsed',
    'demo',
  ];

  it('agrees for a member in each state', async () => {
    const gym = await makeGym('Agreement Gym');

    const cases = [
      { label: 'expiring in three days', memberId: await memberExpiringIn(gym, 3) },
      { label: 'six months left', memberId: await memberExpiringIn(gym, 180) },
      { label: 'expired two days ago', memberId: await memberExpiringIn(gym, -2) },
      { label: 'expired a year ago', memberId: await memberExpiringIn(gym, -365) },
      {
        label: 'owes money',
        memberId: await memberExpiringIn(gym, 60, { outstandingAmount: 750 }),
      },
    ];

    const now = new Date();
    const disagreements: string[] = [];

    await withTenant(gym.ctx, async (tx) => {
      for (const testCase of cases) {
        const row = await tx.member.findFirstOrThrow({
          where: { id: testCase.memberId },
          select: {
            status: true,
            membershipExpiresAt: true,
            outstandingAmount: true,
            subscriptions: {
              where: { isDemo: true, status: 'ACTIVE', deletedAt: null },
              select: { id: true },
              take: 1,
            },
          },
        });

        const state: MemberAudienceState = {
          status: row.status,
          membershipExpiresAt: row.membershipExpiresAt,
          outstandingAmount: Number(row.outstandingAmount ?? 0),
          hasDemoSubscription: row.subscriptions.length > 0,
        };

        for (const audience of AUDIENCES) {
          const byQuery =
            (await tx.member.count({
              where: { id: testCase.memberId, deletedAt: null, ...audienceWhere(audience, now) },
            })) > 0;
          const byMatcher = matchesAudience(state, audience, now);

          if (byQuery !== byMatcher) {
            disagreements.push(
              `${testCase.label} / ${audience}: query says ${byQuery}, matcher says ${byMatcher}`,
            );
          }
        }
      }
    });

    expect(disagreements).toEqual([]);
  });
});

describe('what a banner may not contain', () => {
  it('refuses a link that leaves the app', async () => {
    await expect(
      createBanner(
        a.ctx,
        a.perms,
        banner({ ctaLabel: 'Click here', ctaUrl: 'https://example.com/offer' }),
      ),
    ).rejects.toThrow(AppError);
  });

  it('refuses a button with nowhere to go', async () => {
    await expect(
      createBanner(a.ctx, a.perms, banner({ ctaLabel: 'Tap me' })),
    ).rejects.toThrow(AppError);
  });

  it('refuses a button with nothing written on it', async () => {
    await expect(
      createBanner(a.ctx, a.perms, banner({ ctaUrl: '/my/payments' })),
    ).rejects.toThrow(AppError);
  });

  it('refuses one that ends before it starts', async () => {
    await expect(
      createBanner(a.ctx, a.perms, banner({ startsOn: inDays(10), endsOn: inDays(2) })),
    ).rejects.toThrow(AppError);
  });
});

describe('how many may be live at once', () => {
  it('stops at five, because a home screen is not a billboard', async () => {
    const gym = await makeGym('Crowded Gym');

    for (let i = 0; i < 5; i += 1) {
      await createBanner(gym.ctx, gym.perms, banner({ title: `Offer ${i}` }));
    }

    await expect(createBanner(gym.ctx, gym.perms, banner({ title: 'One too many' }))).rejects.toThrow(
      AppError,
    );

    // A banner scheduled for later is not live, so it is still allowed.
    await expect(
      createBanner(
        gym.ctx,
        gym.perms,
        banner({ title: 'Next month', startsOn: inDays(30), endsOn: inDays(45) }),
      ),
    ).resolves.toBeTruthy();
  });

  it('shows a member at most five', async () => {
    const gym = await makeGym('Capped Gym');
    const memberId = await memberExpiringIn(gym, 30);

    for (let i = 0; i < 5; i += 1) {
      await createBanner(gym.ctx, gym.perms, banner({ title: `Live ${i}` }));
    }

    expect((await bannersForMember(gym.ctx, memberId)).length).toBeLessThanOrEqual(5);
  });
});

describe('one gym’s banners are not another gym’s', () => {
  it('never shows a rival gym’s offer', async () => {
    const mine = await memberExpiringIn(a, 30);
    await createBanner(b.ctx, b.perms, banner({ title: 'Rival offer' }));

    const seen = await bannersForMember(a.ctx, mine);
    expect(seen.map((x) => x.title)).not.toContain('Rival offer');

    const listed = await listBanners(a.ctx, a.perms);
    expect(listed.map((x) => x.title)).not.toContain('Rival offer');
  });
});
