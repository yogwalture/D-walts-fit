import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { requirePermission, scopeOf, branchFilter, type ResolvedPermissions } from '../rbac/engine';

/**
 * Member referrals.
 *
 * Nearly every gym already runs a referral scheme and nearly none of them
 * can tell you whether it works, because the whole thing lives in a
 * reception diary: a member says "my brother is coming on Saturday", nobody
 * writes it down, the brother joins, and three weeks later the member asks
 * about the free month they were promised and there is no record either way.
 * That argument is the reason schemes get quietly dropped.
 *
 * Three decisions shape this.
 *
 * A referral rides the normal enquiry pipeline. Recording one creates a
 * Lead with source REFERRAL, so the named friend appears in the follow-up
 * list beside every other enquiry and reception does not have to remember a
 * second place to look. What this table adds is the one thing a Lead cannot
 * express — who sent them — and what the gym gave for it.
 *
 * The reward is days on the referrer's own membership, not a points
 * balance. A coin a gym issues is a debt it owes and has to honour later,
 * and an unredeemable balance is worse than no scheme at all. Days are
 * redeemed the moment they are granted, and the member sees them on their
 * own expiry date.
 *
 * Granting the reward is a separate permission from recording the referral.
 * The front desk should be able to write down "Anil sent his brother"
 * without being able to hand out free months.
 */

export interface ReferralContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

export type ReferralStatus = 'PENDING' | 'JOINED' | 'REWARDED' | 'LOST';

const NO_SUCH_ID = '00000000-0000-0000-0000-000000000000';

/** A reward larger than this is almost certainly a typo, not generosity. */
const MAX_REWARD_DAYS = 365;

export interface RecordReferralInput {
  referrerMemberId: string;
  friendName: string;
  friendPhone: string;
  notes?: string;
  /** Optional: which branch the enquiry belongs to. Defaults to the referrer's. */
  branchId?: string;
}

/**
 * A member at OWN scope may only be reached by the trainer they are
 * assigned to; anybody else gets the same answer as a member who does not
 * exist, so ids cannot be mapped by trying them.
 */
async function findReferrer(
  tx: any,
  ctx: ReferralContext,
  permissions: ResolvedPermissions,
  memberId: string,
  permission: string,
): Promise<{ id: string; branchId: string | null; name: string }> {
  const member = await tx.member.findFirst({
    where: { id: memberId, deletedAt: null },
    select: {
      id: true,
      branchId: true,
      firstName: true,
      lastName: true,
      assignedTrainerOrgUserId: true,
    },
  });
  if (!member) throw new AppError('NOT_FOUND', 'That member was not found.');

  if (scopeOf(permissions, permission) === 'OWN') {
    const orgUser = await tx.orgUser.findFirst({
      where: { userId: ctx.userId },
      select: { id: true },
    });
    if (member.assignedTrainerOrgUserId !== (orgUser?.id ?? NO_SUCH_ID)) {
      throw new AppError('NOT_FOUND', 'That member was not found.');
    }
  }

  return {
    id: member.id,
    branchId: member.branchId,
    name: [member.firstName, member.lastName].filter(Boolean).join(' '),
  };
}

/**
 * Records that a member named somebody who might join.
 *
 * Creates the enquiry and the referral together in one transaction. A
 * referral whose lead failed to save is a promise with nothing behind it,
 * and a lead with no referral attached loses the only fact worth keeping.
 */
