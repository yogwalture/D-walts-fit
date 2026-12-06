import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { requireFeature, requirePermission, type ResolvedPermissions } from '../rbac/engine';
import { businessDay, startOfDay } from '../shared/dates';
import { toPaise, toRupees } from '../shared/money';

/**
 * Paying the staff.
 *
 * The tables have been in the schema since Phase 1 and nothing has ever
 * written to them, so a gym on Professional has been paying ₹5,999 a month
 * for a payroll line on a pricing page and doing the salaries in a notebook.
 *
 * The shape is deliberately a month at a time, in three states: a DRAFT the
 * manager can edit, an APPROVED run nobody can edit, and a PAID run that has
 * also been written into the expense ledger so the dashboard's "net" means
 * what it says. Nothing here moves money — no gym management system should
 * be able to — it records what was decided and what was handed over.
 *
 * Salary is sensitive. Every function demands `staff.payroll.read` or
 * `staff.payroll.manage`, which only the owner and the accountant hold, and
 * the gym's plan has to include payroll at all.
 */

export interface PayrollContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

/** A day worked, by attendance status. Half a day is half a day's pay. */
const DAY_WEIGHT: Record<string, number> = {
  PRESENT: 1,
  HALF_DAY: 0.5,
  ON_LEAVE: 1, // Approved leave is paid leave; unapproved absence is ABSENT.
  WEEKLY_OFF: 1,
  HOLIDAY: 1,
  ABSENT: 0,
};

export interface PayrollRunRow {
  id: string;
  periodMonth: number;
  periodYear: number;
  label: string;
  status: string;
  grossTotal: string;
  deductionTotal: string;
  netTotal: string;
  headcount: number;
  approvedAt: Date | null;
  paidAt: Date | null;
}

export interface PayrollItemRow {
  id: string;
  orgUserId: string;
  name: string;
  designation: string | null;
  baseSalary: string;
  commission: string;
  bonus: string;
  deductions: string;
  netPayable: string;
  daysPresent: string;
  notes: string | null;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const payrollLabel = (month: number, year: number): string =>
  `${MONTHS[month - 1] ?? String(month)} ${year}`;

/** The month a run covers, as the first and last day of it. */
function monthRange(month: number, year: number): { from: Date; to: Date; days: number } {
  const from = new Date(Date.UTC(year, month - 1, 1));
  const to = new Date(Date.UTC(year, month, 0));
  return { from, to, days: to.getUTCDate() };
}

function assertPeriod(month: number, year: number): void {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new AppError('VALIDATION_FAILED', 'That is not a month.', [
      { field: 'periodMonth', issue: 'Pick a month between 1 and 12' },
    ]);
  }
  if (!Number.isInteger(year) || year < 2020 || year > 2100) {
    throw new AppError('VALIDATION_FAILED', 'That is not a year this gym can run payroll for.', [
      { field: 'periodYear', issue: 'Pick a year' },
    ]);
  }

  // A run for a month that has not started yet is almost always a typo, and
  // the damage is a draft nobody notices until it is approved.
  const today = businessDay();
  const startsAt = new Date(Date.UTC(year, month - 1, 1));
  if (startsAt.getTime() > today.getTime()) {
    throw new AppError(
      'VALIDATION_FAILED',
      `${payrollLabel(month, year)} has not started yet.`,
      [{ field: 'periodMonth', issue: 'Pick a month that has begun' }],
    );
  }
}

