import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { requirePermission, type ResolvedPermissions } from '../rbac/engine';

/**
 * Replacing a gym's whole member list.
 *
 * A gym that is moving onto this platform, or cleaning up after a bad
 * spreadsheet, needs to put a fresh list in. Until now the only way was to
 * remove members one at a time, which nobody does for four hundred people,
 * or to go at the database by hand -- where a plain DELETE silently affects
 * nothing, because row-level security filters a console session that has
 * not set its tenant. That failure looks exactly like success, and the next
 * step is an import landing on top of a list you believe is empty.
 *
 * So it is a feature, and it archives rather than destroys.
 *
 * Archiving is what makes this safe. `archiveMember` already established
 * the rule for one member: the row stays and is marked, because their
 * payments and invoices are financial records. The same holds for four
 * hundred. Nothing is deleted, no foreign key cascades, the money history
 * keeps its owner, and a mistake is recoverable by clearing `deletedAt`.
 *
 * It is also exactly enough. The importer looks for duplicates among
 * members where `deletedAt IS NULL`, so an archived list is invisible to
 * it: the new file imports clean, with no duplicate flags and no merging.
 *
 * What it is not is a way to quietly drop people. Every archive is audited
 * with a count, and the action is owner-only -- a separate permission from
 * removing a single member, because "remove this member who left" and
 * "remove every member in the gym" are not the same decision.
 */

export interface ReplaceListContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

export interface MemberListReplacementPreview {
  /** Typed back by the person to confirm. Shown so they can copy it. */
  gymName: string;
  /** Members that would be archived. */
  members: number;
  /** Of those, how many hold a membership that has not run out. */
  withLiveMembership: number;
  /** What those members still owe, in rupees. Archiving does not collect it. */
  outstandingTotal: string;
  /** Financial records that stay exactly as they are. */
  invoicesKept: number;
  paymentsKept: number;
  /** Check-ins stay too; they belong to the gym's own history. */
  attendanceKept: number;
}

export interface ReplaceListResult {
  archived: number;
  subscriptionsCancelled: number;
}

const LIVE_SUBSCRIPTION_STATES = ['ACTIVE', 'FROZEN', 'PENDING'] as const;

/**
 * What a replacement would do, counted before anybody commits to it.
 *
 * Read-only, and deliberately shown on the screen before the confirmation
 * box will accept anything. The figure that changes minds is usually the
 * outstanding total: a gym about to archive eleven people who owe money
 * between them should find that out here rather than afterwards.
 */
export async function previewMemberListReplacement(
  ctx: ReplaceListContext,
  permissions: ResolvedPermissions,
): Promise<MemberListReplacementPreview> {
  requirePermission(permissions, 'members.member.purge');

  return withTenant(ctx, async (tx) => {
    const organization = await tx.organization.findFirst({
      where: { id: ctx.organizationId },
      select: { name: true },
    });
    if (!organization) throw new AppError('NOT_FOUND', 'That gym does not exist.');

    // Every count is scoped to this gym by row-level security, not by a
    // where clause somebody could forget.
    const [members, withLiveMembership, owed, invoicesKept, paymentsKept, attendanceKept] =
      await Promise.all([
        tx.member.count({ where: { deletedAt: null } }),
        tx.member.count({ where: { deletedAt: null, membershipExpiresAt: { gte: new Date() } } }),
        tx.member.aggregate({ where: { deletedAt: null }, _sum: { outstandingAmount: true } }),
        tx.invoice.count(),
        tx.payment.count(),
        tx.attendance.count(),
      ]);

    return {
      gymName: organization.name,
      members,
      withLiveMembership,
      outstandingTotal: Number(owed._sum.outstandingAmount ?? 0).toFixed(2),
      invoicesKept,
      paymentsKept,
      attendanceKept,
    };
  });
}

/**
 * Archives every member in the gym.
 *
 * The confirmation is the gym's own name, typed. Not a checkbox: a checkbox
 * is ticked by the same reflex that clicked the button, and this is the one
 * screen in the app where the reflex is the danger. Matching is
 * case-insensitive and ignores surrounding spaces, because the point is to
 * prove the person read the name, not to test their typing.
 */
export async function replaceMemberList(
  ctx: ReplaceListContext,
  permissions: ResolvedPermissions,
  input: { confirmName: string },
  meta: { ipAddress?: string } = {},
): Promise<ReplaceListResult> {
  requirePermission(permissions, 'members.member.purge');

  return withTenant(ctx, async (tx) => {
    const organization = await tx.organization.findFirst({
      where: { id: ctx.organizationId },
      select: { name: true },
    });
    if (!organization) throw new AppError('NOT_FOUND', 'That gym does not exist.');

    const typed = (input.confirmName ?? '').trim().toLowerCase();
    if (typed !== organization.name.trim().toLowerCase()) {
      throw new AppError(
        'VALIDATION_FAILED',
        `To empty the list, type the gym's name exactly: ${organization.name}`,
      );
    }

    const now = new Date();

    // Counted inside the transaction, so the number that is audited is the
    // number that was actually archived.
    const archived = await tx.member.updateMany({
      where: { deletedAt: null },
      data: { deletedAt: now, status: 'CANCELLED' },
    });

    if (archived.count === 0) {
      return { archived: 0, subscriptionsCancelled: 0 };
    }

    // The same thing archiveMember does for one member: a membership
    // belonging to somebody who is no longer on the list should not keep
    // reading as live on the dashboard.
    const cancelled = await tx.subscription.updateMany({
      where: { status: { in: [...LIVE_SUBSCRIPTION_STATES] } },
      data: { status: 'CANCELLED', cancelledAt: now, cancelReason: 'Member list replaced' },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'member.list_replaced',
      entityType: 'Organization',
      entityId: ctx.organizationId,
      summary: `Archived ${archived.count} members and cancelled ${cancelled.count} live memberships, to replace the list`,
      ipAddress: meta.ipAddress,
    });

    return { archived: archived.count, subscriptionsCancelled: cancelled.count };
  });
}
