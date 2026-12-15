import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { requirePermission, type ResolvedPermissions } from '../rbac/engine';
import { today } from '../shared/dates';

/**
 * Announcements a gym sends to its members, inside the app.
 *
 * In-app only, and the screens say so. It needs no gateway, no DLT
 * registration and nobody's credentials, which is exactly why it is worth
 * having: a gym closing on Sunday can tell everybody this afternoon
 * without waiting on a WhatsApp approval that may never come.
 *
 * One row per recipient rather than one row with a list of them. A member
 * marking an announcement read has to not mark it read for everybody else,
 * and "who has seen this" is a question a gym asks. It costs a row per
 * member per announcement, which for a gym of two thousand is nothing.
 */

export interface NotificationContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

/**
 * Who gets it.
 *
 * The same words the member list uses, so "everyone who owes money" means
 * the same set on both screens. A gym that sends to `unpaid` and then opens
 * the member list filtered to `unpaid` should see the people it just wrote
 * to, and will.
 */
export type Audience = 'all' | 'active' | 'expiring' | 'expired' | 'unpaid' | 'lapsed' | 'demo';

/**
 * The most people one announcement will write to.
 *
 * A bound rather than a business rule: this writes a row per recipient in
 * one statement, and an unbounded version of that is how a gym with a
 * dirty import discovers the request timeout. A gym that genuinely has
 * more than this gets told, rather than getting a half-sent announcement.
 */
const MAX_RECIPIENTS = 5_000;

export function audienceWhere(audience: Audience, now: Date): Record<string, unknown> {
  const inSevenDays = new Date(now.getTime() + 7 * 86_400_000);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
  const yesterday = new Date(now.getTime() - 86_400_000);

  switch (audience) {
    case 'active':
      return { status: 'ACTIVE', membershipExpiresAt: { gte: now } };
    case 'expiring':
      return { status: 'ACTIVE', membershipExpiresAt: { gte: now, lte: inSevenDays } };
    case 'expired':
      return { membershipExpiresAt: { lt: now } };
    case 'lapsed':
      return { membershipExpiresAt: { gte: sevenDaysAgo, lte: yesterday } };
    case 'unpaid':
      return { outstandingAmount: { gt: 0 } };
    case 'demo':
      return { subscriptions: { some: { isDemo: true, status: 'ACTIVE', deletedAt: null } } };
    case 'all':
    default:
      return {};
  }
}

/**
 * The same seven audiences, decided against a member already in hand.
 *
 * Announcements pick their audience with a query; a banner has to decide
 * whether THIS member, whose row the portal already loaded, should see it.
 * Running `audienceWhere` as a second query per banner would be a round trip
 * per offer on every home-screen load.
 *
 * So there are two expressions of one rule, which is a fork, and a fork that
 * drifts would show a renewal offer to somebody who renewed yesterday. It is
 * kept honest by a test that builds a member in each state and asserts the
 * query and this function agree -- see tests/integration/banners.test.ts.
 * Change one of these and change the other.
 */
export interface MemberAudienceState {
  status: string;
  membershipExpiresAt: Date | null;
  outstandingAmount: number;
  hasDemoSubscription: boolean;
}

export function matchesAudience(
  state: MemberAudienceState,
  audience: Audience,
  now: Date,
): boolean {
  const expires = state.membershipExpiresAt;
  const inSevenDays = new Date(now.getTime() + 7 * 86_400_000);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
  const yesterday = new Date(now.getTime() - 86_400_000);

  switch (audience) {
    case 'active':
      return state.status === 'ACTIVE' && expires !== null && expires >= now;
    case 'expiring':
      return (
        state.status === 'ACTIVE' && expires !== null && expires >= now && expires <= inSevenDays
      );
    case 'expired':
      return expires !== null && expires < now;
    case 'lapsed':
      return expires !== null && expires >= sevenDaysAgo && expires <= yesterday;
    case 'unpaid':
      return state.outstandingAmount > 0;
    case 'demo':
      return state.hasDemoSubscription;
    case 'all':
    default:
      return true;
  }
}

export interface SendAnnouncementInput {
  title: string;
  body?: string;
  /** Where tapping it goes, inside the member's own app. */
  linkUrl?: string;
  audience: Audience;
  branchId?: string;
}