export async function listPayrollRuns(
  ctx: PayrollContext,
  permissions: ResolvedPermissions,
  options: { year?: number } = {},
): Promise<PayrollRunRow[]> {
  requireFeature(permissions, 'payroll');
  requirePermission(permissions, 'staff.payroll.read');

  return withTenant(ctx, async (tx) => {
    const runs = await tx.payrollRun.findMany({
      where: options.year ? { periodYear: options.year } : {},
      orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }],
      // Bounded: a gym running payroll monthly since 2020 has 70-odd runs,
      // and a truncated list beats a request that times out.
      take: 120,
      select: {
        id: true,
        periodMonth: true,
        periodYear: true,
        status: true,
        grossTotal: true,
        deductionTotal: true,
        netTotal: true,
        approvedAt: true,
        paidAt: true,
        _count: { select: { items: true } },
      },
    });

     
    return runs.map((run: any) => ({
      id: run.id,
      periodMonth: run.periodMonth,
      periodYear: run.periodYear,
      label: payrollLabel(run.periodMonth, run.periodYear),
      status: run.status,
      grossTotal: Number(run.grossTotal).toFixed(2),
      deductionTotal: Number(run.deductionTotal).toFixed(2),
      netTotal: Number(run.netTotal).toFixed(2),
      headcount: run._count.items,
      approvedAt: run.approvedAt,
      paidAt: run.paidAt,
    }));
  });
}

export async function getPayrollRun(
  ctx: PayrollContext,
  permissions: ResolvedPermissions,
  runId: string,
): Promise<{ run: PayrollRunRow; items: PayrollItemRow[] }> {
  requireFeature(permissions, 'payroll');
  requirePermission(permissions, 'staff.payroll.read');

  return withTenant(ctx, async (tx) => {
    const run = await tx.payrollRun.findFirst({
      where: { id: runId },
      select: {
        id: true,
        periodMonth: true,
        periodYear: true,
        status: true,
        grossTotal: true,
        deductionTotal: true,
        netTotal: true,
        approvedAt: true,
        paidAt: true,
        items: {
          take: 500,
          orderBy: { netPayable: 'desc' },
          select: {
            id: true,
            orgUserId: true,
            baseSalary: true,
            commission: true,
            bonus: true,
            deductions: true,
            netPayable: true,
            daysPresent: true,
            notes: true,
            orgUser: {
              select: {
                user: { select: { fullName: true } },
                staffProfile: { select: { designation: true } },
              },
            },
          },
        },
      },
    });

    if (!run) throw new AppError('NOT_FOUND', 'That payroll run was not found.');

    return {
      run: {
        id: run.id,
        periodMonth: run.periodMonth,
        periodYear: run.periodYear,
        label: payrollLabel(run.periodMonth, run.periodYear),
        status: run.status,
        grossTotal: Number(run.grossTotal).toFixed(2),
        deductionTotal: Number(run.deductionTotal).toFixed(2),
        netTotal: Number(run.netTotal).toFixed(2),
        headcount: run.items.length,
        approvedAt: run.approvedAt,
        paidAt: run.paidAt,
      },
       
      items: run.items.map((item: any) => ({
        id: item.id,
        orgUserId: item.orgUserId,
        name: item.orgUser?.user?.fullName ?? 'Unknown',
        designation: item.orgUser?.staffProfile?.designation ?? null,
        baseSalary: Number(item.baseSalary).toFixed(2),
        commission: Number(item.commission).toFixed(2),
        bonus: Number(item.bonus).toFixed(2),
        deductions: Number(item.deductions).toFixed(2),
        netPayable: Number(item.netPayable).toFixed(2),
        daysPresent: Number(item.daysPresent).toFixed(1),
        notes: item.notes,
      })),
    };
  });
}

/**
 * Opens a month and fills it from the staff list.
 *
 * Salary is pro-rated by attendance, because that is what a gym actually
 * does with an hourly trainer who worked eleven days. A member of staff on
 * a monthly salary who was present every working day gets the whole figure;
 * one with no attendance recorded at all gets the whole figure too, because
 * a gym that does not mark staff attendance has not thereby decided to pay
 * nobody. Absence has to be recorded to reduce a salary, which is the safe
 * direction for the mistake to run.
 *
 * Nothing is computed twice: once a draft exists for a month, this returns
 * it rather than regenerating, so a manager's edits are never silently
 * overwritten by somebody opening the page again.
 */
