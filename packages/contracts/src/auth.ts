import { z } from 'zod';
import { email, phone, uuid } from './common';

/**
 * Password policy: length over composition rules. A long passphrase beats
 * "P@ssw0rd!" and people actually remember it. Breached-password checking
 * happens server-side at registration and change time.
 */
export const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(200)
  .refine((v) => v.trim().length >= 8, 'Spaces alone do not count');

export const loginInput = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
  /** Present on the second step when the account has MFA enabled. */
  totp: z.string().regex(/^\d{6}$/).optional(),
  rememberDevice: z.boolean().default(false),
});

export const memberOtpRequestInput = z.object({
  identifier: z.union([email, phone]),
  organizationSlug: z.string().min(1),
});

export const memberOtpVerifyInput = z.object({
  identifier: z.union([email, phone]),
  organizationSlug: z.string().min(1),
  code: z.string().regex(/^\d{6}$/),
});

export const forgotPasswordInput = z.object({ email });

export const resetPasswordInput = z.object({
  token: z.string().min(32),
  password,
});

export const changePasswordInput = z.object({
  currentPassword: z.string().min(1),
  password,
});

export const acceptInvitationInput = z.object({
  token: z.string().min(32),
  fullName: z.string().trim().min(2).max(120),
  password,
});

export const switchOrganizationInput = z.object({ organizationId: uuid });

export const enableMfaInput = z.object({ totp: z.string().regex(/^\d{6}$/) });

/**
 * Self-serve gym registration. Creates the tenant, its first branch, the
 * owner account and a trial subscription in one transaction.
 */
export const registerGymInput = z.object({
  gymName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(120),
  email,
  phone,
  password,
  city: z.string().trim().min(2).max(80).optional(),
  planKey: z.enum(['STARTER', 'GROWTH', 'PROFESSIONAL', 'ENTERPRISE']).default('STARTER'),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the terms to continue' }),
  }),
});

export type LoginInput = z.infer<typeof loginInput>;
export type RegisterGymInput = z.infer<typeof registerGymInput>;
export type SwitchOrganizationInput = z.infer<typeof switchOrganizationInput>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationInput>;

/** What /api/v1/session returns. The client builds its whole UI from this. */
export interface SessionView {
  user: {
    id: string;
    email: string;
    fullName: string;
    mfaEnabled: boolean;
    isPlatformAdmin: boolean;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
    status: string;
    branding: {
      displayName: string | null;
      primaryColor: string;
      accentColor: string;
      logoUpdatedAt: string | null;
    };
  } | null;
  role: { key: string; name: string } | null;
  /** Set when the signed-in user is a member of this gym, not staff. */
  member: { id: string; memberCode: string; name: string } | null;
  /** Resolved permission keys mapped to their scope. */
  permissions: Record<string, 'ALL' | 'BRANCH' | 'OWN'>;
  /**
   * Permissions this role holds but the gym's plan withholds, mapped to the
   * feature that unlocks them. The sidebar uses it to show a locked area
   * instead of hiding it.
   */
  planLocked: Record<string, string>;
  branchIds: string[];
  /** Every organization this user may switch into. */
  memberships: Array<{ organizationId: string; name: string; slug: string; roleKey: string }>;
}

export const inviteStaffInput = z.object({
  email,
  fullName: z.string().trim().min(2).max(120),
  roleId: uuid,
  branchIds: z.array(uuid).max(50).default([]),
});

export const setStaffStatusInput = z.object({
  orgUserId: uuid,
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

export const changeStaffRoleInput = z.object({
  orgUserId: uuid,
  roleId: uuid,
});

export const disableMfaInput = z.object({
  password: z.string().min(1),
});

export const setGymStatusInput = z.object({
  organizationId: uuid,
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  reason: z.string().trim().max(500).optional(),
});

export type InviteStaffInput = z.infer<typeof inviteStaffInput>;

/** A branch of the gym. Codes are upper-cased so MAIN and main are one thing. */
export const branchInput = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(120),
  code: z.string().trim().max(20).optional(),
  city: z.string().trim().max(80).optional(),
  addressLine1: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(20).optional(),
  timezone: z.string().trim().max(60).optional(),
  openingTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')
    .optional(),
  closingTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')
    .optional(),
});