export async function recordReferral(
  ctx: ReferralContext,
  permissions: ResolvedPermissions,
  input: RecordReferralInput,
  meta: { ipAddress?: string } = {},
): Promise<{ id: string; leadId: string }> {
  requirePermission(permissions, 'crm.referral.create');

  const friendName = input.friendName?.trim();
  const friendPhone = input.friendPhone?.trim();

  if (!friendName) {
    throw new AppError('VALIDATION_FAILED', 'Who is being referred?', [
      { field: 'friendName', issue: 'Required' },
    ]);
  }
  if (!friendPhone) {
    throw new AppError('VALIDATION_FAILED', 'A phone number is needed to follow this up.', [
      { field: 'friendPhone', issue: 'Required' },
    ]);
  }

  return withTenant(ctx, async (tx) => {
    const referrer = await findReferrer(
      tx,
      ctx,
      permissions,
      input.referrerMemberId,
      'crm.referral.create',
    );

    // The same member naming the same number twice would otherwise earn the
    // reward twice. The database refuses it as well; this is the readable
    // version of that refusal.
    const already = await tx.referral.findFirst({
      where: { referrerMemberId: referrer.id, friendPhone },
      select: { id: true, friendName: true, status: true },
    });
    if (already) {
      throw new AppError(
        'DUPLICATE_REFERRAL',
        `${referrer.name} has already referred that number (${already.friendName}).`,
        [{ field: 'friendPhone', issue: 'Already referred by this member' }],
      );
    }

    // Already a member? Say so, rather than promising a reward for somebody
    // who is already paying.
    const existingMember = await tx.member.findFirst({
      where: { phone: friendPhone, deletedAt: null },
      select: { firstName: true, lastName: true, memberCode: true },
    });
    if (existingMember) {
      throw new AppError(
        'DUPLICATE_REFERRAL',
        `That number already belongs to ${[existingMember.firstName, existingMember.lastName]
          .filter(Boolean)
          .join(' ')} (${existingMember.memberCode}).`,
        [{ field: 'friendPhone', issue: 'Already a member' }],
      );
    }

    const branchId = input.branchId ?? referrer.branchId ?? null;

    // An existing open enquiry on that number is reused rather than
    // duplicated — two rows for one person is how a follow-up list becomes
    // useless — but the referral is still recorded against it.
    const openLead = await tx.lead.findFirst({
      where: {
        phone: friendPhone,
        deletedAt: null,
        status: { in: ['NEW', 'CONTACTED', 'FOLLOW_UP', 'TRIAL_BOOKED', 'NEGOTIATION'] },
      },
      select: { id: true },
    });

    const leadId =
      openLead?.id ??
      (
        await tx.lead.create({
          data: {
            organizationId: ctx.organizationId,
            branchId,
            fullName: friendName.slice(0, 160),
            phone: friendPhone,
            source: 'REFERRAL' as never,
            sourceDetail: `Referred by ${referrer.name}`.slice(0, 200),
            nextFollowUpAt: new Date(Date.now() + 86_400_000),
            notes: input.notes?.trim().slice(0, 2000) || null,
            createdByUserId: ctx.userId,
          },
          select: { id: true },
        })
      ).id;

    const referral = await tx.referral.create({
      data: {
        organizationId: ctx.organizationId,
        referrerMemberId: referrer.id,
        leadId,
        friendName: friendName.slice(0, 160),
        friendPhone,
        status: 'PENDING' as never,
      },
      select: { id: true },
    });

    await tx.memberTimelineEntry.create({
      data: {
        organizationId: ctx.organizationId,
        memberId: referrer.id,
        entryType: 'NOTE',
        title: `Referred ${friendName}`,
        sourceType: 'Referral',
        sourceId: referral.id,
        actorUserId: ctx.userId,
      },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'crm.referral.created',
      entityType: 'Referral',
      entityId: referral.id,
      summary: `${referrer.name} referred ${friendName}`,
      ipAddress: meta.ipAddress,
    });

    return { id: referral.id, leadId };
  });
}

export interface ReferralRow {
  id: string;
  friendName: string;
  friendPhone: string;
  status: ReferralStatus;
  joinedAt: string | null;
  rewardDays: number | null;
  rewardNote: string | null;
  rewardedAt: string | null;
  createdAt: string;
  leadId: string | null;
  referrer: { id: string; name: string; memberCode: string };
  referredMember: { id: string; name: string; memberCode: string } | null;
}

function nameOf(m: { firstName: string; lastName: string | null }): string {
  return [m.firstName, m.lastName].filter(Boolean).join(' ');
}

export async function listReferrals(
  ctx: ReferralContext,
  permissions: ResolvedPermissions,
  query: {
    status?: ReferralStatus;
    referrerMemberId?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<{ rows: ReferralRow[]; total: number; page: number; pageSize: number }> {
  requirePermission(permissions, 'crm.referral.read');

  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25));
  const branches = branchFilter(permissions, 'crm.referral.read');

  return withTenant(ctx, async (tx) => {
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.referrerMemberId) where.referrerMemberId = query.referrerMemberId;
    // Scope by the referring member's branch: a referral belongs wherever
    // the member who made it belongs.
    if (branches) where.referrerMember = { branchId: branches };

    const select = {
      id: true,
      firstName: true,
      lastName: true,
      memberCode: true,
    } as const;

    const [total, rows] = await Promise.all([
      tx.referral.count({ where }),
      tx.referral.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          friendName: true,
          friendPhone: true,
          status: true,
          joinedAt: true,
          rewardDays: true,
          rewardNote: true,
          rewardedAt: true,
          createdAt: true,
          leadId: true,
          referrerMember: { select },
          referredMember: { select },
        },
      }),
    ]);

    return {
      total,
      page,
      pageSize,
      rows: rows.map((r: any) => ({
        id: r.id,
        friendName: r.friendName,
        friendPhone: r.friendPhone,
        status: r.status as ReferralStatus,
        joinedAt: r.joinedAt ? r.joinedAt.toISOString() : null,
        rewardDays: r.rewardDays,
        rewardNote: r.rewardNote,
        rewardedAt: r.rewardedAt ? r.rewardedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        leadId: r.leadId,
        referrer: {
          id: r.referrerMember.id,
          name: nameOf(r.referrerMember),
          memberCode: r.referrerMember.memberCode,
        },
        referredMember: r.referredMember
          ? {
              id: r.referredMember.id,
              name: nameOf(r.referredMember),
              memberCode: r.referredMember.memberCode,
            }
          : null,
      })),
    };
  });
}

