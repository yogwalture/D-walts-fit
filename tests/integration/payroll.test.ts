/**
 * Paying the staff.
 *
 * The payroll tables have been in the schema since Phase 1 with nothing
 * writing to them, so a gym on Professional has been paying ₹5,999 a month
 * for a line on a pricing page and doing the salaries in a notebook.
 *
 * Three things these tests are really about. That a salary is only ever
 * reduced by an absence somebody recorded, never by the absence of records —
 * the safe direction for the mistake to run. That an approved run cannot be
 * edited, because a figure that can change after approval is not a record of
 * a decision. And that a paid run reaches the expense ledger, because
 * salaries are the largest thing a gym spends money on and leaving them out
 * makes the dashboard's "net" flatter the gym every single month.
 */

import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { authPrisma } from '@gym/db';
import {
  registerGym,
  createSession,
  resolveSession,
  resolvePermissions,
  inviteStaff,
  acceptInvitation,
  updateStaffProfile,
  markStaffAttendance,
  listPayrollRuns,
  getPayrollRun,
  openPayrollRun,
  updatePayrollItem,
  approvePayrollRun,
  markPayrollPaid,
  cancelPayrollRun,
  payrollLabel,
  listExpenses,
  getDashboardSummary,
  AppError,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);

let gym: Awaited<ReturnType<typeof registerGym>>;
let ctx: { organizationId: string; userId: string };
let owner: Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];
let trainerOrgUserId: string;
let receptionOrgUserId: string;

const createdOrgIds: string[] = [];
const createdEmails: string[] = [];

/** Last month, which has certainly begun and is certainly over. */
const lastMonth = (() => {
  const now = new Date();
  const month = now.getUTCMonth(); // 0-based: this is last month, 1-based.
  return month === 0
    ? { periodMonth: 12, periodYear: now.getUTCFullYear() - 1 }
    : { periodMonth: month, periodYear: now.getUTCFullYear() };
})();

