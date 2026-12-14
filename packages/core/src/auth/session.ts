import { withActor, withTenant } from '@gym/db';
import type { SessionView } from '@gym/contracts';
import { AppError, unauthenticated } from '../errors';
import { resolvePermissions, type ResolvedPermissions } from '../rbac/engine';
import { generateToken, hashToken } from './password';

const WEB_SESSION_DAYS = 30;
const MOBILE_ACCESS_MINUTES = 15;
const MOBILE_REFRESH_DAYS = 60;

export interface ActorContext {
  userId: string;
  sessionId: string;
  organizationId: string | null;
  permissions: ResolvedPermissions;
  isPlatformAdmin: boolean;
  /**
   * The member record this user is, where they are one.
   *
   * Resolved from the session, never from a parameter: a portal that took
   * the member id from the URL would show anyone who edited it somebody
   * else's invoices.
   */
  memberId?: string | null;
}

// ------------------------------------------------------------- create ---

export interface CreatedSession {
  sessionId: string;
  token: string;
  refreshToken?: string;
  expiresAt: Date;
}

/**
 * Creates a session row and returns the raw token exactly once. Only its
 * hash is stored, so a database dump yields no usable session.
 *
 * Runs on the unextended client: `sessions` is the authentication primitive
 * and deliberately sits outside row-level security — see docs/SECURITY.md.
 */
export async function createSession(
   
  db: any,
  input: {
    userId: string;
    organizationId: string | null;
    type: 'WEB' | 'MOBILE';
    ipAddress?: string;
    userAgent?: string;
    deviceId?: string;
    mfaSatisfied?: boolean;
  },
): Promise<CreatedSession> {
  const access = generateToken();
  const now = Date.now();

  const expiresAt =
    input.type === 'WEB'
      ? new Date(now + WEB_SESSION_DAYS * 864e5)
      : new Date(now + MOBILE_ACCESS_MINUTES * 60_000);

  const refresh = input.type === 'MOBILE' ? generateToken() : undefined;

  const session = await db.session.create({
    data: {
      userId: input.userId,
      organizationId: input.organizationId,
      type: input.type,
      tokenHash: access.hash,
      refreshTokenHash: refresh?.hash,
      expiresAt,
      refreshExpiresAt: refresh ? new Date(now + MOBILE_REFRESH_DAYS * 864e5) : undefined,
      mfaSatisfiedAt: input.mfaSatisfied ? new Date() : undefined,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent?.slice(0, 500),
      deviceId: input.deviceId,
    },
    select: { id: true },
  });

  return {
    sessionId: session.id,
    token: access.token,
    refreshToken: refresh?.token,
    expiresAt,
  };
}

// ------------------------------------------------------------ resolve ---

/**
 * Turns a bearer token or session cookie into everything a request needs:
 * who the actor is, which gym they are acting in, and exactly what they may
 * do there.
 *
 * Resolved once per request and cached for it. This is the only place the
 * tenant is decided — never from a URL, header or request body.
 */
/** What one authenticated request needs to know about its tenant. */
interface TenantContextRow {
  org_user_id: string | null;
  role_key: string | null;
  role_name: string | null;
  role_permissions: Array<{ permissionKey: string; scope: string }>;
  branch_ids: string[];
  overrides: Array<{ permissionKey: string; allow: boolean; scope: string }>;
  organization: {
    id: string;
    name: string;
    slug: string;
    status: string;
    displayName: string | null;
    primaryColor: string | null;
    accentColor: string | null;
    logoUpdatedAt: Date | string | null;
  } | null;
  member: {
    id: string;
    memberCode: string;
    firstName: string;
    lastName: string | null;
  } | null;
  subscription: { status: string; isReadOnly: boolean; features: string[] } | null;
}

