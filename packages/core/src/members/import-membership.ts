import { AppError } from '../errors';
import { allocateInvoiceNumber, allocateReceiptNumber } from '../shared/sequences';
import {
  addDays,
  inclusiveDays,
  isOnOrAfter,
  startOfDay,
  today,
  type DurationUnit,
} from '../shared/dates';
import { splitTax, toPaise, toRupees } from '../shared/money';

/**
 * Bringing a gym's *running memberships* across, not just its names.
 *
 * The member importer on its own answers "who is in this gym". Every gym
 * that has ever been asked to switch software then asks the obvious next
 * question: "and what have they paid for?" A list of four hundred names with
 * no memberships is a list, not a business — the owner still cannot see who
 * is live, what is owed, or what the month collected, so they go back to the
 * register they were trying to leave.
 *
 * So when the file carries a plan, dates and amounts — and the files gyms
 * actually keep always do, because that is the whole point of the register —
 * the import creates the membership, the invoice and the payment alongside
 * the member.
 *
 * Three rules this follows, each learned from a real file:
 *
 *   1. **The end date is taken from the file, never recomputed.** The
 *      previous software's "1 month" was twenty-nine or thirty days; ours is
 *      a calendar month. Recomputing moves every expiry by a day or two, and
 *      a member turned away at the door because the new software shortened
 *      their membership is not a bug they will forgive.
 *   2. **Status comes from the date, not from the file's status column.** A
 *      register that says "Live" next to an end date three weeks past is the
 *      normal state of a hand-kept list. Importing that as live would make
 *      the dashboard lie on day one, which is the one thing it must not do.
 *   3. **The money is recorded exactly as the file states it.** Total, paid
 *      and the difference as outstanding — no tax invented on top of a
 *      historical amount, no payment method guessed at. The gym's own
 *      numbers have to reconcile with ours or nobody trusts either.
 */

/** Plan duration, worked out from whatever the file called the plan. */
export interface PlanShape {
  durationUnit: DurationUnit;
  durationValue: number;
}

/**
 * "3 months", "1 Year", "6 mahine", "45 days", "Quarterly".
 *
 * Indian gym registers write a plan as its length, because that is what it
 * is. Where the label says nothing about length, the membership's own dates
 * still do — see `planShapeFromDates`.
 */
export function parsePlanLabel(label: string): PlanShape | null {
  const text = label.trim().toLowerCase();
  if (!text) return null;

  const named: Record<string, PlanShape> = {
    monthly: { durationUnit: 'MONTH', durationValue: 1 },
    month: { durationUnit: 'MONTH', durationValue: 1 },
    quarterly: { durationUnit: 'MONTH', durationValue: 3 },
    quarter: { durationUnit: 'MONTH', durationValue: 3 },
    'half yearly': { durationUnit: 'MONTH', durationValue: 6 },
    'half-yearly': { durationUnit: 'MONTH', durationValue: 6 },
    halfyearly: { durationUnit: 'MONTH', durationValue: 6 },
    yearly: { durationUnit: 'YEAR', durationValue: 1 },
    annual: { durationUnit: 'YEAR', durationValue: 1 },
    year: { durationUnit: 'YEAR', durationValue: 1 },
    weekly: { durationUnit: 'WEEK', durationValue: 1 },
    week: { durationUnit: 'WEEK', durationValue: 1 },
  };
  if (named[text]) return named[text];

  const counted = /^(\d{1,3})\s*[-  ]?\s*(day|days|din|week|weeks|month|months|mahine|mahina|year|years|yr|yrs|saal)\b/.exec(
    text,
  );
  if (counted) {
    const value = Number(counted[1]);
    const unit = counted[2]!;
    if (value < 1 || value > 120) return null;
    if (/^day|^din/.test(unit)) return { durationUnit: 'DAY', durationValue: value };
    if (/^week/.test(unit)) return { durationUnit: 'WEEK', durationValue: value };
    if (/^month|^mahin/.test(unit)) return { durationUnit: 'MONTH', durationValue: value };
    return { durationUnit: 'YEAR', durationValue: value };
  }

  // "1 month" written the other way round, as some exports do.
  const reversed = /^(day|week|month|year)s?\s*[-:]?\s*(\d{1,3})$/.exec(text);
  if (reversed) {
    const value = Number(reversed[2]);
    if (value < 1 || value > 120) return null;
    const unit = reversed[1]!;
    return {
      durationUnit: unit === 'day' ? 'DAY' : unit === 'week' ? 'WEEK' : unit === 'month' ? 'MONTH' : 'YEAR',
      durationValue: value,
    };
  }

  return null;
}

