import { withTenant } from '@gym/db';
import { writeAudit } from '../audit/log';
import { AppError } from '../errors';
import { requirePermission, type ResolvedPermissions } from '../rbac/engine';

/**
 * The gym's own details — the ones that end up on a tax invoice.
 *
 * `OrgSetting.gstin` was read in three places in the billing code and
 * written in none. `org.profile.read` and `org.profile.update` were seeded
 * as permissions and granted to owners and managers from the first
 * migration. Between them sat nothing at all: no service, no endpoint, no
 * screen. A gym could not enter its own GSTIN, so every GST invoice the
 * product has issued carried a blank one, and a gym registered under the
 * wrong name stayed that way for good.
 *
 * Three tables hold these fields and a gym owner should not have to know
 * that. One screen writes all three in one transaction.
 */

export interface OrgContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

export interface GymProfile {
  name: string;
  legalName: string | null;
  gstin: string | null;
  panNumber: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  /** The gym's accent colour. Drives the whole palette on their own pages. */
  accentColor: string;
  /** When the logo was last uploaded, or null when there is none. */
  logoUpdatedAt: string | null;
  /** True once there is enough here to print a compliant tax invoice. */
  invoiceReady: boolean;
}

/** What the address looks like once stored. */
interface StoredAddress {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

export async function getGymProfile(
  ctx: OrgContext,
  permissions: ResolvedPermissions,
): Promise<GymProfile> {
  requirePermission(permissions, 'org.profile.read');

  return withTenant(ctx, async (tx) => {
    const [org, settings, branding] = await Promise.all([
      tx.organization.findFirstOrThrow({ select: { name: true, legalName: true } }),
      tx.orgSetting.findFirst({
        select: {
          gstin: true,
          panNumber: true,
          contactPhone: true,
          contactEmail: true,
          legalAddress: true,
        },
      }),
      tx.orgBranding.findFirst({ select: { accentColor: true, logoUpdatedAt: true } }),
    ]);

    const address = (settings?.legalAddress ?? {}) as StoredAddress;

    // A tax invoice needs the seller's GSTIN and an address with a state,
    // because the state decides whether the tax is CGST+SGST or IGST.
    const invoiceReady = Boolean(settings?.gstin && address.line1 && address.state);

    return {
      name: org.name,
      legalName: org.legalName,
      gstin: settings?.gstin ?? null,
      panNumber: settings?.panNumber ?? null,
      contactPhone: settings?.contactPhone ?? null,
      contactEmail: settings?.contactEmail ?? null,
      addressLine1: address.line1 ?? null,
      addressLine2: address.line2 ?? null,
      city: address.city ?? null,
      state: address.state ?? null,
      postalCode: address.postalCode ?? null,
      accentColor: branding?.accentColor ?? '#BF0F0B',
      logoUpdatedAt: branding?.logoUpdatedAt?.toISOString() ?? null,
      invoiceReady,
    };
  });
}

export interface GymProfileUpdate {
  name: string;
  /** A six-digit hex colour. Rejected rather than stored if it is not. */
  accentColor?: string;
  legalName?: string;
  gstin?: string;
  panNumber?: string;
  contactPhone?: string;
  contactEmail?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

/**
 * How a field is interpreted, which is the difference between editing a
 * gym's details and quietly destroying them.
 *
 * Absent means "leave this alone". Empty means "clear it". Collapsing the
 * two would make a request that changes only the name wipe the GSTIN, the
 * PAN and the whole address along with it — which is exactly what the
 * isolation test caught the first version of this doing.
 */
const patch = (value: string | undefined): string | null | undefined => {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

/** Only the keys actually present, so Prisma leaves the rest untouched. */
const given = <T>(entries: Record<string, T | undefined>): Record<string, T> =>
  Object.fromEntries(Object.entries(entries).filter(([, v]) => v !== undefined)) as Record<
    string,
    T
  >;

export async function updateGymProfile(
  ctx: OrgContext,
  permissions: ResolvedPermissions,
  input: GymProfileUpdate,
  meta: { ipAddress?: string } = {},
): Promise<GymProfile> {
  requirePermission(permissions, 'org.profile.update');

  await withTenant(ctx, async (tx) => {
    const before = await tx.organization.findFirstOrThrow({
      select: { id: true, name: true },
    });

    const name = input.name.trim();

    await tx.organization.update({
      where: { id: before.id },
      data: {
        name,
        ...given({ legalName: patch(input.legalName) }),
      },
    });

    /*
     * Rename the gym everywhere it is shown, not just in the record.
     *
     * The sidebar and the greeting read branding.displayName and fall back
     * to the name, so a gym that renamed itself kept seeing the old name on
     * every screen and reasonably concluded the rename had not worked. It
     * had; it just was not the field anybody looks at.
     *
     * Only when the display name was mirroring the old one. A gym that
     * deliberately trades under a different name than it is registered
     * under has set this on purpose, and it is not ours to overwrite.
     */
    if (before.name !== name) {
      await tx.orgBranding.updateMany({
        where: { displayName: before.name },
        data: { displayName: name },
      });
    }

    /*
     * The gym's colour.
     *
     * Validated here rather than trusted, because this value is written
     * into a <style> block on every page of their portal. A field that
     * reaches CSS unchecked is a field that can close the rule and open
     * another one, so anything that is not six hex digits is refused
     * outright rather than sanitised into something almost right.
     */
    if (input.accentColor !== undefined) {
      const colour = input.accentColor.trim();
      if (!/^#[0-9a-f]{6}$/i.test(colour)) {
        throw new AppError('VALIDATION_FAILED', 'Pick one of the colours offered.', [
          { field: 'accentColor', issue: 'Not a colour' },
        ]);
      }
      await tx.orgBranding.updateMany({ data: { accentColor: colour.toUpperCase() } });
    }

    const existing = await tx.orgSetting.findFirst({
      select: { id: true, legalAddress: true },
    });

    // Merged over what is already stored, for the same reason: a request
    // that sets only the city must not blank the street.
    const stored = (existing?.legalAddress ?? {}) as StoredAddress;
    const legalAddress: StoredAddress = {
      ...stored,
      ...given({
        line1: patch(input.addressLine1),
        line2: patch(input.addressLine2),
        city: patch(input.city),
        state: patch(input.state),
        postalCode: patch(input.postalCode),
      }),
    };

    // upsert, because a gym registered before settings existed has no row.
    // The create branch carries organizationId explicitly; the tenant
    // extension stamps it, and a mismatch would be refused rather than
    // silently writing to another gym.
    const settingsFields = {
      ...given({
        gstin: patch(input.gstin)?.toUpperCase() ?? patch(input.gstin),
        panNumber: patch(input.panNumber)?.toUpperCase() ?? patch(input.panNumber),
        contactPhone: patch(input.contactPhone),
        contactEmail: patch(input.contactEmail)?.toLowerCase() ?? patch(input.contactEmail),
      }),
      legalAddress,
    };

    if (existing) {
      await tx.orgSetting.update({ where: { id: existing.id }, data: settingsFields });
    } else {
      await tx.orgSetting.create({
        data: { organizationId: ctx.organizationId, ...settingsFields },
      });
    }

    /*
     * The primary branch carries the address a member sees and the one a
     * receptionist reads off the screen. Keeping it in step with the legal
     * address is what stops a gym having two different addresses depending
     * on which screen you opened — but only when the branch has none of
     * its own yet, because a second branch is a different building.
     */
    const primary = await tx.branch.findFirst({
      where: { isPrimary: true, deletedAt: null },
      select: { id: true, addressLine1: true, phone: true },
    });

    if (primary) {
      await tx.branch.update({
        where: { id: primary.id },
        data: {
          addressLine1: primary.addressLine1 ?? legalAddress.line1,
          ...given({
            addressLine2: legalAddress.line2,
            city: legalAddress.city,
            state: legalAddress.state,
            postalCode: legalAddress.postalCode,
          }),
          phone: primary.phone ?? patch(input.contactPhone) ?? undefined,
        },
      });
    }

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'org.profile.updated',
      entityType: 'Organization',
      entityId: before.id,
      summary:
        before.name === input.name.trim()
          ? 'gym details updated'
          : `renamed from ${before.name} to ${input.name.trim()}`,
      ipAddress: meta.ipAddress,
    });
  });

  return getGymProfile(ctx, permissions);
}