/**
 * The role, the branches, the overrides, the gym, the member record and the
 * plan -- in one statement.
 *
 * These were four Prisma calls in a `Promise.all` inside one transaction,
 * which serialises: four round trips, plus the context statement, on every
 * request. They are the same reads against the same indexes, gathered into
 * one SELECT.
 *
 * Every piece hangs off the `me` CTE, which requires a live org_users row
 * for this user in this gym. That is deliberate: if the membership has been
 * revoked, `me` is empty, and the whole statement returns nulls rather than
 * the gym's name and plan to somebody who is no longer in it. Row-level
 * security would scope the reads anyway; this makes it true of the query
 * itself as well.
 */
async function readTenantContext(
  userId: string,
  organizationId: string,
): Promise<TenantContextRow | null> {
  return withTenant({ organizationId, userId }, async (tx) => {
    const [row] = await tx.$queryRaw<TenantContextRow[]>`
      WITH me AS (
        SELECT ou."id", ou."roleId", r."id" AS role_id, r."key" AS role_key, r."name" AS role_name
          FROM org_users ou
          JOIN roles r ON r."id" = ou."roleId"
         WHERE ou."userId" = ${userId}::uuid
           AND ou."organizationId" = ${organizationId}::uuid
           AND ou."deletedAt" IS NULL
           AND ou."status" = 'ACTIVE'
         LIMIT 1
      )
      SELECT
        (SELECT me."id" FROM me)        AS org_user_id,
        (SELECT me.role_key FROM me)    AS role_key,
        (SELECT me.role_name FROM me)   AS role_name,

        COALESCE((
          SELECT json_agg(json_build_object('permissionKey', rp."permissionKey", 'scope', rp."scope"))
            FROM role_permissions rp, me
           WHERE rp."roleId" = me.role_id
        ), '[]'::json) AS role_permissions,

        COALESCE((
          SELECT json_agg(b."branchId")
            FROM org_user_branches b, me
           WHERE b."orgUserId" = me."id"
        ), '[]'::json) AS branch_ids,

        COALESCE((
          SELECT json_agg(json_build_object(
                   'permissionKey', o."permissionKey", 'allow', o."allow", 'scope', o."scope"))
            FROM user_permission_overrides o, me
           WHERE o."orgUserId" = me."id"
        ), '[]'::json) AS overrides,

        (SELECT row_to_json(x) FROM (
            SELECT org."id", org."name", org."slug", org."status",
                   br."displayName", br."primaryColor", br."accentColor",
                   br."logoUpdatedAt"
              FROM organizations org
              LEFT JOIN org_branding br ON br."organizationId" = org."id"
             WHERE org."id" = ${organizationId}::uuid
               AND EXISTS (SELECT 1 FROM me)
             LIMIT 1
         ) x) AS organization,

        (SELECT row_to_json(y) FROM (
            SELECT m."id", m."memberCode", m."firstName", m."lastName"
              FROM members m
             WHERE m."userId" = ${userId}::uuid
               AND m."deletedAt" IS NULL
               AND EXISTS (SELECT 1 FROM me)
             LIMIT 1
         ) y) AS member,

        (SELECT row_to_json(z) FROM (
            SELECT ts."status", ts."isReadOnly", pp."features"
              FROM tenant_subscriptions ts
              JOIN platform_plans pp ON pp."id" = ts."platformPlanId"
             WHERE EXISTS (SELECT 1 FROM me)
             LIMIT 1
         ) z) AS subscription`;

    return row ?? null;
  });
}

