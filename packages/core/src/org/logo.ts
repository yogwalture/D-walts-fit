import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { requirePermission, type ResolvedPermissions } from '../rbac/engine';

/**
 * The gym's logo.
 *
 * Stored in the database rather than a bucket. This application has no
 * object storage and no credentials for any, and a logo is the one upload
 * small enough not to need one: a few hundred kilobytes, written once a
 * year, read from behind a cache header. Member documents are the same
 * problem at a hundred times the volume and still wait on a real file
 * store -- this is not the precedent for those.
 *
 * SVG IS REFUSED, and that is a security decision rather than a limitation.
 * An SVG is a document: it can carry <script>, and served from this app's
 * own origin that script runs with the session cookie of whoever is looking
 * at it. A gym owner uploading a logo from a designer is not in a position
 * to know whether the file they were sent contains one. PNG, JPEG and WebP
 * cannot execute anything, so those are what the field takes.
 *
 * The declared type is not trusted either. A browser will happily label
 * anything image/png, so the first bytes are read and have to agree.
 */

export interface LogoContext {
  organizationId: string;
  userId: string;
}

/** Comfortably past any real logo, far short of anything worth storing in a row. */
const MAX_BYTES = 512 * 1024;

type AllowedType = 'image/png' | 'image/jpeg' | 'image/webp';

/** What the file actually is, read from its first bytes rather than its label. */
export function sniffImage(bytes: Uint8Array): AllowedType | null {
  const at = (i: number) => bytes[i];

  if (
    bytes.length > 8 &&
    at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47 &&
    at(4) === 0x0d && at(5) === 0x0a && at(6) === 0x1a && at(7) === 0x0a
  ) {
    return 'image/png';
  }

  if (bytes.length > 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) {
    return 'image/jpeg';
  }

  // RIFF....WEBP
  if (
    bytes.length > 12 &&
    at(0) === 0x52 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x46 &&
    at(8) === 0x57 && at(9) === 0x45 && at(10) === 0x42 && at(11) === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export async function setGymLogo(
  ctx: LogoContext,
  permissions: ResolvedPermissions,
  input: { bytes: Uint8Array },
  meta: { ipAddress?: string } = {},
): Promise<{ mimeType: AllowedType; updatedAt: string }> {
  requirePermission(permissions, 'org.profile.update');

  if (input.bytes.length === 0) {
    throw new AppError('VALIDATION_FAILED', 'That file was empty.');
  }
  if (input.bytes.length > MAX_BYTES) {
    throw new AppError(
      'VALIDATION_FAILED',
      `That image is larger than ${Math.round(MAX_BYTES / 1024)} KB. A logo does not need to be.`,
    );
  }

  const mimeType = sniffImage(input.bytes);
  if (!mimeType) {
    throw new AppError(
      'VALIDATION_FAILED',
      'That is not a PNG, JPEG or WebP image. SVG files are not accepted, because they can carry code.',
    );
  }

  const updatedAt = new Date();

  return withTenant(ctx, async (tx) => {
    await tx.orgBranding.updateMany({
      data: {
        logoBytes: Buffer.from(input.bytes),
        logoMimeType: mimeType,
        logoUpdatedAt: updatedAt,
      },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'org.logo.updated',
      entityType: 'OrgBranding',
      entityId: ctx.organizationId,
      summary: `Logo updated (${Math.round(input.bytes.length / 1024)} KB ${mimeType})`,
      ipAddress: meta.ipAddress,
    });

    return { mimeType, updatedAt: updatedAt.toISOString() };
  });
}

export async function clearGymLogo(
  ctx: LogoContext,
  permissions: ResolvedPermissions,
  meta: { ipAddress?: string } = {},
): Promise<void> {
  requirePermission(permissions, 'org.profile.update');

  await withTenant(ctx, async (tx) => {
    await tx.orgBranding.updateMany({
      data: { logoBytes: null, logoMimeType: null, logoUpdatedAt: null },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'org.logo.removed',
      entityType: 'OrgBranding',
      entityId: ctx.organizationId,
      summary: 'Logo removed',
      ipAddress: meta.ipAddress,
    });
  });
}

/**
 * The bytes, for the route that serves them.
 *
 * No permission check: this is the gym's own logo shown in the gym's own
 * portal, and every signed-in person there already sees it in the sidebar.
 * It is still tenant-scoped -- withTenant means one gym cannot fetch
 * another's -- which is the property that actually matters.
 */
export async function getGymLogo(
  ctx: LogoContext,
): Promise<{ bytes: Buffer; mimeType: string; updatedAt: Date } | null> {
  return withTenant(ctx, async (tx) => {
    const row = await tx.orgBranding.findFirst({
      select: { logoBytes: true, logoMimeType: true, logoUpdatedAt: true },
    });
    if (!row?.logoBytes || !row.logoMimeType) return null;
    return {
      bytes: Buffer.from(row.logoBytes),
      mimeType: row.logoMimeType,
      updatedAt: row.logoUpdatedAt ?? new Date(0),
    };
  });
}
