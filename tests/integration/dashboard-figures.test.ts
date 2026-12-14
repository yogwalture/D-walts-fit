/**
 * The figures the dashboard added, and the two modules behind them.
 *
 * Each one is asserted against a gym built for this test rather than
 * against seeded demo data, so a figure that only works because the seed
 * happens to contain the right row fails here.
 *
 * The trial tests carry the most weight. A free trial must not raise a tax
 * invoice: invoice numbers come from a gapless per-financial-year sequence
 * because GST requires one, and minting a ₹0 invoice for something nobody
 * bought puts an entry in the gym's invoice book that corresponds to no
 * sale. That is a filing problem, not a cosmetic one.
 */

import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { authPrisma } from '@gym/db';
import {
  registerGym,
  createSession,
  resolveSession,
  createMember,
  createPlan,
  sellMembership,
  recordExpense,
  getDashboardSummary,
  startDemoMembership,
  recordMeasurement,
  listMeasurements,
  calculateBmi,
  AppError,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = 'correct horse battery staple 47';

let gym: Awaited<ReturnType<typeof registerGym>>;
let ctx: { organizationId: string; userId: string };
let owner: Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];
let planId: string;

/** Today as the GYM reckons it, which is Asia/Kolkata and not the server. */
let todayIso: string;

const createdOrgIds: string[] = [];

async function newMember(overrides: Record<string, unknown> = {}) {
  return createMember(ctx, owner, {
    firstName: `M${unique()}`,
    phone: `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`,
    allowDuplicate: true,
    ...overrides,
  } as any);
}

