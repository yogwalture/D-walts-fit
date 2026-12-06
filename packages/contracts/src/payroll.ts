import { z } from 'zod';
import { isoDate, money, uuid } from './common';
import { counterPaymentMethod } from './finance';

/**
 * Payroll.
 *
 * A run is a month, identified by the month and the year rather than by a
 * date range, because that is the unit a gym actually pays in and because
 * one run per month is a uniqueness constraint the database can hold.
 */

export const openPayrollInput = z.object({
  periodMonth: z.coerce.number().int().min(1).max(12),
  periodYear: z.coerce.number().int().min(2020).max(2100),
});

export const payrollListQuery = z.object({
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});

/**
 * Editing one person's line.
 *
 * Every amount is optional: the form sends what changed, and a field left
 * out keeps the figure the run was opened with.
 */
export const payrollItemInput = z.object({
  itemId: uuid,
  baseSalary: money.optional(),
  commission: money.optional(),
  bonus: money.optional(),
  deductions: money.optional(),
  daysPresent: z.coerce.number().min(0).max(31).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const payPayrollInput = z.object({
  runId: uuid,
  paidOn: isoDate.optional(),
  method: counterPaymentMethod.optional(),
});

export type OpenPayrollInput = z.infer<typeof openPayrollInput>;
export type PayrollItemInput = z.infer<typeof payrollItemInput>;