/**
 * The fallback when the label is a name rather than a length ("Gold", "Pro").
 *
 * The dates on the row say how long the plan runs, so a plan can still be
 * created for it. Rounded to the nearest sensible month where it is close,
 * because a register's month is rarely exactly thirty days.
 */
export function planShapeFromDates(start: Date, end: Date): PlanShape {
  const days = inclusiveDays(start, end);
  if (days >= 350) return { durationUnit: 'YEAR', durationValue: Math.max(1, Math.round(days / 365)) };
  if (days >= 26) return { durationUnit: 'MONTH', durationValue: Math.max(1, Math.round(days / 30)) };
  if (days >= 6) return { durationUnit: 'WEEK', durationValue: Math.max(1, Math.round(days / 7)) };
  return { durationUnit: 'DAY', durationValue: Math.max(1, days) };
}

/** An amount as a register writes it: "1,500", "₹1500", "1500.00", "1500/-". */
export function parseAmount(value: string): number | null {
  if (!value) return null;
  const text = value
    .trim()
    .replace(/[₹rs.]/gi, (match) => (match === '.' ? '.' : ''))
    .replace(/\/-\s*$/, '')
    .replace(/,/g, '')
    .trim();
  if (!text) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return null;
  const paise = toPaise(text);
  if (paise < 0 || paise > 100_000_000_00) return null;
  return paise;
}

export interface ImportedMembershipInput {
  organizationId: string;
  userId: string;
  memberId: string;
  branchId: string | null;
  planId: string;
  planName: string;
  startDate: Date;
  endDate: Date;
  totalPaise: number;
  paidPaise: number;
  /** Grace days the plan allows, for the check-in cut-off. */
  graceDays: number;
  asOf?: Date;
}

export interface ImportedMembershipResult {
  subscriptionId: string;
  invoiceId: string;
  status: 'ACTIVE' | 'EXPIRED';
  duePaise: number;
}

/**
 * One member's membership, as the file records it.
 *
 * Deliberately not `sellMembership`: that function is a sale happening now —
 * it computes the end date from the plan, dates the invoice today, stacks a
 * renewal on a live membership and refuses a payment larger than the amount
 * due. Every one of those is right at the desk and wrong for a register
 * being carried across, where the dates are historical fact.
 */
