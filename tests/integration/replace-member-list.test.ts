/**
 * Replacing a gym's whole member list.
 *
 * This is the most destructive-looking button in the app, so the tests are
 * mostly about what it does NOT do. It archives; it does not delete. The
 * money has to still be there afterwards, attached to the same people, or
 * the feature is worse than the hand-written SQL it replaces.
 *
 * The one that matters most is the last behaviour in the file: a new import
 * of the very same phone numbers must come through with no duplicates
 * flagged. That is the entire reason this exists -- the importer looks for
 * duplicates among members where deletedAt IS NULL, so archiving is exactly
 * enough, and if that ever stops being true this feature silently becomes
 * pointless while still appearing to work.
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
  listMembers,
  stageImport,
  previewMemberListReplacement,
  replaceMemberList,
  AppError,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = 'correct horse battery staple 47';
const createdOrgIds: string[] = [];
const phone = () => `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`;
const csv = (text: string): Buffer => Buffer.from(text, 'utf8');

type Ctx = { organizationId: string; userId: string };
type Perms = Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];
type Gym = { ctx: Ctx; perms: Perms; planId: string; name: string };

async function makeGym(label: string): Promise<Gym> {
  const name = `${label} ${unique()}`;
  const gym = await registerGym({
    gymName: name,
    ownerName: `${label} Owner`,
    email: `replace.${unique()}@example.com`,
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
    price: '1500',
  } as any);

  return { ctx, perms, planId: plan.id, name };
}

/** A member who has paid, so there is financial history to protect. */
async function payingMember(gym: Gym, firstName: string, memberPhone = phone()) {
  const member = await createMember(gym.ctx, gym.perms, {
    firstName,
    phone: memberPhone,
    allowDuplicate: true,
  } as any);

  await sellMembership(gym.ctx, gym.perms, {
    memberId: member.id,
    planId: gym.planId,
    payment: { amount: '1500', method: 'CASH' },
  } as any);

  return { id: member.id, phone: memberPhone };
}

