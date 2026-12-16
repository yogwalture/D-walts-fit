import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { requirePermission, branchFilter, type ResolvedPermissions } from '../rbac/engine';
import { matchesAudience, type Audience, type MemberAudienceState } from '../comms/notifications';

/**
 * Promotional banners.
 *
 * A gym's offers have a life: "renew before the 31st and get a month free"
 * is true in January and wrong in February. An announcement cannot express
 * that -- it is a push a member reads once and clears -- so gyms resend the
 * same announcement every few days until the offer ends, which is how a
 * membership app teaches people to ignore it.
 *
 * A banner has a start date and an end date and stops showing itself. The
 * owner writes it once.
 *
 * Three decisions.
 *
 * It is text, not an image. There is no object storage in this app and no
 * credentials for any; the gym logo went into the database as the one
 * documented exception and explicitly not as a precedent. A banner is a
 * headline, a line of text and a button, drawn in the gym's own accent
 * colour -- which, since the colour is the gym's, already looks like theirs.
 *
 * The button can only point inside the app. A banner that could carry an
 * external link is a way to send a gym's whole membership to a site
 * somebody else chose, and the person writing the banner is not always the
 * person who owns the gym.
 *
 * The audience words are the same ones the member list and announcements
 * use, so "expiring" means the same set of people wherever it appears. That
 * is the point of the targeting: a renewal offer shown to somebody who
 * renewed yesterday is worse than no offer, because it says the gym is not
 * paying attention.
 */

export interface BannerContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

/** Where a banner is in its life, worked out from the dates. */
export type BannerState = 'live' | 'scheduled' | 'ended' | 'retired';

export interface BannerRow {
  id: string;
  title: string;
  body: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  audience: Audience;
  branchId: string | null;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
  displayOrder: number;
  state: BannerState;
}

export interface CreateBannerInput {
  title: string;
  body?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  audience: Audience;
  branchId?: string;
  startsOn: string;
  endsOn: string;
  displayOrder?: number;
}

/** The most banners one gym may have live at once. */
const MAX_LIVE = 5;

const isoDate = (value: Date): string => value.toISOString().slice(0, 10);

/** Midnight UTC for a YYYY-MM-DD, which is how the DATE columns compare. */
function asDate(value: string, field: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError('VALIDATION_FAILED', `${field} must be a date, as YYYY-MM-DD.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('VALIDATION_FAILED', `${field} is not a real date.`);
  }
  return parsed;
}

function stateOf(
  row: { isActive: boolean; startsOn: Date; endsOn: Date },
  today: Date,
): BannerState {
  if (!row.isActive) return 'retired';
  if (row.startsOn > today) return 'scheduled';
  if (row.endsOn < today) return 'ended';
  return 'live';
}

function toRow(row: {
  id: string;
  title: string;
  body: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  audience: string;
  branchId: string | null;
  startsOn: Date;
  endsOn: Date;
  isActive: boolean;
  displayOrder: number;
}, today: Date): BannerRow {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    ctaLabel: row.ctaLabel,
    ctaUrl: row.ctaUrl,
    audience: row.audience as Audience,
    branchId: row.branchId,
    startsOn: isoDate(row.startsOn),
    endsOn: isoDate(row.endsOn),
    isActive: row.isActive,
    displayOrder: row.displayOrder,
    state: stateOf(row, today),
  };
}

export async function createBanner(
  ctx: BannerContext,
  permissions: ResolvedPermissions,
  input: CreateBannerInput,
  meta: { ipAddress?: string } = {},
): Promise<{ id: string }> {
  requirePermission(permissions, 'crm.banner.manage');

  const title = input.title?.trim();
  if (!title) throw new AppError('VALIDATION_FAILED', 'Give the banner a headline.');

  const startsOn = asDate(input.startsOn, 'The start date');
  const endsOn = asDate(input.endsOn, 'The end date');
  if (endsOn < startsOn) {
    throw new AppError('VALIDATION_FAILED', 'The banner cannot end before it starts.');
  }

  // A button with no text is a button nobody can read, and text with no
  // destination is a button that does nothing when tapped. Both of those
  // reach a member before anybody notices.
  const ctaLabel = input.ctaLabel?.trim() || null;
  const ctaUrl = input.ctaUrl?.trim() || null;
  if (ctaLabel && !ctaUrl) {
    throw new AppError('VALIDATION_FAILED', 'A button needs somewhere to go.');
  }
  if (ctaUrl && !ctaLabel) {
    throw new AppError('VALIDATION_FAILED', 'A button needs something written on it.');
  }
  if (ctaUrl && !ctaUrl.startsWith('/')) {
    throw new AppError(
      'VALIDATION_FAILED',
      'A banner can only link inside the app, so the link must start with /.',
    );
  }

  const today = new Date(`${isoDate(new Date())}T00:00:00.000Z`);

  return withTenant(ctx, async (tx) => {
    // Counted inside the transaction: two people adding the sixth banner at
    // once would both pass a check made outside it.
    const live = await tx.promoBanner.count({
      where: {
        deletedAt: null,
        isActive: true,
        startsOn: { lte: today },
        endsOn: { gte: today },
      },
    });
    if (live >= MAX_LIVE && startsOn <= today && endsOn >= today) {
      throw new AppError(
        'VALIDATION_FAILED',
        `Five banners are already live. A member's home screen is not a billboard — retire one first.`,
      );
    }

    const banner = await tx.promoBanner.create({
      data: {
        organizationId: ctx.organizationId,
        branchId: input.branchId ?? null,
        title,
        body: input.body?.trim() || null,
        ctaLabel,
        ctaUrl,
        audience: input.audience,
        startsOn,
        endsOn,
        displayOrder: input.displayOrder ?? 0,
        createdByUserId: ctx.userId,
      },
      select: { id: true },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'crm.banner.created',
      entityType: 'PromoBanner',
      entityId: banner.id,
      summary: `Banner "${title}" for ${input.audience}, ${input.startsOn} to ${input.endsOn}`,
      ipAddress: meta.ipAddress,
    });

    return { id: banner.id };
  });
}

