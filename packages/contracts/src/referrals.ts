import { z } from 'zod';
import { uuid, pageQuery } from './common';

/**
 * Member referrals.
 *
 * The reward is a whole number of days, so the field is an integer rather
 * than a free-text "one month": a gym that writes "1 month" cannot later
 * total up what the scheme cost it.
 */

export const referralStatus = z.enum(['PENDING', 'JOINED', 'REWARDED', 'LOST']);

export const recordReferralInput = z.object({
  referrerMemberId: uuid,
  friendName: z.string().trim().min(1, 'Who is being referred?').max(160),
  friendPhone: z
    .string()
    .trim()
    .min(7, 'A phone number is needed to follow this up')
    .max(20),
  notes: z.string().trim().max(2000).optional(),
  branchId: uuid.optional(),
});

/**
 * A member referring a friend from their own app.
 *
 * No referrerMemberId: it comes from the session. A field for it would be a
 * field through which one member could credit a referral to another.
 */
export const referFriendInput = z.object({
  friendName: z.string().trim().min(1, "What is your friend's name?").max(160),
  friendPhone: z
    .string()
    .trim()
    .min(7, 'A phone number is needed so the gym can call them')
    .max(20),
  notes: z.string().trim().max(500).optional(),
});

export const referralListQuery = pageQuery.extend({
  status: referralStatus.optional(),
  referrerMemberId: uuid.optional(),
});

export const grantReferralRewardInput = z.object({
  referralId: uuid,
  days: z.coerce
    .number()
    .int('Whole days only')
    .min(1, 'At least 1 day')
    .max(365, 'At most 365 days'),
  note: z.string().trim().max(300).optional(),
});

export const markReferralJoinedInput = z.object({
  referralId: uuid,
  referredMemberId: uuid,
});

export const markReferralLostInput = z.object({
  referralId: uuid,
  reason: z.string().trim().max(300).optional(),
});