export async function openPayrollRun(
  ctx: PayrollContext,
  permissions: ResolvedPermissions,
  input: { periodMonth: number; periodYear: number },
  meta: { ipAddress?: string } = {},
): Promise<{ id: string; created: boolean; headcount: number }> {
  requireFeature(permissions, 'payroll');
  requirePermission(permissions, 'staff.payroll.manage');
  assertPeriod(input.periodMonth, input.periodYear);

  const { from, to, days } = monthRange(input.periodMonth, input.periodYear);

  return withTenant(ctx, async (tx) => {
    const existing = await tx.payrollRun.findFirst({
      where: { periodMonth: input.periodMonth, periodYear: input.periodYear },
      select: { id: true, _count: { select: { items: true } } },
    });
    if (existing) {
      return { id: existing.id, created: false, headcount: existing._count.items };
    }

    const staff = await tx.orgUser.findMany({
      where: { deletedAt: null, status: 'ACTIVE' },
      take: 500,
      select: {
        id: true,
        staffProfile: { select: { salaryAmount: true, exitDate: true, joiningDate: true } },
      },
    });

    const payable = staff.filter((row: any) => {
      const profile = row.staffProfile;
      if (!profile?.salaryAmount) return false;
      // Somebody who had left before the month began, or who joined after it
      // ended, is not on this month's payroll.
      if (profile.exitDate && new Date(profile.exitDate).getTime() < from.getTime()) return false;
      if (profile.joiningDate && new Date(profile.joiningDate).getTime() > to.getTime()) {
        return false;
      }
      return true;
    });

    if (payable.length === 0) {
      throw new AppError(
        'VALIDATION_FAILED',
        'Nobody on the team has a salary recorded, so there is nothing to pay. ' +
          'Add a salary on a staff member first.',
      );
    }

    const attendance = await tx.staffAttendance.groupBy({
      by: ['orgUserId', 'status'],
      where: {
        orgUserId: { in: payable.map((row: any) => row.id) },
        attendanceDate: { gte: from, lte: to },
      },
      _count: true,
    });

    const workedByUser = new Map<string, number>();
    const markedByUser = new Map<string, number>();
    for (const row of attendance as Array<{
      orgUserId: string;
      status: string;
      _count: number;
    }>) {
      workedByUser.set(
        row.orgUserId,
        (workedByUser.get(row.orgUserId) ?? 0) + (DAY_WEIGHT[row.status] ?? 0) * row._count,
      );
      markedByUser.set(row.orgUserId, (markedByUser.get(row.orgUserId) ?? 0) + row._count);
    }

    let grossPaise = 0;
    const items = payable.map((row: any) => {
      const full = toPaise(row.staffProfile.salaryAmount.toString());
      const marked = markedByUser.get(row.id) ?? 0;
      const worked = marked === 0 ? days : (workedByUser.get(row.id) ?? 0);
      // Never more than the salary: a month with extra days marked is a data
      // problem, not a bonus.
      const ratio = marked === 0 ? 1 : Math.min(1, worked / days);
      const basePaise = Math.round(full * ratio);
      grossPaise += basePaise;

      return {
        organizationId: ctx.organizationId,
        orgUserId: row.id,
        baseSalary: toRupees(basePaise),
        commission: '0.00',
        bonus: '0.00',
        deductions: '0.00',
        netPayable: toRupees(basePaise),
        daysPresent: Math.round(Math.min(worked, days) * 10) / 10,
      };
    });

    const run = await tx.payrollRun.create({
      data: {
        organizationId: ctx.organizationId,
        periodMonth: input.periodMonth,
        periodYear: input.periodYear,
        status: 'DRAFT',
        grossTotal: toRupees(grossPaise),
        deductionTotal: '0.00',
        netTotal: toRupees(grossPaise),
      },
      select: { id: true },
    });

    // Created separately rather than nested, because the tenant extension
    // stamps organizationId on the row it is handed and not on rows nested
    // inside it -- and a payroll line with no gym on it is a row row-level
    // security would refuse to let anyone read again.
    await tx.payrollItem.createMany({
      data: items.map((item) => ({ ...item, payrollRunId: run.id })),
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'payroll.opened',
      entityType: 'PayrollRun',
      entityId: run.id,
      summary: `${payrollLabel(input.periodMonth, input.periodYear)} — ${items.length} on the payroll, ${toRupees(grossPaise)} gross`,
      ipAddress: meta.ipAddress,
    });

    return { id: run.id, created: true, headcount: items.length };
  });
}