/**
 * Marks a referral as having joined.
 *
 * Called automatically when a referred lead is converted, and available by
 * hand for the case the pipeline cannot see: the friend walks in, registers
 * at the desk as a new member, and nobody touches the lead.
 */
export async function markReferralJoined(
  ctx: ReferralContext,
  permissions: ResolvedPermissions,
  input: { referralId: string; referredMemberId: string },
  meta: { ipAddress?: string } = {},
): Promise<{ status: ReferralStatus }> {
  requirePermission(permissions, 'crm.referral.create');

  return withTenant(ctx, async (tx) => {
    const referral = await tx.referral.findFirst({
      where: { id: input.referralId },
      select: { id: true, status: true, friendName: true },
    });
    if (!referral) throw new AppError('NOT_FOUND', 'That referral was not found.');
    if (referral.status === 'REWARDED') {
      throw new AppError('ALREADY_REWARDED', 'That referral has already been rewarded.');
    }

    const member = await tx.member.findFirst({
      where: { id: input.referredMemberId, deletedAt: null },
      select: { id: true },
    });
    if (!member) throw new AppError('NOT_FOUND', 'That member was not found.');

    await tx.referral.update({
      where: { id: referral.id },
      data: {
        status: 'JOINED' as never,
        referredMemberId: member.id,
        joinedAt: new Date(),
      },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'crm.referral.joined',
      entityType: 'Referral',
      entityId: referral.id,
      summary: `${referral.friendName} joined`,
      ipAddress: meta.ipAddress,
    });

    return { status: 'JOINED' };
  });
}

/** The friend decided against it. Closes the referral without a reward. */
export async function markReferralLost(
  ctx: ReferralContext,
  permissions: ResolvedPermissions,
  input: { referralId: string; reason?: string },
  meta: { ipAddress?: string } = {},
): Promise<{ status: ReferralStatus }> {
  requirePermission(permissions, 'crm.referral.create');

  return withTenant(ctx, async (tx) => {
    const referral = await tx.referral.findFirst({
      where: { id: input.referralId },
      select: { id: true, status: true, friendName: true },
    });
    if (!referral) throw new AppError('NOT_FOUND', 'That referral was not found.');
    if (referral.status === 'REWARDED') {
      throw new AppError(
        'ALREADY_REWARDED',
        'That referral has already been rewarded and cannot be marked lost.',
      );
    }

    await tx.referral.update({
      where: { id: referral.id },
      data: { status: 'LOST' as never, rewardNote: input.reason?.trim().slice(0, 300) || null },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'crm.referral.lost',
      entityType: 'Referral',
      entityId: referral.id,
      summary: `${referral.friendName} did not join`,
      ipAddress: meta.ipAddress,
    });

    return { status: 'LOST' };
  });
}

export interface GrantRewardInput {
  referralId: string;
  /** Free days added to the referrer's own membership. */
  days: number;
  note?: string;
}

/**
 * Pays the referrer: free days on their own membership.
 *
 * Both halves happen in one transaction — the days are added and the
 * referral is marked rewarded together, or neither happens. A gym that has
 * granted the days but has no record of having done so will grant them
 * again when the member asks, which is the failure this whole table exists
 * to prevent.
 *
 * Requires the friend to have joined first. Rewarding a PENDING referral
 * would mean paying for an enquiry, and every member would name ten
 * friends.
 */
