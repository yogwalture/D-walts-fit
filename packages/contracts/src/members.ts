import { z } from 'zod';
import { email, isoDate, money, pageQuery, phone, uuid } from './common';
import { paymentMethod } from './memberships';

/**
 * Members.
 *
 * Reception types these in while someone waits at the desk, so the required
 * set is deliberately tiny: a first name and a phone number. Everything else
 * can be filled in later from the member's own profile.
 */

export const gender = z.enum(['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED']);
export const bloodGroup = z.enum(['A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'O_POS', 'O_NEG', 'AB_POS', 'AB_NEG']);

/**
 * The fields are flat, matching the columns and the service exactly.
 *
 * Nesting them as `address: { … }` read better, and silently dropped every
 * address the desk typed: the service takes `addressLine1`, Zod stripped the
 * unknown key, and TypeScript could not see it because every one of these is
 * optional. Flat is harder to get wrong.
 */
/**
 * Money taken at the desk when the membership is sold with the registration.
 * Mirrors the sale's own payment shape -- the same fields reach the same
 * service, so they are described the same way.
 */
export const memberSalePayment = z.object({
  amount: money,
  /** The canonical list, not a copy: a copy is how an enum drifts from the
   *  schema and a real payment method stops being accepted at the desk. */
  method: paymentMethod,
  referenceNumber: z.string().trim().max(60).optional(),
  receivedAt: isoDate.optional(),
});

export const createMemberInput = z.object({
  firstName: z.string().trim().min(1, 'Enter a first name').max(80),
  lastName: z.string().trim().max(80).optional(),
  phone,
  altPhone: phone.optional(),
  email: email.optional(),
  dateOfBirth: isoDate.optional(),
  gender: gender.optional(),
  bloodGroup: bloodGroup.optional(),
  branchId: uuid.optional(),
  joiningDate: isoDate.optional(),
  assignedTrainerOrgUserId: uuid.optional(),

  addressLine1: z.string().trim().max(200).optional(),
  addressLine2: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a 6-digit PIN code')
    .optional(),

  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: phone.optional(),
  emergencyContactRelation: z.string().trim().max(60).optional(),

  fitnessGoals: z.array(z.string().trim().max(120)).max(20).optional(),
  occupation: z.string().trim().max(120).optional(),
  referredBy: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(2000).optional(),
  /**
   * Set only after reception has seen the duplicate warning and decided to
   * proceed anyway — families share phone numbers, so this is a real case
   * rather than an escape hatch.
   */
  allowDuplicate: z.boolean().default(false),

  /**
   * Sell a membership in the same breath as registering the member.
   *
   * Optional, because the desk sometimes takes details first and the money
   * later. When it is present the plan and any coupon are checked BEFORE
   * the member is written, so a mistyped code comes back as an error to
   * correct rather than leaving somebody registered with no membership and
   * a form to type out again.
   */
  membership: z
    .object({
      planId: uuid,
      startDate: isoDate.optional(),
      /** A configured coupon. Mutually exclusive with overridePrice. */
      discountCode: z.string().trim().max(40).optional(),
      /** A negotiated price, for the cases a coupon cannot express. */
      overridePrice: money.optional(),
      payment: memberSalePayment.optional(),
    })
    .refine((m) => !(m.discountCode && m.overridePrice), {
      message: 'Use a discount code or a negotiated price, not both.',
      path: ['discountCode'],
    })
    .optional(),
});

export const updateMemberInput = createMemberInput
  .omit({ allowDuplicate: true, membership: true })
  .partial()
  .extend({
    status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
  });

export const memberListQuery = pageQuery.omit({ sortBy: true }).extend({
  filter: z
    .enum(['all', 'active', 'expiring', 'expired', 'inactive', 'unpaid', 'lapsed', 'demo', 'birthday', 'anniversary'])
    .default('all'),
  branchId: uuid.optional(),
  /** An organisation-user id, so a trainer's own list is one query. */
  trainerOrgUserId: uuid.optional(),
  sortBy: z.enum(['name', 'joined', 'expiry', 'code']).optional(),
});

export const archiveMemberInput = z.object({
  reason: z.string().trim().min(3, 'Record why this member is being archived').max(500),
});

export const medicalDeclarationInput = z.object({
  hasDeclaredConditions: z.boolean(),
  conditions: z.array(z.string().trim().max(120)).max(30).default([]),
  medications: z.array(z.string().trim().max(120)).max(30).default([]),
  injuries: z.string().trim().max(1000).optional(),
  allergies: z.string().trim().max(500).optional(),
  physicianClearance: z.boolean().default(false),
  notes: z.string().trim().max(2000).optional(),
});

/** Bulk import: the file is parsed server-side, previewed, then committed. */
export const importPreviewQuery = z.object({
  sheet: z.string().max(100).optional(),
});

export const importCommitInput = z.object({
  uploadId: uuid,
  /** Rows the user unticked in the preview are skipped. */
  skipRows: z.array(z.number().int().min(0)).max(10_000).default([]),
  allowDuplicates: z.boolean().default(false),
});

export type CreateMemberInput = z.infer<typeof createMemberInput>;
export type UpdateMemberInput = z.infer<typeof updateMemberInput>;
export type MemberListQuery = z.infer<typeof memberListQuery>;
export type MedicalDeclarationInput = z.infer<typeof medicalDeclarationInput>;

// ------------------------------------------------------------- trainers ---

/** Null takes the member off their trainer; a uuid puts them on one. */
export const assignTrainerInput = z.object({
  memberId: uuid,
  orgUserId: uuid.nullable(),
  notes: z.string().trim().max(500).optional(),
});

/**
 * A staff profile.
 *
 * Salary and bank fields are in the same schema as the rest deliberately:
 * splitting them would invite a route that forgets to check the second
 * permission. The service demands `staff.salary.update` the moment one of
 * them is present, so the check cannot be skipped by the shape of the body.
 */
export const staffProfileInput = z.object({
  employeeCode: z.string().trim().max(40).nullable().optional(),
  designation: z.string().trim().max(120).nullable().optional(),
  department: z.string().trim().max(120).nullable().optional(),
  joiningDate: isoDate.nullable().optional(),
  specialisations: z.array(z.string().trim().max(80)).max(20).optional(),
  certifications: z.array(z.string().trim().max(120)).max(20).optional(),
  bio: z.string().trim().max(2000).nullable().optional(),

  salaryAmount: money.nullable().optional(),
  salaryCycle: z.enum(['MONTHLY', 'WEEKLY', 'DAILY', 'HOURLY']).nullable().optional(),
  /** Masked before it ever reaches this server; a full account number is never stored. */
  bankAccountMasked: z.string().trim().max(40).nullable().optional(),
  bankIfsc: z
    .string()
    .trim()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code')
    .nullable()
    .optional(),
  panMasked: z.string().trim().max(20).nullable().optional(),
});

/**
 * Replacing the whole member list.
 *
 * The confirmation is the gym's own name, typed. A boolean would be set by
 * the same click that submits the form, which is the reflex this screen
 * exists to interrupt. The service checks it against the real name; this
 * only insists something was typed.
 */
export const replaceMemberListInput = z.object({
  confirmName: z
    .string()
    .trim()
    .min(1, "Type the gym's name to confirm")
    .max(200),
});