/**
 * Edits one person's line on a draft.
 *
 * Only a draft: an approved run is the record of a decision, and a figure
 * that can change after approval is not a record of anything.
 */
export async function updatePayrollItem(
  ctx: PayrollContext,
  permissions: ResolvedPermissions,
  input: {
    itemId: string;
    baseSalary?: string;
    commission?: string;
    bonus?: string;
    deductions?: string;
    daysPresent?: number;
    notes?: string;
  },
  meta: { ipAddress?: string } = {},
): Promise<PayrollItemRow> {
  requireFeature(permissions, 'payroll');
  requirePermission(permissions, 'staff.payroll.manage');

  return withTenant(ctx, async (tx) => {
    const item = await tx.payrollItem.findFirst({
      where: { id: input.itemId },
      select: {
        id: true,
        payrollRunId: true,
        orgUserId: true,
        baseSalary: true,
        commission: true,
        bonus: true,
        deductions: true,
        daysPresent: true,
        notes: true,
        payrollRun: { select: { status: true, periodMonth: true, periodYear: true } },
        orgUser: {
          select: {
            user: { select: { fullName: true } },
            staffProfile: { select: { designation: true } },
          },
        },
      },
    });

    if (!item) throw new AppError('NOT_FOUND', 'That payroll line was not found.');
    if (item.payrollRun.status !== 'DRAFT') {
      throw new AppError(
        'CONFLICT',
        `${payrollLabel(item.payrollRun.periodMonth, item.payrollRun.periodYear)} has already been approved, so its figures cannot be changed.`,
      );
    }

    const amount = (next: string | undefined, current: unknown, field: string): number => {
      if (next === undefined) return toPaise(String(current));
      const paise = toPaise(next);
      if (paise < 0) {
        throw new AppError('VALIDATION_FAILED', 'That cannot be a negative amount.', [
          { field, issue: 'Enter a valid amount' },
        ]);
      }
      return paise;
    };

    const basePaise = amount(input.baseSalary, item.baseSalary, 'baseSalary');
    const commissionPaise = amount(input.commission, item.commission, 'commission');
    const bonusPaise = amount(input.bonus, item.bonus, 'bonus');
    const deductionsPaise = amount(input.deductions, item.deductions, 'deductions');
    const netPaise = basePaise + commissionPaise + bonusPaise - deductionsPaise;

    if (netPaise < 0) {
      throw new AppError(
        'VALIDATION_FAILED',
        'The deductions come to more than the pay, which would mean this person owes the gym money.',
        [{ field: 'deductions', issue: 'Reduce the deductions' }],
      );
    }

    const updated = await tx.payrollItem.update({
      where: { id: item.id },
      data: {
        baseSalary: toRupees(basePaise),
        commission: toRupees(commissionPaise),
        bonus: toRupees(bonusPaise),
        deductions: toRupees(deductionsPaise),
        netPayable: toRupees(netPaise),
        daysPresent:
          input.daysPresent === undefined
            ? undefined
            : Math.round(Math.max(0, Math.min(31, input.daysPresent)) * 10) / 10,
        notes: input.notes === undefined ? undefined : input.notes.trim().slice(0, 500) || null,
      },
      select: {
        id: true,
        orgUserId: true,
        baseSalary: true,
        commission: true,
        bonus: true,
        deductions: true,
        netPayable: true,
        daysPresent: true,
        notes: true,
      },
    });

    await recomputeRunTotals(tx, item.payrollRunId);

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'payroll.line.changed',
      entityType: 'PayrollItem',
      entityId: item.id,
      summary: `${item.orgUser?.user?.fullName ?? 'Staff'} — ${toRupees(netPaise)} payable`,
      ipAddress: meta.ipAddress,
    });

    return {
      id: updated.id,
      orgUserId: updated.orgUserId,
      name: item.orgUser?.user?.fullName ?? 'Unknown',
      designation: item.orgUser?.staffProfile?.designation ?? null,
      baseSalary: Number(updated.baseSalary).toFixed(2),
      commission: Number(updated.commission).toFixed(2),
      bonus: Number(updated.bonus).toFixed(2),
      deductions: Number(updated.deductions).toFixed(2),
      netPayable: Number(updated.netPayable).toFixed(2),
      daysPresent: Number(updated.daysPresent).toFixed(1),
      notes: updated.notes,
    };
  });
}