export async function resolveSession(
   
  db: any,
  rawToken: string,
): Promise<{ actor: ActorContext; view: SessionView }> {
  // One statement, not two. Prisma's default relation strategy fetches a
  // nested select with a second query, so `session.user` cost its own round
  // trip -- and against a database in another country a round trip is the
  // whole cost of a small read. Sessions and users sit outside row-level
  // security by design (docs/SECURITY.md): they are consulted before any
  // tenant is known, which is why this can join them directly.
  const [session] = await db.$queryRaw<
    Array<{
      id: string;
      userId: string;
      organizationId: string | null;
      expiresAt: Date;
      revokedAt: Date | null;
      user_id: string | null;
      email: string | null;
      fullName: string | null;
      status: string | null;
      mfaEnabled: boolean | null;
      isPlatformAdmin: boolean | null;
      deletedAt: Date | null;
    }>
  >`
    SELECT s."id", s."userId", s."organizationId", s."expiresAt", s."revokedAt",
           u."id" AS user_id, u."email", u."fullName", u."status"::text AS status,
           u."mfaEnabled", u."isPlatformAdmin", u."deletedAt"
      FROM sessions s
      LEFT JOIN users u ON u."id" = s."userId"
     WHERE s."tokenHash" = ${hashToken(rawToken)}
     LIMIT 1`;

  if (!session || session.revokedAt) throw unauthenticated();
  if (session.expiresAt.getTime() < Date.now()) {
    throw new AppError('SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  }
  if (!session.user_id || session.deletedAt) throw unauthenticated();
  if (session.status === 'DISABLED') {
    throw new AppError('ACCOUNT_DISABLED', 'This account has been disabled.');
  }

  const user = {
    id: session.user_id,
    email: session.email!,
    fullName: session.fullName!,
    mfaEnabled: session.mfaEnabled ?? false,
    isPlatformAdmin: session.isPlatformAdmin ?? false,
  };

  /**
   * Everything else, in two transactions that run at the same time.
   *
   * This used to be three trips to the database in sequence -- the session
   * row, then the memberships, then the tenant reads -- and the tenant
   * block handed four queries to `Promise.all`, which reads as concurrent
   * and is not: a transaction is pinned to one connection and the query
   * engine sends statements down it in turn. Counted honestly that was
   * eight round trips on EVERY authenticated request, and the production
   * database answers from Singapore at ~350 ms a trip. Three seconds of
   * waiting before a page had begun its own work, on every page.
   *
   * It is three trips now: the session row, then the memberships and the
   * tenant reads side by side, each a context statement and one query.
   *
   * The membership and suspension checks moved inside the tenant query
   * rather than gating it, which is what lets the two run together. They
   * are not weaker for it: the org_users row is required to be ACTIVE and
   * not deleted, and every other piece is conditional on it existing, so a
   * revoked membership returns nothing at all rather than a gym's name.
   */
  const [memberships, resolved] = await Promise.all([
    // One statement again: the nested role and organization selects were two
    // more round trips on their own.
    withActor(session.userId, async (tx) =>
      tx.$queryRaw<
        Array<{ organizationId: string; name: string; slug: string; roleKey: string }>
      >`
        SELECT ou."organizationId", org."name", org."slug", r."key" AS "roleKey"
          FROM org_users ou
          JOIN roles r ON r."id" = ou."roleId"
          JOIN organizations org ON org."id" = ou."organizationId"
         WHERE ou."userId" = ${session.userId}::uuid
           AND ou."status" = 'ACTIVE'
           AND ou."deletedAt" IS NULL
         ORDER BY org."name"
         LIMIT 50`,
    ),
    session.organizationId
      ? readTenantContext(session.userId, session.organizationId)
      : Promise.resolve(null),
  ]);

  const membershipViews = memberships.map((m) => ({
    organizationId: m.organizationId,
    name: m.name,
    slug: m.slug,
    roleKey: m.roleKey,
  }));

  // Platform admin with no gym selected: a valid state, with platform
  // permissions and no tenant.
  if (!session.organizationId) {
    const permissions = resolvePermissions({
      roleKey: user.isPlatformAdmin ? 'SUPER_ADMIN' : null,
      rolePermissions: [],
      overrides: [],
      branchIds: [],
      planFeatures: [],
      isPlatformAdmin: user.isPlatformAdmin,
    });

    return {
      actor: {
        userId: session.userId,
        sessionId: session.id,
        organizationId: null,
        permissions,
        isPlatformAdmin: user.isPlatformAdmin,
        memberId: null,
      },
      view: {
        user,
        organization: null,
        role: null,
        member: null,
        permissions: permissions.grants,
        planLocked: permissions.lockedByPlan,
        branchIds: [],
        memberships: membershipViews,
      },
    };
  }

  if (!resolved?.org_user_id || !resolved.organization) {
    // The membership was revoked while the session was alive.
    throw new AppError('FORBIDDEN', 'Your access to this gym has been removed.');
  }
  if (resolved.organization?.status === 'SUSPENDED') {
    throw new AppError('ORGANIZATION_SUSPENDED', 'This gym account is suspended.');
  }

  const permissions = resolvePermissions({
    roleKey: resolved.role_key,
    rolePermissions: resolved.role_permissions ?? [],
    overrides: resolved.overrides ?? [],
    branchIds: (resolved.branch_ids ?? []).filter(Boolean),
    planFeatures: resolved.subscription?.features ?? [],
    isPlatformAdmin: user.isPlatformAdmin,
    isReadOnly: resolved.subscription?.isReadOnly ?? false,
  });

  return {
    actor: {
      userId: session.userId,
      sessionId: session.id,
      organizationId: session.organizationId,
      permissions,
      isPlatformAdmin: user.isPlatformAdmin,
      memberId: resolved.member?.id ?? null,
    },
    view: {
      user,
      organization: {
        id: resolved.organization!.id,
        name: resolved.organization!.name,
        slug: resolved.organization!.slug,
        status: resolved.organization!.status,
        branding: {
          displayName: resolved.organization!.displayName ?? null,
          primaryColor: resolved.organization!.primaryColor ?? '#0B0807',
          accentColor: resolved.organization!.accentColor ?? '#BF0F0B',
          // Only when it changed, never the image itself: this query runs on
          // every request and the bytes have no business in it.
          logoUpdatedAt: resolved.organization!.logoUpdatedAt
            ? new Date(resolved.organization!.logoUpdatedAt).toISOString()
            : null,
        },
      },
      role: { key: resolved.role_key!, name: resolved.role_name! },
      member: resolved.member
        ? {
            id: resolved.member.id,
            memberCode: resolved.member.memberCode,
            name: `${resolved.member.firstName} ${resolved.member.lastName ?? ''}`.trim(),
          }
        : null,
      permissions: permissions.grants,
      planLocked: permissions.lockedByPlan,
      branchIds: permissions.branchIds,
      memberships: membershipViews,
    },
  };
}

// ------------------------------------------------------------- switch ---

/**
 * Changes the acting organization on the session row.
 *
 * The membership is checked here, server-side, against org_users. There is
 * no client-side path to a different tenant: editing a URL or a cookie value
 * changes nothing, because the tenant is read from this row and nowhere else.
 */
export async function switchOrganization(
   
  db: any,
  input: { sessionId: string; userId: string; organizationId: string },
): Promise<void> {
  const membership = await withActor(input.userId, async (tx) =>
    tx.orgUser.findFirst({
      where: {
        userId: input.userId,
        organizationId: input.organizationId,
        status: 'ACTIVE',
        deletedAt: null,
      },
      select: { id: true, organization: { select: { status: true } } },
    }),
  );

  if (!membership) {
    throw new AppError('FORBIDDEN', 'You do not have access to that gym.');
  }
  if (membership.organization.status === 'SUSPENDED') {
    throw new AppError('ORGANIZATION_SUSPENDED', 'That gym account is suspended.');
  }

  await db.session.update({
    where: { id: input.sessionId },
    data: { organizationId: input.organizationId, lastActiveAt: new Date() },
  });
}

// ------------------------------------------------------------- revoke ---

export async function revokeSession(db: any, sessionId: string): Promise<void> {
  await db.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Used after a password reset: every existing session dies. */
export async function revokeAllSessionsForUser(db: any, userId: string): Promise<number> {
  const result = await db.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count;
}
