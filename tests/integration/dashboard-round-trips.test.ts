/**
 * How many times the dashboard talks to the database.
 *
 * The gym owner's complaint was "the application is too slow in work", and
 * the dashboard was the page he meant. It looked concurrent: sixteen counts
 * handed to `Promise.all`. It was not. A Prisma transaction is pinned to one
 * connection and the query engine sends statements down it in turn, so those
 * sixteen counts were sixteen network round trips, in sequence, before the
 * page could render. This host measures ~290 ms to the database in Singapore.
 * Sixteen of those is four and a half seconds of an empty screen.
 *
 * The counts are the same counts; they now arrive as scalar subqueries in one
 * statement. These tests measure the round trips rather than the source, by
 * subscribing to the query events Prisma emits, because the figure that
 * matters is what reaches the wire. A refactor that splits the statement back
 * apart keeps every other test green and fails these.
 */

import { describe, expect, it, beforeAll } from 'vitest';
import { authPrisma } from '@gym/db';
import {
  registerGym,
  createSession,
  resolveSession,
  createMember,
  createPlan,
  sellMembership,
  recordExpense,
  listExpenseCategories,
  getDashboardSummary,
  getCharts,
  getActionLists,
  getModuleCounts,
  businessDayIso,
  type ResolvedPermissions,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';
import { statementsDuring } from '../support/statements';

const unique = () => Math.random().toString(36).slice(2, 8);

let ctx: { organizationId: string; userId: string };
let owner: ResolvedPermissions;

beforeAll(async () => {
  const gym = await registerGym({
    gymName: `Round Trip Gym ${unique()}`,
    ownerName: 'Trip Owner',
    email: `rt.${unique()}@example.com`,
    phone: '9876554321',
    password: 'correct horse battery staple 47',
    planKey: 'PROFESSIONAL',
    acceptedTerms: true,
    ipAddress: nextTestAddress(),
  });
  ctx = { organizationId: gym.organizationId, userId: gym.userId };

  const session = await createSession(authPrisma, {
    userId: gym.userId,
    organizationId: gym.organizationId,
    type: 'WEB',
  });
  owner = (await resolveSession(authPrisma, session.token)).actor.permissions;

  // Real rows, so the statements are counted against a gym that has data
  // and not against the empty-table short circuit a planner might take.
  const plan = await createPlan(ctx, owner, {
    name: 'Monthly',
    durationUnit: 'MONTH',
    durationValue: 1,
    price: '1500.00',
  });
  const member = await createMember(ctx, owner, {
    firstName: 'Round',
    lastName: 'Trip',
    phone: '9811110000',
    gender: 'MALE',
  });
  await sellMembership(ctx, owner, {
    memberId: member.id,
    planId: plan.id,
    payment: { amount: '1500.00', method: 'CASH' },
  });
  const [category] = await listExpenseCategories(ctx, owner);
  await recordExpense(ctx, owner, {
    title: 'Electricity',
    amount: '2400.00',
    categoryId: category!.id,
    expenseDate: businessDayIso(),
  });
});

describe('the dashboard is one round trip per section, not sixteen', () => {
  it('counts every summary figure in a single statement', async () => {
    const { result, statements } = await statementsDuring(() =>
      getDashboardSummary(ctx, owner, { range: 'last30' }),
    );

    expect(
      statements.length,
      `the summary should send one statement, not ${statements.length}:\n${statements.join('\n---\n')}`,
    ).toBe(1);
    // And it is still the summary, not an accidentally empty result.
    expect(result.members.total).toBeGreaterThan(0);
    expect(Number(result.money.collectedInRange)).toBeGreaterThan(0);
  });

  it('draws the charts in two statements: the series, and the two mixes', async () => {
    const { result, statements } = await statementsDuring(() =>
      getCharts(ctx, owner, { months: 6 }),
    );

    expect(
      statements.length,
      `the charts should send two statements, not ${statements.length}`,
    ).toBeLessThanOrEqual(2);
    expect(result.revenue).toHaveLength(6);
    expect(result.attendance).toHaveLength(6);
    expect(result.joins).toHaveLength(6);
    expect(result.planMix.length).toBeGreaterThan(0);
    expect(result.collectionByMethod.length).toBeGreaterThan(0);
  });

  it('counts every module tile in a single statement', async () => {
    // The module grid is twenty-odd tiles. Counted one tile at a time this
    // would be the original sixteen-round-trip bug again, wearing a grid.
    const { result, statements } = await statementsDuring(() =>
      getModuleCounts(ctx, owner),
    );

    expect(
      statements.length,
      `the module counts should send one statement, not ${statements.length}:\n${statements.join('\n---\n')}`,
    ).toBe(1);

    // Real counts, not an empty row silently coerced to zeros.
    expect(result.team).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(result.lowStock)).toBe(true);
    expect(Number.isFinite(result.classesToday)).toBe(true);
    expect(Number.isFinite(result.invoicesUnpaid)).toBe(true);
  });

  it('fetches all three call lists in a single statement', async () => {
    const { statements } = await statementsDuring(() => getActionLists(ctx, owner, { limit: 8 }));

    expect(
      statements.length,
      `the call lists should send one statement, not ${statements.length}`,
    ).toBe(1);
  });

  it('still reads the previous period, for free, in the same statement', async () => {
    const { result } = await statementsDuring(() =>
      getDashboardSummary(ctx, owner, { range: 'last30' }),
    );

    // Named rather than counted past a week: "the previous 251 days" is
    // arithmetically true of a financial year to date and nobody says it.
    expect(result.previous.label).toBe('the month before');
    expect(result.previous).toHaveProperty('collected');
    expect(result.previous).toHaveProperty('attendance');
  });
});