beforeAll(async () => {
  gym = await registerGym({
    gymName: `Figures Gym ${unique()}`,
    ownerName: 'Figures Owner',
    email: `fig.${unique()}@example.com`,
    phone: '9876531111',
    password: PASSWORD,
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

  const plan = await createPlan(ctx, owner, {
    name: 'Monthly',
    durationUnit: 'MONTH',
    durationValue: 1,
    price: '1000',
  } as any);
  planId = plan.id;

  // Ask the service what day it is rather than assuming the server's own
  // date. IST runs five and a half hours ahead of UTC, so between 18:30
  // and midnight UTC the gym is already on tomorrow — and a test that
  // builds a birthday from the server's date fails only in the evening.
  const probe = await getDashboardSummary(ctx, owner, { range: 'today' });
  todayIso = probe.range.from;
});

afterAll(async () => {
  for (const id of createdOrgIds) {
    await db.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await db.$disconnect();
});

describe('BMI', () => {
  it('is computed from weight and height, to one decimal place', () => {
    // 70 / 1.75^2 = 22.857...
    expect(calculateBmi(70, 175)).toBe(22.9);
  });

  it('is null rather than zero when either number is missing', () => {
    // Zero would sort to the bottom of a column and average into every
    // summary beneath it, as though somebody had been measured.
    expect(calculateBmi(null, 175)).toBeNull();
    expect(calculateBmi(70, null)).toBeNull();
  });
});

describe('measurements', () => {
  it('stores a reading and calculates BMI server-side', async () => {
    const member = await newMember();

    const row = await recordMeasurement(ctx, owner, {
      memberId: member.id,
      weightKg: 80,
      heightCm: 180,
      circumferences: { waist: 90 },
    });

    expect(row.weightKg).toBe(80);
    expect(row.bmi).toBe(24.7);
    expect(row.circumferences.waist).toBe(90);
  });

  it('carries height forward, so BMI survives a weigh-in that skips it', async () => {
    const member = await newMember();

    await recordMeasurement(ctx, owner, { memberId: member.id, weightKg: 80, heightCm: 180 });
    const later = await recordMeasurement(ctx, owner, { memberId: member.id, weightKg: 78 });

    expect(later.heightCm).toBe(180);
    expect(later.bmi).toBe(24.1);
  });

  it('refuses a weight that is obviously a slipped decimal point', async () => {
    const member = await newMember();
    await expect(
      recordMeasurement(ctx, owner, { memberId: member.id, weightKg: 700 }),
    ).rejects.toThrow(AppError);
  });

  it('refuses a height typed in metres', async () => {
    const member = await newMember();
    await expect(
      recordMeasurement(ctx, owner, { memberId: member.id, weightKg: 70, heightCm: 1.75 }),
    ).rejects.toThrow(AppError);
  });

  it('reports the change against the first reading, not the previous one', async () => {
    const member = await newMember();

    await recordMeasurement(ctx, owner, {
      memberId: member.id,
      assessedOn: '2026-01-01',
      weightKg: 90,
      heightCm: 175,
    });
    await recordMeasurement(ctx, owner, {
      memberId: member.id,
      assessedOn: '2026-06-01',
      weightKg: 85,
      heightCm: 175,
    });
    await recordMeasurement(ctx, owner, {
      memberId: member.id,
      assessedOn: '2026-11-01',
      weightKg: 84,
      heightCm: 175,
    });

    const history = await listMeasurements(ctx, owner, { memberId: member.id });

    expect(history.rows).toHaveLength(3);
    // Newest first, so the member's profile opens on where they are now.
    expect(history.rows[0]!.weightKg).toBe(84);
    expect(history.change.sinceDate).toBe('2026-01-01');
    expect(history.change.weightKg).toBe(-6);
  });
});

describe('free trials', () => {
  it('raises no invoice and adds nothing to what the member owes', async () => {
    const member = await newMember();

    const invoicesBefore = await db.invoice.count({
      where: { organizationId: gym.organizationId },
    });

    await startDemoMembership(ctx, owner, { memberId: member.id, planId, days: 7 });

    const invoicesAfter = await db.invoice.count({
      where: { organizationId: gym.organizationId },
    });
    expect(invoicesAfter).toBe(invoicesBefore);

    const after = await db.member.findUniqueOrThrow({
      where: { id: member.id },
      select: { outstandingAmount: true, status: true },
    });
    expect(Number(after.outstandingAmount)).toBe(0);
    // Active, because they really can walk in and train.
    expect(after.status).toBe('ACTIVE');
  });

  it('consumes no number from the gapless invoice sequence', async () => {
    const member = await newMember();

    const before = await db.invoiceSequence.findMany({
      where: { organizationId: gym.organizationId },
      select: { series: true, nextNumber: true },
      orderBy: { series: 'asc' },
    });

    await startDemoMembership(ctx, owner, { memberId: member.id, planId, days: 3 });

    const after = await db.invoiceSequence.findMany({
      where: { organizationId: gym.organizationId },
      select: { series: true, nextNumber: true },
      orderBy: { series: 'asc' },
    });

    expect(after).toEqual(before);
  });

  it('refuses a trial for somebody who already has a membership running', async () => {
    const member = await newMember();
    await sellMembership(ctx, owner, {
      memberId: member.id,
      planId,
      payment: { amount: '1000', method: 'CASH' },
    } as any);

    // Starting one would reassign activeSubscriptionId and cut their paid
    // access short at the end of the trial.
    await expect(
      startDemoMembership(ctx, owner, { memberId: member.id, planId, days: 7 }),
    ).rejects.toThrow(AppError);
  });

  it('refuses a trial longer than a month', async () => {
    const member = await newMember();
    await expect(
      startDemoMembership(ctx, owner, { memberId: member.id, planId, days: 90 }),
    ).rejects.toThrow(AppError);
  });
});

describe('the dashboard figures', () => {
  it('counts birthdays today by day and month, ignoring the year', async () => {
    const monthDay = todayIso.slice(5);
    const before = (await getDashboardSummary(ctx, owner, {})).members.birthdaysToday;

    await newMember({ dateOfBirth: `1990-${monthDay}` });
    // A different day must not be counted, which is what proves the match
    // is on month and day rather than on everyone with a birthday set.
    await newMember({ dateOfBirth: `1990-01-02` });

    const after = (await getDashboardSummary(ctx, owner, {})).members.birthdaysToday;
    expect(after).toBe(before + 1);
  });

  it('counts joining anniversaries but not members who joined today', async () => {
    const monthDay = todayIso.slice(5);
    const year = Number(todayIso.slice(0, 4));
    const before = await getDashboardSummary(ctx, owner, {});

    await newMember({ joiningDate: `${year - 2}-${monthDay}` });
    await newMember({ joiningDate: todayIso });

    const after = await getDashboardSummary(ctx, owner, {});

    // One anniversary, and the member who joined today is a joining rather
    // than an anniversary — otherwise every new member is congratulated on
    // their first day for a year they have not been there.
    expect(after.members.anniversariesToday).toBe(before.members.anniversariesToday + 1);
    expect(after.members.joinedToday).toBe(before.members.joinedToday + 1);
  });

  it('counts a running trial', async () => {
    const before = (await getDashboardSummary(ctx, owner, {})).memberships.demosActive;

    const member = await newMember();
    await startDemoMembership(ctx, owner, { memberId: member.id, planId, days: 7 });

    const during = (await getDashboardSummary(ctx, owner, {})).memberships.demosActive;
    expect(during).toBe(before + 1);
  });

  it('adds up every payment and expense ever, not just the selected range', async () => {
    const member = await newMember();
    await sellMembership(ctx, owner, {
      memberId: member.id,
      planId,
      payment: { amount: '1000', method: 'CASH' },
    } as any);
    await recordExpense(ctx, owner, {
      title: 'Electricity',
      amount: '400',
      expenseDate: todayIso,
    } as any);

    // 'yesterday' is chosen deliberately: the range holds none of the rows
    // above, so a lifetime figure that quietly honoured the range would
    // come back as zero here.
    const summary = await getDashboardSummary(ctx, owner, { range: 'yesterday' });

    expect(Number(summary.money.collectedEver)).toBeGreaterThanOrEqual(1000);
    expect(Number(summary.money.expensesEver)).toBeGreaterThanOrEqual(400);
    expect(Number(summary.money.balance)).toBe(
      Number(summary.money.collectedEver) - Number(summary.money.expensesEver),
    );
    expect(Number(summary.money.collectedInRange)).toBe(0);
  });

  it('counts how many people owe money, separately from how much', async () => {
    const member = await newMember();
    await sellMembership(ctx, owner, { memberId: member.id, planId } as any);

    const summary = await getDashboardSummary(ctx, owner, {});

    expect(summary.members.owing).toBeGreaterThanOrEqual(1);
    expect(Number(summary.money.outstanding)).toBeGreaterThanOrEqual(1000);
  });
});