export async function grantReferralReward(
  ctx: ReferralContext,
  permissions: ResolvedPermissions,
  input: GrantRewardInput,
  meta: { ipAddress?: string } = {},
): Promise<{ status: ReferralStatus; days: number; newEndDate: string }> {
  requirePermission(permissions, 'crm.referral.reward');

  if (!Number.isInteger(input.days) || input.days < 1) {
    throw new AppError('VALIDATION_FAILED', 'How many free days is this worth?', [
      { field: 'days', issue: 'At least 1' },
    ]);
  }
  if (input.days > MAX_REWARD_DAYS) {
    throw new AppError('VALIDATION_FAILED', `That is more than ${MAX_REWARD_DAYS} days.`, [
      { field: 'days', issue: `At most ${MAX_REWARD_DAYS}` },
    ]);
  }

  const { extendInTx } = await import('../memberships/subscriptions');

  return withTenant(ctx, async (tx) => {
    const referral = await tx.referral.findFirst({
      where: { id: input.referralId },
      select: {
        id: true,
        status: true,
        friendName: true,
        referrerMember: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            activeSubscriptionId: true,
          },
        },
      },
    });
    if (!referral) throw new AppError('NOT_FOUND', 'That referral was not found.');

    if (referral.status === 'REWARDED') {
      throw new AppError('ALREADY_REWARDED', 'That referral has already been rewarded.');
    }
    if (referral.status !== 'JOINED') {
      throw new AppError(
        'CONFLICT',
        referral.status === 'LOST'
          ? `${referral.friendName} did not join, so there is nothing to reward.`
          : `${referral.friendName} has not joined yet. Rewards are granted once they do.`,
      );
    }

    const referrerName = nameOf(referral.referrerMember);
    const subscriptionId = referral.referrerMember.activeSubscriptionId;
    if (!subscriptionId) {
      // Free days need a membership to sit on. Saying so is more use than
      // silently recording a reward nobody received.
      throw new AppError(
        'CONFLICT',
        `${referrerName} has no active membership, so free days cannot be added. Renew their membership first.`,
      );
    }

    const reason = `Referral reward — ${referral.friendName} joined`;
    const { newEndDate } = await extendInTx(
      tx,
      ctx,
      { subscriptionId, days: input.days, reason },
      meta,
    );

    await tx.referral.update({
      where: { id: referral.id },
      data: {
        status: 'REWARDED' as never,
        rewardDays: input.days,
        rewardNote: input.note?.trim().slice(0, 300) || null,
        rewardedAt: new Date(),
      },
    });

    await tx.memberTimelineEntry.create({
      data: {
        organizationId: ctx.organizationId,
        memberId: referral.referrerMember.id,
        entryType: 'NOTE',
        title: `${input.days} free ${input.days === 1 ? 'day' : 'days'} for referring ${referral.friendName}`,
        sourceType: 'Referral',
        sourceId: referral.id,
        actorUserId: ctx.userId,
      },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'crm.referral.rewarded',
      entityType: 'Referral',
      entityId: referral.id,
      summary: `${referrerName} given ${input.days} free ${
        input.days === 1 ? 'day' : 'days'
      } for ${referral.friendName}`,
      ipAddress: meta.ipAddress,
    });

    return {
      status: 'REWARDED' as ReferralStatus,
      days: input.days,
      newEndDate: newEndDate.toISOString(),
    };
  });
}

export interface ReferralSummary {
  pending: number;
  joined: number;
  rewarded: number;
  lost: number;
  /** Free days actually given out, all time. */
  rewardDaysGiven: number;
}

/**
 * The scheme in five numbers.
 *
 * `joined` is the one that matters day to day: those are referrals that
 * have earned something and not yet been paid, which is exactly the queue
 * somebody has to work through.
 */
export async function getReferralSummary(
  ctx: ReferralContext,
  permissions: ResolvedPermissions,
  query: { referrerMemberId?: string } = {},
): Promise<ReferralSummary> {
  requirePermission(permissions, 'crm.referral.read');

  const branches = branchFilter(permissions, 'crm.referral.read');

  return withTenant(ctx, async (tx) => {
    const where: Record<string, unknown> = {};
    if (query.referrerMemberId) where.referrerMemberId = query.referrerMemberId;
    if (branches) where.referrerMember = { branchId: branches };

    const [grouped, days] = await Promise.all([
      tx.referral.groupBy({ by: ['status'], where, _count: { _all: true } }),
      tx.referral.aggregate({
        where: { ...where, status: 'REWARDED' },
        _sum: { rewardDays: true },
      }),
    ]);

    const count = (status: string) =>
      grouped.find((g: any) => g.status === status)?._count?._all ?? 0;

    return {
      pending: count('PENDING'),
      joined: count('JOINED'),
      rewarded: count('REWARDED'),
      lost: count('LOST'),
      rewardDaysGiven: days._sum.rewardDays ?? 0,
    };
  });
}