export async function createImportedMembership(

  tx: any,
  input: ImportedMembershipInput,
): Promise<ImportedMembershipResult> {
  const asOf = input.asOf ?? today();
  const graceUntil = addDays(input.endDate, input.graceDays);

  // The date decides, not the file's own word for it.
  const status: 'ACTIVE' | 'EXPIRED' = isOnOrAfter(graceUntil, asOf) ? 'ACTIVE' : 'EXPIRED';

  // No tax is added on top of a historical amount: the total in the
  // register is the total the member paid. Where the gym is GST
  // registered, the figure is treated as already inclusive, which is how
  // a counter price in India is quoted.
  const tax = splitTax(input.totalPaise, null, { inclusive: true });
  const duePaise = Math.max(0, input.totalPaise - input.paidPaise);

  const subscription = await tx.subscription.create({
    data: {
      organizationId: input.organizationId,
      memberId: input.memberId,
      planId: input.planId,
      branchId: input.branchId,
      status,
      startDate: input.startDate,
      endDate: input.endDate,
      graceUntil,
      listPrice: toRupees(input.totalPaise),
      discountAmount: toRupees(0),
      taxableAmount: toRupees(tax.taxable),
      taxAmount: toRupees(tax.tax),
      totalAmount: toRupees(input.totalPaise),
      paidAmount: toRupees(input.paidPaise),
      createdByUserId: input.userId,
      events: {
        create: {
          organizationId: input.organizationId,
          eventType: 'CREATED',
          effectiveDate: input.startDate,
          daysDelta: inclusiveDays(input.startDate, input.endDate),
          amountDelta: toRupees(input.totalPaise),
          toPlanId: input.planId,
          toBranchId: input.branchId,
          reason: 'Imported from spreadsheet',
          actorUserId: input.userId,
        },
      },
    },
    select: { id: true },
  });

  // Invoiced and receipted on the membership's own dates, so the gym's
  // books for last September still say September.
  const allocated = await allocateInvoiceNumber(tx, {
    organizationId: input.organizationId,
    at: input.startDate,
  });

  const invoice = await tx.invoice.create({
    data: {
      organizationId: input.organizationId,
      branchId: input.branchId,
      memberId: input.memberId,
      series: allocated.series,
      financialYear: allocated.financialYear,
      invoiceNumber: allocated.number,
      invoiceCode: allocated.code,
      status: duePaise === 0 ? 'PAID' : input.paidPaise > 0 ? 'PARTIALLY_PAID' : 'ISSUED',
      issueDate: input.startDate,
      dueDate: input.startDate,
      subtotal: toRupees(tax.taxable),
      discountAmount: toRupees(0),
      taxAmount: toRupees(tax.tax),
      total: toRupees(input.totalPaise),
      amountPaid: toRupees(input.paidPaise),
      amountDue: toRupees(duePaise),
      notes: 'Imported from the gym’s own records',
      createdByUserId: input.userId,
      lines: {
        create: {
          organizationId: input.organizationId,
          description: `${input.planName} — ${input.startDate
            .toISOString()
            .slice(0, 10)} to ${input.endDate.toISOString().slice(0, 10)}`,
          itemType: 'MEMBERSHIP',
          planId: input.planId,
          subscriptionId: subscription.id,
          quantity: 1,
          unitPrice: toRupees(tax.taxable),
          discountAmount: toRupees(0),
          taxPercentage: tax.ratePercent,
          taxAmount: toRupees(tax.tax),
          lineTotal: toRupees(input.totalPaise),
        },
      },
    },
    select: { id: true },
  });

  if (input.paidPaise > 0) {
    const receipt = await allocateReceiptNumber(tx, input.organizationId, input.startDate);
    await tx.payment.create({
      data: {
        organizationId: input.organizationId,
        branchId: input.branchId,
        memberId: input.memberId,
        invoiceId: invoice.id,
        subscriptionId: subscription.id,
        receiptCode: receipt.code,
        amount: toRupees(input.paidPaise),
        // Not guessed at. The register says an amount was received, not
        // how, and a made-up "CASH" would put invented numbers in the
        // payment-method report the gym uses to reconcile its bank.
        method: 'OTHER',
        status: 'CAPTURED',
        referenceNumber: 'IMPORTED',
        receivedAt: input.startDate,
        recordedByUserId: input.userId,
      },
    });
  }

  return { subscriptionId: subscription.id, invoiceId: invoice.id, status, duePaise };
}

/**
 * Finds the plan a label means, creating it when the gym does not have it.
 *
 * A gym arriving with a register has plans; it has not yet typed them into
 * this product. Refusing the import until it does would stop the one task
 * the gym came here to do — so the plans in the file are created, at the
 * price the file itself charges most often for them, and the preview says
 * exactly which ones will appear so nothing is a surprise.
 */
export async function resolveImportPlan(

  tx: any,
  args: {
    organizationId: string;
    userId: string;
    label: string;
    shape: PlanShape;
    pricePaise: number;
  },
): Promise<{ planId: string; planName: string; graceDays: number; created: boolean }> {
  const name = args.label.trim().slice(0, 120);
  if (!name) throw new AppError('VALIDATION_FAILED', 'A membership needs a plan name.');

  const existing = await tx.membershipPlan.findFirst({
    where: { name: { equals: name, mode: 'insensitive' }, deletedAt: null },
    select: { id: true, name: true, graceDays: true },
  });
  if (existing) {
    return {
      planId: existing.id,
      planName: existing.name,
      graceDays: existing.graceDays,
      created: false,
    };
  }

  const created = await tx.membershipPlan.create({
    data: {
      organizationId: args.organizationId,
      name,
      description: 'Created by the member import, from the gym’s own list',
      durationUnit: args.shape.durationUnit,
      durationValue: args.shape.durationValue,
      price: toRupees(args.pricePaise),
      priceIncludesTax: true,
      graceDays: 0,
      isActive: true,
    },
    select: { id: true, name: true, graceDays: true },
  });

  return { planId: created.id, planName: created.name, graceDays: created.graceDays, created: true };
}

