/**
 * In-app announcements.
 *
 * The two that matter most are the audience actually narrowing — a gym
 * that sends "your payment is overdue" to everybody has done real damage —
 * and one member being unable to touch another member's copy, since the
 * rows are per-recipient and the id travels in the request.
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
  sendMemberAnnouncement,
  countAudience,
  listMyNotifications,
  markNotificationsRead,
  unreadNotificationCount,
  listSentAnnouncements,
  AppError,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);

let gym: Awaited<ReturnType<typeof registerGym>>;
let ctx: { organizationId: string; userId: string };
let owner: Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];
let planId: string;

/** One who has paid, one who owes. */
let paid: { id: string };
let owes: { id: string };

const createdOrgIds: string[] = [];

const memberCtx = (memberId: string) => ({
  organizationId: ctx.organizationId,
  userId: ctx.userId,
  memberId,
});

beforeAll(async () => {
  gym = await registerGym({
    gymName: `Announce Gym ${unique()}`,
    ownerName: 'Announce Owner',
    email: `ann.${unique()}@example.com`,
    phone: '9876533333',
    password: 'correct horse battery staple 47',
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

  const make = async () =>
    createMember(ctx, owner, {
      firstName: `M${unique()}`,
      phone: `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`,
      allowDuplicate: true,
    } as any);

  paid = await make();
  owes = await make();

  await sellMembership(ctx, owner, {
    memberId: paid.id,
    planId,
    payment: { amount: '1000', method: 'CASH' },
  } as any);
  // Billed and not paid, so this one lands in the "owes money" audience.
  await sellMembership(ctx, owner, { memberId: owes.id, planId } as any);
});

afterAll(async () => {
  for (const id of createdOrgIds) {
    await db.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await db.$disconnect();
});

describe('sending', () => {
  it('writes one row per recipient, so each can be read separately', async () => {
    const result = await sendMemberAnnouncement(ctx, owner, {
      title: `Closed Sunday ${unique()}`,
      body: 'Servicing the equipment.',
      audience: 'all',
    });

    expect(result.sent).toBeGreaterThanOrEqual(2);

    const forPaid = await listMyNotifications(memberCtx(paid.id));
    const forOwes = await listMyNotifications(memberCtx(owes.id));

    expect(forPaid.rows.length).toBeGreaterThan(0);
    expect(forOwes.rows.length).toBeGreaterThan(0);
  });

  it('narrows to the audience rather than sending to everyone', async () => {
    const title = `You owe us ${unique()}`;

    const reach = await countAudience(ctx, owner, { audience: 'unpaid' });
    const result = await sendMemberAnnouncement(ctx, owner, { title, audience: 'unpaid' });

    expect(result.sent).toBe(reach);

    const forOwes = await listMyNotifications(memberCtx(owes.id));
    const forPaid = await listMyNotifications(memberCtx(paid.id));

    expect(forOwes.rows.some((r) => r.title === title)).toBe(true);
    // The member who has paid must never see a "you owe us" note.
    expect(forPaid.rows.some((r) => r.title === title)).toBe(false);
  });

  it('reports nobody rather than claiming a send that reached no one', async () => {
    // A brand new gym has no members at all, so every audience is empty.
    const empty = await newEmptyGym();
    const result = await sendMemberAnnouncement(empty.ctx, empty.perms, {
      title: 'Into the void',
      audience: 'all',
    });

    expect(result.sent).toBe(0);
  });

  it('refuses a link that points outside the app', async () => {
    await expect(
      sendMemberAnnouncement(ctx, owner, {
        title: 'Suspicious',
        audience: 'all',
        linkUrl: 'https://example.com/claim-your-prize',
      }),
    ).rejects.toThrow(AppError);
  });

  it('refuses an announcement with no title', async () => {
    await expect(
      sendMemberAnnouncement(ctx, owner, { title: '   ', audience: 'all' }),
    ).rejects.toThrow(AppError);
  });

  it('reports how many have read each one', async () => {
    const title = `Read tracking ${unique()}`;
    await sendMemberAnnouncement(ctx, owner, { title, audience: 'all' });

    const before = (await listSentAnnouncements(ctx, owner)).find((a) => a.title === title);
    expect(before!.read).toBe(0);

    await markNotificationsRead(memberCtx(paid.id));

    const after = (await listSentAnnouncements(ctx, owner)).find((a) => a.title === title);
    expect(after!.read).toBe(1);
  });
});

describe('a member reading their own', () => {
  it('cannot mark another member’s copy read by passing its id', async () => {
    const title = `Private ${unique()}`;
    await sendMemberAnnouncement(ctx, owner, { title, audience: 'all' });

    const theirs = await listMyNotifications(memberCtx(owes.id));
    const theirRow = theirs.rows.find((r) => r.title === title)!;

    // Same gym, so row-level security lets it through; what stops it is
    // the memberId in the where clause.
    const result = await markNotificationsRead(memberCtx(paid.id), { id: theirRow.id });
    expect(result.marked).toBe(0);

    const stillUnread = await listMyNotifications(memberCtx(owes.id));
    expect(stillUnread.rows.find((r) => r.id === theirRow.id)!.read).toBe(false);
  });

  it('counts only its own unread', async () => {
    const fresh = await createMember(ctx, owner, {
      firstName: `N${unique()}`,
      phone: `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`,
      allowDuplicate: true,
    } as any);

    expect(await unreadNotificationCount(memberCtx(fresh.id))).toBe(0);

    await sendMemberAnnouncement(ctx, owner, { title: `Just them ${unique()}`, audience: 'all' });

    expect(await unreadNotificationCount(memberCtx(fresh.id))).toBe(1);
  });

  it('marks every unread one at once, and leaves them marked', async () => {
    const who = await createMember(ctx, owner, {
      firstName: `P${unique()}`,
      phone: `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`,
      allowDuplicate: true,
    } as any);

    await sendMemberAnnouncement(ctx, owner, { title: `One ${unique()}`, audience: 'all' });
    await sendMemberAnnouncement(ctx, owner, { title: `Two ${unique()}`, audience: 'all' });

    expect(await unreadNotificationCount(memberCtx(who.id))).toBe(2);

    await markNotificationsRead(memberCtx(who.id));
    expect(await unreadNotificationCount(memberCtx(who.id))).toBe(0);

    // Marking again is harmless rather than an error.
    const again = await markNotificationsRead(memberCtx(who.id));
    expect(again.marked).toBe(0);
  });
});

async function newEmptyGym() {
  const fresh = await registerGym({
    gymName: `Empty Gym ${unique()}`,
    ownerName: 'Empty Owner',
    email: `empty.${unique()}@example.com`,
    phone: '9876534444',
    password: 'correct horse battery staple 47',
    planKey: 'PROFESSIONAL',
    acceptedTerms: true,
    ipAddress: nextTestAddress(),
  });
  createdOrgIds.push(fresh.organizationId);

  const session = await createSession(authPrisma, {
    userId: fresh.userId,
    organizationId: fresh.organizationId,
    type: 'WEB',
  });

  return {
    ctx: { organizationId: fresh.organizationId, userId: fresh.userId },
    perms: (await resolveSession(authPrisma, session.token)).actor.permissions,
  };
}