afterAll(async () => {
  for (const id of createdOrgIds) {
    await db.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await db.$disconnect();
});

describe('looking before you leap', () => {
  it('reports the gym name to type, and what would go', async () => {
    const gym = await makeGym('Preview Gym');
    await payingMember(gym, 'Anil');
    await payingMember(gym, 'Sunita');

    const preview = await previewMemberListReplacement(gym.ctx, gym.perms);

    expect(preview.gymName).toBe(gym.name);
    expect(preview.members).toBe(2);
    expect(preview.withLiveMembership).toBe(2);
    // The money that would survive it.
    expect(preview.paymentsKept).toBe(2);
    expect(preview.invoicesKept).toBeGreaterThan(0);
  }, 60_000);
});

describe('the confirmation', () => {
  it('refuses a name that is not the gym, and changes nothing', async () => {
    const gym = await makeGym('Typo Gym');
    await payingMember(gym, 'Ravi');

    await expect(
      replaceMemberList(gym.ctx, gym.perms, { confirmName: 'some other gym' }),
    ).rejects.toThrow(AppError);

    const { total } = await listMembers(gym.ctx, gym.perms, { page: 1, pageSize: 10 });
    expect(total).toBe(1);
  }, 60_000);

  it('accepts the name whatever the case and spacing', async () => {
    const gym = await makeGym('Casual Gym');
    await payingMember(gym, 'Meera');

    const result = await replaceMemberList(gym.ctx, gym.perms, {
      confirmName: `  ${gym.name.toUpperCase()}  `,
    });

    expect(result.archived).toBe(1);
  }, 60_000);
});

describe('what archiving does', () => {
  it('empties the list', async () => {
    const gym = await makeGym('Emptied Gym');
    await payingMember(gym, 'Deepak');
    await payingMember(gym, 'Kiran');
    await payingMember(gym, 'Pooja');

    const result = await replaceMemberList(gym.ctx, gym.perms, { confirmName: gym.name });
    expect(result.archived).toBe(3);

    const { total, rows } = await listMembers(gym.ctx, gym.perms, { page: 1, pageSize: 50 });
    expect(total).toBe(0);
    expect(rows).toHaveLength(0);
  }, 60_000);

  it('leaves every payment and invoice where it was, still attached', async () => {
    const gym = await makeGym('Money Gym');
    const member = await payingMember(gym, 'Vikram');

    await replaceMemberList(gym.ctx, gym.perms, { confirmName: gym.name });

    await withTenant(gym.ctx, async (tx) => {
      const payments = await tx.payment.findMany({ select: { memberId: true, amount: true } });
      const invoices = await tx.invoice.findMany({ select: { memberId: true } });

      expect(payments).toHaveLength(1);
      expect(invoices.length).toBeGreaterThan(0);

      // The point of archiving rather than deleting: the row is not just
      // still there, it still knows whose money it was. A hard delete would
      // have set these to null.
      expect(payments[0]!.memberId).toBe(member.id);
      expect(invoices.every((invoice) => invoice.memberId === member.id)).toBe(true);
    });
  }, 60_000);

  it('cancels memberships that had not run out', async () => {
    const gym = await makeGym('Live Gym');
    await payingMember(gym, 'Sanjay');

    const result = await replaceMemberList(gym.ctx, gym.perms, { confirmName: gym.name });
    expect(result.subscriptionsCancelled).toBe(1);

    await withTenant(gym.ctx, async (tx) => {
      const live = await tx.subscription.count({
        where: { status: { in: ['ACTIVE', 'FROZEN', 'PENDING'] } },
      });
      expect(live).toBe(0);
    });
  }, 60_000);

  it('is a no-op on a gym that has nobody', async () => {
    const gym = await makeGym('Fresh Gym');

    const result = await replaceMemberList(gym.ctx, gym.perms, { confirmName: gym.name });
    expect(result).toEqual({ archived: 0, subscriptionsCancelled: 0 });
  }, 60_000);
});

describe('the whole point', () => {
  it('lets the same people import again with nothing flagged as a duplicate', async () => {
    const gym = await makeGym('Reimport Gym');
    const anil = await payingMember(gym, 'Anil');
    const sunita = await payingMember(gym, 'Sunita');

    const file = [
      'Full name,Phone',
      `Anil Kulkarni,${anil.phone}`,
      `Sunita Rao,${sunita.phone}`,
    ].join('\n');

    // Before archiving, the importer rightly objects: these people are
    // already on the list.
    const before = await stageImport(gym.ctx, gym.perms, {
      bytes: csv(file),
      filename: 'members.csv',
    });
    expect(before.duplicateRows).toBe(2);

    await replaceMemberList(gym.ctx, gym.perms, { confirmName: gym.name });

    // After archiving, the same file is clean.
    const after = await stageImport(gym.ctx, gym.perms, {
      bytes: csv(file),
      filename: 'members.csv',
    });
    expect(after.duplicateRows).toBe(0);
    expect(after.validRows).toBe(2);
  }, 90_000);
});

describe('who may do it', () => {
  it('is refused without the purge permission', async () => {
    const gym = await makeGym('Guarded Gym');
    await payingMember(gym, 'Neha');

    // The owner's own permissions, minus this one key.
    const withoutPurge: Perms = {
      ...gym.perms,
      grants: Object.fromEntries(
        Object.entries(gym.perms.grants).filter(([key]) => key !== 'members.member.purge'),
      ),
    };

    await expect(
      previewMemberListReplacement(gym.ctx, withoutPurge),
    ).rejects.toThrow();
    await expect(
      replaceMemberList(gym.ctx, withoutPurge, { confirmName: gym.name }),
    ).rejects.toThrow();

    const { total } = await listMembers(gym.ctx, gym.perms, { page: 1, pageSize: 10 });
    expect(total).toBe(1);
  }, 60_000);
});

describe('one gym at a time', () => {
  it('leaves every other gym on the platform alone', async () => {
    const mine = await makeGym('Mine Gym');
    const theirs = await makeGym('Theirs Gym');

    await payingMember(mine, 'Ours');
    await payingMember(theirs, 'Theirs');

    await replaceMemberList(mine.ctx, mine.perms, { confirmName: mine.name });

    expect((await listMembers(mine.ctx, mine.perms, { page: 1, pageSize: 10 })).total).toBe(0);
    expect((await listMembers(theirs.ctx, theirs.perms, { page: 1, pageSize: 10 })).total).toBe(1);
  }, 90_000);
});