/** The membership columns a row can carry, parsed and checked together. */
export interface ParsedMembership {
  planName: string;
  startDate: string;
  endDate: string;
  totalPaise: number;
  paidPaise: number;
}

/**
 * Reads the membership half of a row, and says what is unusable.
 *
 * Returns `null` when the row carries no membership at all, which is not an
 * error: a file may list prospects alongside members, and a member with no
 * membership is simply a member.
 */
export function parseMembershipCells(
  raw: {
    planName?: string;
    membershipStart?: string;
    membershipEnd?: string;
    amountTotal?: string;
    amountPaid?: string;
    amountDue?: string;
  },
  normaliseDate: (value: string) => string | null,
): {
  membership: ParsedMembership | null;
  issues: Array<{ field: string; issue: string; severity: 'warning' }>;
} {
  const issues: Array<{ field: string; issue: string; severity: 'warning' }> = [];
  const warn = (field: string, issue: string) => issues.push({ field, issue, severity: 'warning' });

  const anything =
    raw.planName || raw.membershipStart || raw.membershipEnd || raw.amountTotal || raw.amountPaid;
  if (!anything) return { membership: null, issues };

  const start = raw.membershipStart ? normaliseDate(raw.membershipStart) : null;
  const end = raw.membershipEnd ? normaliseDate(raw.membershipEnd) : null;

  if (raw.membershipStart && !start) {
    warn('membershipStart', 'Not a date this could read');
  }
  if (raw.membershipEnd && !end) {
    warn('membershipEnd', 'Not a date this could read');
  }

  const total = raw.amountTotal ? parseAmount(raw.amountTotal) : null;
  const paid = raw.amountPaid ? parseAmount(raw.amountPaid) : null;
  const due = raw.amountDue ? parseAmount(raw.amountDue) : null;

  if (raw.amountTotal && total === null) {
    warn('amountTotal', 'Not an amount this could read');
  }
  if (raw.amountPaid && paid === null) {
    warn('amountPaid', 'Not an amount this could read');
  }

  if (!start || !end) {
    // Dates are the membership. Without both, there is nothing to create —
    // said plainly, because this is the most common thing to get wrong.
    if (!issues.length) {
      warn(
        !start ? 'membershipStart' : 'membershipEnd',
        'A membership needs both a start and an end date',
      );
    }
    return { membership: null, issues };
  }

  if (new Date(end) < new Date(start)) {
    warn('membershipEnd', 'Ends before it starts');
    return { membership: null, issues };
  }

  // Total, paid and due have to agree. Where only two are given, the third
  // follows; where all three are given and disagree, the file is wrong
  // about its own money and the gym should see that rather than have this
  // pick a winner.
  let totalPaise = total;
  if (totalPaise === null && paid !== null && due !== null) totalPaise = paid + due;
  if (totalPaise === null) totalPaise = 0;

  let paidPaise = paid;
  if (paidPaise === null && due !== null) paidPaise = Math.max(0, totalPaise - due);
  if (paidPaise === null) paidPaise = 0;

  if (total !== null && paid !== null && due !== null && total - paid !== due) {
    warn(
      'amountDue',
      `Total minus paid is ${toRupees(total - paid)}, but the due column says ${toRupees(due)}`,
    );
  }

  if (paidPaise > totalPaise) {
    warn('amountPaid', 'Paid is more than the total');
    paidPaise = totalPaise;
  }

  const planName = (raw.planName ?? '').trim();

  return {
    membership: {
      planName: planName || 'Membership',
      startDate: start,
      endDate: end,
      totalPaise,
      paidPaise,
    },
    issues,
  };
}

/** The membership a row would create, for the preview to show. */
export function describeMembership(membership: ParsedMembership, asOf: Date = today()): string {
  const live = isOnOrAfter(startOfDay(membership.endDate), asOf);
  const due = membership.totalPaise - membership.paidPaise;
  return [
    membership.planName,
    `${membership.startDate} to ${membership.endDate}`,
    live ? 'live' : 'expired',
    due > 0 ? `₹${toRupees(due)} owed` : 'paid in full',
  ].join(' · ');
}