const dayIn = (day: number): string => {
  const { periodMonth, periodYear } = lastMonth;
  return `${periodYear}-${String(periodMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const daysInLastMonth = new Date(
  Date.UTC(lastMonth.periodYear, lastMonth.periodMonth, 0),
).getUTCDate();

async function addTeamMember(email: string, fullName: string, roleKey: string): Promise<string> {
  const role = await db.role.findFirstOrThrow({ where: { organizationId: null, key: roleKey } });
  const invitation = await inviteStaff({
    organizationId: gym.organizationId,
    email,
    fullName,
    roleId: role.id,
    branchIds: [],
    invitedByUserId: gym.userId,
  });
  await acceptInvitation({
    token: invitation.token,
    fullName,
    password: 'correct horse battery staple 47',
  });
  const orgUser = await db.orgUser.findFirstOrThrow({
    where: { organizationId: gym.organizationId, user: { email } },
    select: { id: true },
  });
  return orgUser.id;
}

async function permissionsFor(roleKey: string, features: string[]) {
  const role = await db.role.findFirstOrThrow({
    where: { organizationId: null, key: roleKey },
    include: { permissions: { select: { permissionKey: true, scope: true } } },
  });
  return resolvePermissions({
    roleKey,
    rolePermissions: role.permissions,
    overrides: [],
    branchIds: [],
    planFeatures: features,
    isPlatformAdmin: false,
  });
}

beforeAll(async () => {
  const email = `payroll.${unique()}@example.com`;
  createdEmails.push(email);

  gym = await registerGym({
    gymName: `Payroll Gym ${unique()}`,
    ownerName: 'Payroll Owner',
    email,
    phone: '9876570000',
    password: 'correct horse battery staple 47',
    planKey: 'PROFESSIONAL',
    acceptedTerms: true,
    ipAddress: nextTestAddress(),
  });
  createdOrgIds.push(gym.organizationId);
  ctx = { organizationId: gym.organizationId, userId: gym.userId };

  const session = await createSession(authPrisma, {
    userId: gym.userId,
    organizationId: gym.organizationId,
    type: 'WEB',
  });
  owner = (await resolveSession(authPrisma, session.token)).actor.permissions;

  const trainerEmail = `pay.trainer.${unique()}@example.com`;
  const receptionEmail = `pay.reception.${unique()}@example.com`;
  createdEmails.push(trainerEmail, receptionEmail);

  trainerOrgUserId = await addTeamMember(trainerEmail, 'Suresh Pawar', 'TRAINER');
  receptionOrgUserId = await addTeamMember(receptionEmail, 'Anita Rane', 'RECEPTIONIST');

  await updateStaffProfile(ctx, owner, trainerOrgUserId, {
    salaryAmount: '30000.00',
    designation: 'Senior trainer',
  });
  await updateStaffProfile(ctx, owner, receptionOrgUserId, {
    salaryAmount: '18000.00',
    designation: 'Reception',
  });
});

afterAll(async () => {
  await db.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
  await db.user.deleteMany({ where: { email: { in: createdEmails } } });
  await db.$disconnect();
});

describe('opening a month', () => {
  it('refuses a month that has not started', async () => {
    const next = new Date();
    next.setUTCMonth(next.getUTCMonth() + 2);
    await expect(
      openPayrollRun(ctx, owner, {
        periodMonth: next.getUTCMonth() + 1,
        periodYear: next.getUTCFullYear(),
      }),
    ).rejects.toThrow(AppError);
  });

  it('pays the full salary when nobody recorded any attendance', async () => {
    // The safe direction. A gym that does not mark staff attendance has not
    // thereby decided to pay nobody.
    const run = await openPayrollRun(ctx, owner, lastMonth);
    expect(run.created).toBe(true);
    expect(run.headcount).toBe(2);

    const { run: header, items } = await getPayrollRun(ctx, owner, run.id);
    expect(header.status).toBe('DRAFT');
    expect(header.label).toBe(payrollLabel(lastMonth.periodMonth, lastMonth.periodYear));
    expect(Number(header.grossTotal)).toBe(48000);
    expect(Number(header.netTotal)).toBe(48000);

    const trainer = items.find((row) => row.orgUserId === trainerOrgUserId);
    expect(Number(trainer!.baseSalary)).toBe(30000);
    expect(trainer!.designation).toBe('Senior trainer');
  });

  it('opens the same month twice without regenerating it', async () => {
    const again = await openPayrollRun(ctx, owner, lastMonth);
    expect(again.created).toBe(false);
    const runs = await listPayrollRuns(ctx, owner, { year: lastMonth.periodYear });
    expect(runs.filter((row) => row.periodMonth === lastMonth.periodMonth)).toHaveLength(1);
  });

  it('leaves out anybody with no salary recorded', async () => {
    // The owner has no staff profile salary, so is not on the payroll.
    const { items } = await getPayrollRun(
      ctx,
      owner,
      (await listPayrollRuns(ctx, owner))[0]!.id,
    );
    expect(items).toHaveLength(2);
  });
});

describe('editing a draft', () => {
  let runId: string;
  let itemId: string;

  beforeAll(async () => {
    runId = (await listPayrollRuns(ctx, owner))[0]!.id;
    const { items } = await getPayrollRun(ctx, owner, runId);
    itemId = items.find((row) => row.orgUserId === trainerOrgUserId)!.id;
  });

  it('adds a bonus and takes a deduction, and the net follows', async () => {
    const updated = await updatePayrollItem(ctx, owner, {
      itemId,
      bonus: '2500.00',
      deductions: '500.00',
      notes: 'Festival bonus',
    });

    expect(Number(updated.netPayable)).toBe(32000);
    expect(updated.notes).toBe('Festival bonus');
  });

  it('rolls the change up into the run totals, which are never typed in', async () => {
    const { run } = await getPayrollRun(ctx, owner, runId);
    expect(Number(run.grossTotal)).toBe(50500); // 48,000 + 2,500 bonus
    expect(Number(run.deductionTotal)).toBe(500);
    expect(Number(run.netTotal)).toBe(50000);
  });

  it('refuses deductions larger than the pay', async () => {
    await expect(
      updatePayrollItem(ctx, owner, { itemId, deductions: '99999.00' }),
    ).rejects.toThrow(/owes the gym money/i);
  });

  it('refuses a negative amount', async () => {
    await expect(
      updatePayrollItem(ctx, owner, { itemId, bonus: '-100.00' }),
    ).rejects.toThrow(AppError);
  });
});

describe('approving and paying', () => {
  let runId: string;

  beforeAll(async () => {
    runId = (await listPayrollRuns(ctx, owner))[0]!.id;
  });

  it('will not mark a draft paid before it is approved', async () => {
    await expect(
      markPayrollPaid(ctx, owner, { runId }),
    ).rejects.toThrow(/approve the run/i);
  });

  it('approves it', async () => {
    const approved = await approvePayrollRun(ctx, owner, runId);
    expect(approved.status).toBe('APPROVED');
    expect(Number(approved.netTotal)).toBe(50000);
  });

  it('freezes the figures once approved', async () => {
    const { items } = await getPayrollRun(ctx, owner, runId);
    await expect(
      updatePayrollItem(ctx, owner, { itemId: items[0]!.id, bonus: '1.00' }),
    ).rejects.toThrow(/already been approved/i);
  });

  it('will not approve twice', async () => {
    await expect(approvePayrollRun(ctx, owner, runId)).rejects.toThrow(/only a draft/i);
  });

  it('will not discard an approved run', async () => {
    await expect(cancelPayrollRun(ctx, owner, runId)).rejects.toThrow(/only a draft/i);
  });

  it('writes the payment into the expense ledger, so net means net', async () => {
    const before = await listExpenses(ctx, owner, { pageSize: 100 });
    const paid = await markPayrollPaid(ctx, owner, { runId });

    expect(paid.status).toBe('PAID');
    expect(paid.expenseId).toBeTruthy();

    const after = await listExpenses(ctx, owner, { pageSize: 100 });
    expect(after.rows.length).toBe(before.rows.length + 1);

    const row = after.rows.find((entry) => entry.id === paid.expenseId);
    expect(row).toBeTruthy();
    expect(Number(row!.totalAmount)).toBe(50000);
    expect(row!.title).toContain('Salaries');
    expect(row!.categoryName).toBe('Salaries');
  });

  it('will not be paid twice', async () => {
    await expect(markPayrollPaid(ctx, owner, { runId })).rejects.toThrow(/already been marked/i);
  });
});

describe('attendance is what reduces a salary', () => {
  let discardedRunId = '';
  const thisMonth = (() => {
    const now = new Date();
    return { periodMonth: now.getUTCMonth() + 1, periodYear: now.getUTCFullYear() };
  })();

  it('pro-rates by the days actually marked', async () => {
    // Half the month marked absent for the receptionist, and nothing marked
    // for the trainer, in the month we have not run yet.
    const daysThisMonth = new Date(
      Date.UTC(thisMonth.periodYear, thisMonth.periodMonth, 0),
    ).getUTCDate();
    const absent = 10;
    const present = 5;

    const iso = (day: number) =>
      `${thisMonth.periodYear}-${String(thisMonth.periodMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    for (let day = 1; day <= present; day += 1) {
      await markStaffAttendance(ctx, owner, {
        orgUserId: receptionOrgUserId,
        date: iso(day),
        status: 'PRESENT',
      });
    }
    for (let day = present + 1; day <= present + absent; day += 1) {
      await markStaffAttendance(ctx, owner, {
        orgUserId: receptionOrgUserId,
        date: iso(day),
        status: 'ABSENT',
      });
    }

    const run = await openPayrollRun(ctx, owner, thisMonth);
    const { items } = await getPayrollRun(ctx, owner, run.id);

    const reception = items.find((row) => row.orgUserId === receptionOrgUserId)!;
    const trainer = items.find((row) => row.orgUserId === trainerOrgUserId)!;

    // Five days worked out of a whole month, from fifteen days marked.
    expect(Number(reception.baseSalary)).toBe(
      Math.round((18000 * present) / daysThisMonth * 100) / 100,
    );
    expect(Number(reception.daysPresent)).toBe(present);

    // Nothing marked for the trainer, so the full salary stands.
    expect(Number(trainer.baseSalary)).toBe(30000);

    discardedRunId = run.id;
    await cancelPayrollRun(ctx, owner, run.id);
  });

  it('discards a draft cleanly, taking its lines with it', async () => {
    const runs = await listPayrollRuns(ctx, owner, { year: thisMonth.periodYear });
    expect(runs.some((row) => row.periodMonth === thisMonth.periodMonth)).toBe(false);

    // The lines go with the run. Read with the job client, which bypasses
    // row-level security, so this is the database's own answer rather than
    // a tenant filter returning nothing and looking like success.
    const leftBehind = await db.payrollItem.count({
      where: { payrollRunId: discardedRunId },
    });
    expect(leftBehind).toBe(0);
  });
});