export async function listBanners(
  ctx: BannerContext,
  permissions: ResolvedPermissions,
): Promise<BannerRow[]> {
  requirePermission(permissions, 'crm.banner.read');
  const branches = branchFilter(permissions, 'crm.banner.read');
  const today = new Date(`${isoDate(new Date())}T00:00:00.000Z`);

  return withTenant(ctx, async (tx) => {
    const where: Record<string, unknown> = { deletedAt: null };
    // A banner with no branch belongs to the whole gym, so somebody scoped
    // to one branch still has to see it -- they are being asked about it at
    // their own front desk.
    if (branches) where.OR = [{ branchId: branches }, { branchId: null }];

    const rows = await tx.promoBanner.findMany({
      where,
      orderBy: [{ isActive: 'desc' }, { startsOn: 'desc' }, { displayOrder: 'asc' }],
      take: 200,
      select: {
        id: true,
        title: true,
        body: true,
        ctaLabel: true,
        ctaUrl: true,
        audience: true,
        branchId: true,
        startsOn: true,
        endsOn: true,
        isActive: true,
        displayOrder: true,
      },
    });

    return rows.map((row) => toRow(row, today));
  });
}

/**
 * Takes a banner down without deleting it.
 *
 * Retired rather than removed: a gym owner wants to know what they ran last
 * March and whether it did anything, and an offer nobody can look up again
 * is an offer nobody learns from.
 */
export async function retireBanner(
  ctx: BannerContext,
  permissions: ResolvedPermissions,
  id: string,
  meta: { ipAddress?: string } = {},
): Promise<{ id: string }> {
  requirePermission(permissions, 'crm.banner.manage');

  return withTenant(ctx, async (tx) => {
    const banner = await tx.promoBanner.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, title: true, isActive: true },
    });
    if (!banner) throw new AppError('NOT_FOUND', 'That banner does not exist.');
    if (!banner.isActive) return { id: banner.id };

    await tx.promoBanner.update({ where: { id: banner.id }, data: { isActive: false } });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'crm.banner.retired',
      entityType: 'PromoBanner',
      entityId: banner.id,
      summary: `Banner "${banner.title}" taken down`,
      ipAddress: meta.ipAddress,
    });

    return { id: banner.id };
  });
}

export interface MemberBanner {
  id: string;
  title: string;
  body: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
}

/**
 * The banners this member should actually see.
 *
 * Reached from the member portal, where the caller is a member rather than a
 * staff account, so there is no permission to require: a member's own home
 * screen is scoped by their member id, the way the rest of the portal is.
 *
 * Two queries down one connection rather than one per banner. The member's
 * own state decides every audience, so it is worth loading once.
 */
export async function bannersForMember(
  ctx: { organizationId: string; userId: string },
  memberId: string,
): Promise<MemberBanner[]> {
  const now = new Date();
  const today = new Date(`${isoDate(now)}T00:00:00.000Z`);

  return withTenant(ctx, async (tx) => {
    const [member, banners] = await Promise.all([
      tx.member.findFirst({
        where: { id: memberId, deletedAt: null },
        select: {
          status: true,
          branchId: true,
          membershipExpiresAt: true,
          outstandingAmount: true,
          subscriptions: {
            where: { isDemo: true, status: 'ACTIVE', deletedAt: null },
            select: { id: true },
            take: 1,
          },
        },
      }),
      tx.promoBanner.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          startsOn: { lte: today },
          endsOn: { gte: today },
        },
        orderBy: [{ displayOrder: 'asc' }, { startsOn: 'desc' }],
        take: MAX_LIVE,
        select: {
          id: true,
          title: true,
          body: true,
          ctaLabel: true,
          ctaUrl: true,
          audience: true,
          branchId: true,
        },
      }),
    ]);

    if (!member) return [];

    const state: MemberAudienceState = {
      status: member.status,
      membershipExpiresAt: member.membershipExpiresAt,
      outstandingAmount: Number(member.outstandingAmount ?? 0),
      hasDemoSubscription: member.subscriptions.length > 0,
    };

    return banners
      .filter((banner) => banner.branchId === null || banner.branchId === member.branchId)
      .filter((banner) => matchesAudience(state, banner.audience as Audience, now))
      .map((banner) => ({
        id: banner.id,
        title: banner.title,
        body: banner.body,
        ctaLabel: banner.ctaLabel,
        ctaUrl: banner.ctaUrl,
      }));
  });
}