/** Totals are derived from the lines, never typed in, so they cannot drift. */
async function recomputeRunTotals(tx: any, runId: string): Promise<void> {
  const totals = await tx.payrollItem.aggregate({
    where: { payrollRunId: runId },
    _sum: {
      baseSalary: true,
      commission: true,
      bonus: true,
      deductions: true,
      netPayable: true,
    },
  });

  const gross =
    toPaise((totals._sum.baseSalary ?? 0).toString()) +
    toPaise((totals._sum.commission ?? 0).toString()) +
    toPaise((totals._sum.bonus ?? 0).toString());

  await tx.payrollRun.update({
    where: { id: runId },
    data: {
      grossTotal: toRupees(gross),
      deductionTotal: toRupees(toPaise((totals._sum.deductions ?? 0).toString())),
      netTotal: toRupees(toPaise((totals._sum.netPayable ?? 0).toString())),
    },
  });
}

export async function approvePayrollRun(
  ctx: PayrollContext,
  permissions: ResolvedPermissions,
  runId: string,
  meta: { ipAddress?: string } = {},
): Promise<{ id: string; status: string; netTotal: string }> {
  requireFeature(permissions, 'payroll');
  requirePermission(permissions, 'staff.payroll.manage');

  return withTenant(ctx, async (tx) => {
    const run = await tx.payrollRun.findFirst({
      where: { id: runId },
      select: { id: true, status: true, periodMonth: true, periodYear: true },
    });
    if (!run) throw new AppError('NOT_FOUND', 'That payroll run was not found.');
    if (run.status !== 'DRAFT') {
      throw new AppError('CONFLICT', 'Only a draft can be approved.');
    }

    await recomputeRunTotals(tx, run.id);

    const approved = await tx.payrollRun.update({
      where: { id: run.id },
      data: { status: 'APPROVED', approvedAt: new Date(), approvedByUserId: ctx.userId },
      select: { id: true, status: true, netTotal: true },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'payroll.approved',
      entityType: 'PayrollRun',
      entityId: run.id,
      summary: `${payrollLabel(run.periodMonth, run.periodYear)} — ${Number(approved.netTotal).toFixed(2)} payable`,
      ipAddress: meta.ipAddress,
    });

    return {
      id: approved.id,
      status: approved.status,
      netTotal: Number(approved.netTotal).toFixed(2),
    };
  });
}

/**
 * Marks an approved run as paid, and writes it into the expense ledger.
 *
 * Salaries are the largest thing most gyms spend money on. Leaving them out
 * of expenses makes the dashboard's "net" a number that flatters the gym
 * every month, which is the kind of wrong that costs somebody real money.
 * One expense row for the whole run, dated the day it was paid.
 */