describe('who may see a payroll', () => {
  it('is refused to a gym whose plan does not include payroll', async () => {
    const starterOwner = await permissionsFor('GYM_OWNER', ['members', 'memberships']);
    await expect(listPayrollRuns(ctx, starterOwner)).rejects.toThrow(/does not include payroll/i);
  });

  it('is refused to a receptionist, whose role does not carry it', async () => {
    const reception = await permissionsFor('RECEPTIONIST', [
      'members', 'memberships', 'payroll', 'reports',
    ]);
    await expect(listPayrollRuns(ctx, reception)).rejects.toThrow(AppError);
  });

  it('is allowed to the accountant, who does the salaries', async () => {
    const accountant = await permissionsFor('ACCOUNTANT', [
      'members', 'memberships', 'payroll', 'reports',
    ]);
    const runs = await listPayrollRuns(ctx, accountant);
    expect(runs.length).toBeGreaterThan(0);
  });
});

describe('a payroll run belongs to one gym', () => {
  it('is never another gym’s', async () => {
    const otherEmail = `payroll.other.${unique()}@example.com`;
    createdEmails.push(otherEmail);
    const other = await registerGym({
      gymName: `Other Payroll Gym ${unique()}`,
      ownerName: 'Other Owner',
      email: otherEmail,
      phone: '9876570001',
      password: 'correct horse battery staple 47',
      planKey: 'PROFESSIONAL',
      acceptedTerms: true,
      ipAddress: nextTestAddress(),
    });
    createdOrgIds.push(other.organizationId);

    const session = await createSession(authPrisma, {
      userId: other.userId,
      organizationId: other.organizationId,
      type: 'WEB',
    });
    const otherOwner = (await resolveSession(authPrisma, session.token)).actor.permissions;
    const otherCtx = { organizationId: other.organizationId, userId: other.userId };

    expect(await listPayrollRuns(otherCtx, otherOwner)).toHaveLength(0);

    const mine = (await listPayrollRuns(ctx, owner))[0]!;
    await expect(getPayrollRun(otherCtx, otherOwner, mine.id)).rejects.toThrow(/not found/i);
    await expect(approvePayrollRun(otherCtx, otherOwner, mine.id)).rejects.toThrow(/not found/i);
    await expect(cancelPayrollRun(otherCtx, otherOwner, mine.id)).rejects.toThrow(/not found/i);
  });
});

describe('the dashboard sees the salaries', () => {
  it('counts the paid run among the month’s expenses', async () => {
    const summary = await getDashboardSummary(ctx, owner, { range: 'thisFinancialYear' });
    expect(Number(summary.money.expensesInRange)).toBeGreaterThanOrEqual(50000);
    expect(daysInLastMonth).toBeGreaterThan(27);
  });
});