export async function sendMemberAnnouncement(
  ctx: NotificationContext,
  permissions: ResolvedPermissions,
  input: SendAnnouncementInput,
  meta: { ipAddress?: string } = {},
): Promise<{ sent: number; audience: Audience }> {
  requirePermission(permissions, 'comms.campaign.create');

  const title = input.title?.trim();
  if (!title) {
    throw new AppError('VALIDATION_FAILED', 'Give the announcement a title.', [
      { field: 'title', issue: 'Required' },
    ]);
  }

  // A link that leaves the app is a link a gym can point anywhere, which
  // makes an announcement a way to send every member to an arbitrary site.
  const linkUrl = input.linkUrl?.trim();
  if (linkUrl && !linkUrl.startsWith('/')) {
    throw new AppError('VALIDATION_FAILED', 'A link must point inside the app.', [
      { field: 'linkUrl', issue: 'Expected a path beginning with /' },
    ]);
  }

  return withTenant(ctx, async (tx) => {
    const recipients = await tx.member.findMany({
      where: {
        deletedAt: null,
        ...audienceWhere(input.audience, today()),
        ...(input.branchId ? { branchId: input.branchId } : {}),
      },
      select: { id: true },
      take: MAX_RECIPIENTS + 1,
    });

    if (recipients.length > MAX_RECIPIENTS) {
      throw new AppError(
        'VALIDATION_FAILED',
        `That reaches more than ${MAX_RECIPIENTS.toLocaleString('en-IN')} members. Narrow it down and send again.`,
        [{ field: 'audience', issue: 'Too many recipients' }],
      );
    }

    if (recipients.length === 0) {
      // Not an error, and not a silent success either: a gym that sends to
      // "expiring" on a week when nobody is expiring should be told that
      // rather than believing an announcement went out.
      return { sent: 0, audience: input.audience };
    }

    await tx.notification.createMany({
      data: recipients.map((member: { id: string }) => ({
        organizationId: ctx.organizationId,
        memberId: member.id,
        title,
        body: input.body?.trim() || null,
        linkUrl: linkUrl || null,
        category: 'ANNOUNCEMENT',
      })),
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'comms.announcement.sent',
      entityType: 'Notification',
      summary: `"${title}" to ${recipients.length} ${
        recipients.length === 1 ? 'member' : 'members'
      } (${input.audience})`,
      ipAddress: meta.ipAddress,
    });

    return { sent: recipients.length, audience: input.audience };
  });
}

/** How many members an audience would reach, without sending anything. */
export async function countAudience(
  ctx: NotificationContext,
  permissions: ResolvedPermissions,
  input: { audience: Audience; branchId?: string },
): Promise<number> {
  requirePermission(permissions, 'comms.campaign.create');

  return withTenant(ctx, (tx) =>
    tx.member.count({
      where: {
        deletedAt: null,
        ...audienceWhere(input.audience, today()),
        ...(input.branchId ? { branchId: input.branchId } : {}),
      },
    }),
  );
}

export interface SentAnnouncement {
  title: string;
  body: string | null;
  sentAt: string;
  recipients: number;
  read: number;
}

/**
 * What has been sent, grouped back into the announcements they were.
 *
 * Grouped on title and the minute it went out rather than on an id,
 * because the rows are per-recipient and carry no batch of their own.
 * Two announcements with the same title in the same minute would merge,
 * which is a nicer failure than storing a batch id nothing else needs.
 */
export async function listSentAnnouncements(
  ctx: NotificationContext,
  permissions: ResolvedPermissions,
): Promise<SentAnnouncement[]> {
  requirePermission(permissions, 'comms.history.read');

  return withTenant(ctx, async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{ title: string; body: string | null; sent_at: Date; recipients: bigint; read: bigint }>
    >`
      SELECT title,
             MIN(body) AS body,
             date_trunc('minute', MIN("createdAt")) AS sent_at,
             COUNT(*) AS recipients,
             COUNT(*) FILTER (WHERE "readAt" IS NOT NULL) AS read
        FROM notifications
       WHERE "memberId" IS NOT NULL
         AND category = 'ANNOUNCEMENT'
       GROUP BY title, date_trunc('minute', "createdAt")
       ORDER BY sent_at DESC
       LIMIT 100`;

    return rows.map((row) => ({
      title: row.title,
      body: row.body,
      sentAt: row.sent_at.toISOString(),
      recipients: Number(row.recipients),
      read: Number(row.read),
    }));
  });
}

// ----------------------------------------------------------- member side ---

export interface MemberNotificationContext {
  organizationId: string;
  userId: string;
  memberId: string;
}

export interface MemberNotification {
  id: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  createdAt: string;
  read: boolean;
}

export async function listMyNotifications(
  ctx: MemberNotificationContext,
  options: { limit?: number } = {},
): Promise<{ rows: MemberNotification[]; unread: number }> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);

  return withTenant(ctx, async (tx) => {
    const [rows, unread] = await Promise.all([
      tx.notification.findMany({
        where: { memberId: ctx.memberId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: {
          id: true,
          title: true,
          body: true,
          linkUrl: true,
          createdAt: true,
          readAt: true,
        },
      }),
      tx.notification.count({ where: { memberId: ctx.memberId, readAt: null } }),
    ]);

    return {
      rows: rows.map((row: any) => ({
        id: row.id,
        title: row.title,
        body: row.body,
        linkUrl: row.linkUrl,
        createdAt: row.createdAt.toISOString(),
        read: row.readAt !== null,
      })),
      unread,
    };
  });
}

export async function markNotificationsRead(
  ctx: MemberNotificationContext,
  input: { id?: string } = {},
): Promise<{ marked: number }> {
  return withTenant(ctx, async (tx) => {
    const result = await tx.notification.updateMany({
      // Scoped to this member's own rows as well as the tenant. Row-level
      // security already stops another gym's rows; this stops one member
      // marking another member's announcement read by passing its id.
      where: {
        memberId: ctx.memberId,
        readAt: null,
        ...(input.id ? { id: input.id } : {}),
      },
      data: { readAt: new Date() },
    });

    return { marked: result.count };
  });
}

/**
 * Just the unread count.
 *
 * Its own function because the member layout runs it on every page of the
 * portal, and that is no place to fetch fifty rows in order to display one
 * number.
 */
export async function unreadNotificationCount(
  ctx: MemberNotificationContext,
): Promise<number> {
  return withTenant(ctx, (tx) =>
    tx.notification.count({ where: { memberId: ctx.memberId, readAt: null } }),
  );
}