export async function markPayrollPaid(
  ctx: PayrollContext,
  permissions: ResolvedPermissions,
  input: { runId: string; paidOn?: string; method?: string },
  meta: { ipAddress?: string } = {},
): Promise<{ id: string; status: string; expenseId: string | null }> {
  requireFeature(permissions, 'payroll');
  requirePermission(permissions, 'staff.payroll.manage');

  return withTenant(ctx, async (tx) => {
    const run = await tx.payrollRun.findFirst({
      where: { id: input.runId },
      select: {
        id: true,
        status: true,
        netTotal: true,
        periodMonth: true,
        periodYear: true,
      },
    });
    if (!run) throw new AppError('NOT_FOUND', 'That payroll run was not found.');
    if (run.status === 'PAID') {
      throw new AppError('CONFLICT', 'That run has already been marked paid.');
    }
    if (run.status !== 'APPROVED') {
      throw new AppError('CONFLICT', 'Approve the run before marking it paid.');
    }

    const netPaise = toPaise(run.netTotal.toString());
    const paidOn = input.paidOn ? startOfDay(input.paidOn) : businessDay();
    const label = payrollLabel(run.periodMonth, run.periodYear);

    // "Salaries" is one of the defaults every gym gets, but the defaults are
    // seeded lazily on first use of the expenses screen — a gym that runs
    // payroll before it records its first expense has no categories at all.
    // Created here if missing, because an uncategorised ₹50,000 is the one
    // line an accountant will ask about.
    let category = await tx.expenseCategory.findFirst({
      where: { name: 'Salaries', isActive: true },
      select: { id: true },
    });
    category ??= await tx.expenseCategory.create({
      data: { organizationId: ctx.organizationId, name: 'Salaries' },
      select: { id: true },
    });

    const branch = await tx.branch.findFirst({
      where: { isActive: true, deletedAt: null },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      select: { id: true },
    });

    let expenseId: string | null = null;
    if (netPaise > 0) {
      const expense = await tx.expense.create({
        data: {
          organizationId: ctx.organizationId,
          branchId: branch?.id ?? null,
          categoryId: category?.id ?? null,
          title: `Salaries — ${label}`,
          description: 'Recorded automatically when the payroll run was marked paid.',
          amount: toRupees(netPaise),
          taxAmount: '0.00',
          totalAmount: toRupees(netPaise),
          method: (input.method as never) ?? 'BANK_TRANSFER',
          expenseDate: paidOn,
          recordedByUserId: ctx.userId,
        },
        select: { id: true },
      });
      expenseId = expense.id;
    }

    const paid = await tx.payrollRun.update({
      where: { id: run.id },
      data: { status: 'PAID', paidAt: new Date() },
      select: { id: true, status: true },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'payroll.paid',
      entityType: 'PayrollRun',
      entityId: run.id,
      summary: `${label} — ${toRupees(netPaise)} paid, recorded as an expense`,
      ipAddress: meta.ipAddress,
    });

    return { id: paid.id, status: paid.status, expenseId };
  });
}

/** Throws away a draft. An approved or paid run is never deleted. */
export async function cancelPayrollRun(
  ctx: PayrollContext,
  permissions: ResolvedPermissions,
  runId: string,
  meta: { ipAddress?: string } = {},
): Promise<{ removed: true }> {
  requireFeature(permissions, 'payroll');
  requirePermission(permissions, 'staff.payroll.manage');

  return withTenant(ctx, async (tx) => {
    const run = await tx.payrollRun.findFirst({
      where: { id: runId },
      select: { id: true, status: true, periodMonth: true, periodYear: true },
    });
    if (!run) throw new AppError('NOT_FOUND', 'That payroll run was not found.');
    if (run.status !== 'DRAFT') {
      throw new AppError(
        'CONFLICT',
        'Only a draft can be discarded. An approved run stays on the record.',
      );
    }

    await tx.payrollRun.delete({ where: { id: run.id } });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'payroll.discarded',
      entityType: 'PayrollRun',
      entityId: run.id,
      summary: `${payrollLabel(run.periodMonth, run.periodYear)} draft discarded`,
      ipAddress: meta.ipAddress,
    });

    return { removed: true };
  });
}