/**
 * The gym's own details.
 *
 * These are the fields the GST invoice already reads and nothing could
 * write: `OrgSetting.gstin` was selected in three places in the billing
 * code and set in none, so every tax invoice this product has ever
 * produced carried a blank GSTIN. The permissions to edit them
 * (`org.profile.*`) were seeded and granted to owners and managers from
 * the first migration, with nothing behind them.
 */
/**
 * An optional field that a form submits as "" when it is left blank.
 *
 * `schema.optional().or(z.literal(''))` looks equivalent and is not: it
 * builds a union, and a union reports its own generic failure rather than
 * the message on the branch that nearly matched. A bad GSTIN came back as
 * "Invalid input" instead of saying what a GSTIN looks like. Turning ""
 * into undefined before validation keeps one schema, and one message.
 */
const blankable = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

export const gymProfileInput = z.object({
  name: z.string().trim().min(2, 'Enter the gym name').max(120),
  /** The registered name, where it differs from the trading name. */
  legalName: blankable(z.string().trim().max(160)),

  /**
   * Checked properly, because a wrong one is printed on every tax invoice
   * and is the kind of mistake nobody notices until an auditor does.
   *
   * Two digits of state code, then PAN (five letters, four digits, a
   * letter), then an entity digit, then Z, then a checksum character.
   */
  gstin: blankable(
    z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[0-3][0-9][A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
        'That is not a valid GSTIN — it should look like 27ABCDE1234F1Z5',
      ),
  ),

  panNumber: blankable(
    z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'That is not a valid PAN — it should look like ABCDE1234F'),
  ),

  contactPhone: blankable(phone),
  contactEmail: blankable(email),

  /** Where the business is registered. Printed on the invoice. */
  addressLine1: blankable(z.string().trim().max(200)),
  addressLine2: blankable(z.string().trim().max(200)),
  city: blankable(z.string().trim().max(80)),
  state: blankable(z.string().trim().max(80)),
  postalCode: blankable(z.string().trim().regex(/^\d{6}$/, 'A PIN code is six digits')),

  /**
   * The gym's accent colour.
   *
   * Six hex digits and nothing else. This value ends up inside a <style>
   * block on every page of the gym's portal, so a loose pattern here is a
   * way to close one CSS rule and open another. Checked again in the
   * service for the same reason -- the one place it must not be trusted is
   * the one place it is written verbatim.
   */
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Pick one of the colours offered')
    .optional(),
});

/**
 * A logo, as base64.
 *
 * Sent in JSON rather than as multipart because every other route in this
 * app speaks JSON and the shared handler already validates, authorises and
 * size-limits that path. One upload is not worth a second body parser.
 *
 * The length cap here is on the ENCODED string; the real check is on the
 * decoded bytes in the service, along with the one that matters -- what the
 * file actually is, read from its first bytes.
 */
export const gymLogoInput = z.object({
  data: z
    .string()
    .min(1, 'Choose an image')
    .max(760_000, 'That image is too large. A logo does not need to be.')
    .regex(/^[A-Za-z0-9+/=]+$/, 'That file could not be read'),
});

export type GymLogoInput = z.infer<typeof gymLogoInput>;

export type GymProfileInput = z.infer<typeof gymProfileInput>;

/** Editing a branch. Every field optional: this patches what was sent. */
export const branchUpdateInput = branchInput.partial().extend({
  addressLine2: z.string().trim().max(200).optional(),
  state: z.string().trim().max(80).optional(),
  postalCode: z.string().trim().regex(/^\d{6}$/, 'A PIN code is six digits').optional(),
  email: blankable(z.string().trim().email('Enter a valid email')),
  isActive: z.boolean().optional(),
});
