import { AppError } from '../errors';
import { today } from '../shared/dates';
import { discountAmount, type DiscountKind } from '../shared/money';

/**
 * The discount rules, in one place.
 *
 * They used to live twice: the sale enforced validity dates, usage caps and
 * which plans a coupon applies to, while the quote checked none of it and
 * silently treated an unusable code as no code at all. So the desk could be
 * shown one price and the till could charge another -- or refuse the sale
 * outright after the member had been told a number.
 *
 * One implementation now answers both, which is the only way the two can be
 * guaranteed to agree.
 */
/** What a plan looks like to the pricing code. */
export interface PricedPlan {
  id: string;
  discountAllowed: boolean;
}

/**
 * The columns the discount rules need. Declared once so the quote and the
 * sale cannot drift into reading different fields and reaching different
 * answers.
 */
export const DISCOUNT_SELECT = {
  id: true,
  discountType: true,
  value: true,
  maxDiscountAmount: true,
  validFrom: true,
  validUntil: true,
  maxUses: true,
  usedCount: true,
  applicablePlanIds: true,
} as const;

export interface DiscountRow {
  id: string;
  discountType: DiscountKind;
  value: { toString(): string };
  maxDiscountAmount: { toString(): string } | null;
  validFrom: Date | null;
  validUntil: Date | null;
  maxUses: number | null;
  usedCount: number;
  applicablePlanIds: string[];
}

/**
 * Decides what a discount takes off, and refuses it if it may not be used.
 *
 * Takes the row rather than fetching it, so the caller owns the query and
 * this owns the rules. Read-only on purpose: the sale increments the
 * coupon's use count, this does not, which is what lets the same rules
 * answer "what would this cost?" without spending a single-use code that
 * the desk was only comparing.
 */
export function resolveDiscount(
  plan: PricedPlan,
  listPaise: number,
  code: string | undefined,
  discount: DiscountRow | null,
): { discountPaise: number; discountId: string | null } {
  if (!code) return { discountPaise: 0, discountId: null };

  if (!plan.discountAllowed) {
    throw new AppError('VALIDATION_FAILED', 'This plan does not accept discounts.');
  }
  if (!discount) throw new AppError('NOT_FOUND', 'That discount code is not valid.');

  const now = today();
  if (discount.validFrom && now < discount.validFrom) {
    throw new AppError('CONFLICT', 'That discount is not active yet.');
  }
  if (discount.validUntil && now > discount.validUntil) {
    throw new AppError('CONFLICT', 'That discount has expired.');
  }
  if (discount.maxUses !== null && discount.usedCount >= discount.maxUses) {
    throw new AppError('CONFLICT', 'That discount has been fully used.');
  }
  if (discount.applicablePlanIds.length > 0 && !discount.applicablePlanIds.includes(plan.id)) {
    throw new AppError('CONFLICT', 'That discount does not apply to this plan.');
  }

  return {
    discountPaise: discountAmount(
      listPaise,
      discount.discountType,
      discount.value.toString(),
      discount.maxDiscountAmount?.toString(),
    ),
    discountId: discount.id,
  };
}

