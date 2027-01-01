import { withTenant } from '@gym/db';
import { requirePermission, type ResolvedPermissions } from '../rbac/engine';
import { addDays, businessDay, businessDayRange, isoDay, startOfDay } from '../shared/dates';
import { toPaise, toRupees } from '../shared/money';

/**
 * The dashboard.
 *
 * Every figure is counted from this gym's own rows. Nothing is fabricated,
 * and an empty gym shows zeros rather than invented demo numbers — a gym
 * owner who sees plausible figures on day one stops believing the ones on
 * day thirty.
 *
 * Aggregation happens in SQL. Pulling a year of attendance into memory to
 * count it would be slow anywhere and fatal under a 120-second request
 * ceiling on shared hosting.
 */

export interface DashboardContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

export type DateRangeKey =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last30'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisFinancialYear'
  | 'custom';

export interface DateRange {
  /** Business days, for the date-only columns: attendance, expenses, joining. */
  from: Date;
  to: Date;
  /**
   * The real UTC instants those days cover, for the timestamp columns.
   *
   * Not interchangeable with the dates above. A payment taken at 01:00 IST
   * happens at 19:30 UTC *the previous day*, so comparing a timestamp
   * against a UTC-midnight date drops it out of the gym's own day — which
   * showed a gym open after midnight a collection figure of zero.
   */
  fromInstant: Date;
  toInstant: Date;
  label: string;
}

export function resolveRange(
  key: DateRangeKey,
  custom?: { from?: string; to?: string },
  timezone = 'Asia/Kolkata',
): DateRange {
  const withInstants = (range: { from: Date; to: Date; label: string }): DateRange => ({
    ...range,
    fromInstant: businessDayRange(timezone, noonOn(range.from)).start,
    toInstant: businessDayRange(timezone, noonOn(range.to)).end,
  });

  const todayLocal = businessDay(timezone);
  const monthStart = new Date(
    Date.UTC(todayLocal.getUTCFullYear(), todayLocal.getUTCMonth(), 1),
  );

  switch (key) {
    case 'today':
      return withInstants({ from: todayLocal, to: todayLocal, label: 'Today' });
    case 'yesterday': {
      const day = addDays(todayLocal, -1);
      return withInstants({ from: day, to: day, label: 'Yesterday' });
    }
    case 'last7':
      return withInstants({ from: addDays(todayLocal, -6), to: todayLocal, label: 'Last 7 days' });
    case 'last30':
      return withInstants({
        from: addDays(todayLocal, -29),
        to: todayLocal,
        label: 'Last 30 days',
      });
    case 'thisMonth':
      return withInstants({ from: monthStart, to: todayLocal, label: 'This month' });
    case 'lastMonth': {
      const from = new Date(
        Date.UTC(todayLocal.getUTCFullYear(), todayLocal.getUTCMonth() - 1, 1),
      );
      return withInstants({ from, to: addDays(monthStart, -1), label: 'Last month' });
    }
    case 'thisFinancialYear': {
      const year =
        todayLocal.getUTCMonth() + 1 >= 4
          ? todayLocal.getUTCFullYear()
          : todayLocal.getUTCFullYear() - 1;
      return withInstants({
        from: new Date(Date.UTC(year, 3, 1)),
        to: todayLocal,
        label: `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`,
      });
    }
    case 'custom':
      return withInstants({
        from: custom?.from ? startOfDay(custom.from) : addDays(todayLocal, -29),
        to: custom?.to ? startOfDay(custom.to) : todayLocal,
        label: 'Custom range',
      });
  }
}

/** Midday on a business day, so a zone offset cannot push it into another. */
function noonOn(day: Date): Date {
  return new Date(day.getTime() + 12 * 3_600_000);
}

export interface DashboardSummary {
  range: { from: string; to: string; label: string };
  members: {
    total: number;
    active: number;
    expired: number;
    expiringIn7Days: number;
    newInRange: number;
    inactive30Days: number;
    /**
     * Lapsed within the last week.
     *
     * Separate from `expired`, which is everyone who ever lapsed. The last
     * seven days is the window where a phone call still works, because the
     * member has not yet joined somewhere else or stopped thinking of
     * themselves as someone who goes to the gym.
     */
    expiredLast7Days: number;
    /** Joined today, whatever range is selected. */
    joinedToday: number;
    /** How many people owe money — not how much, which is money.outstanding. */
    owing: number;
    birthdaysToday: number;
    /** Members whose joining date falls on today's day and month, in an earlier year. */
    anniversariesToday: number;
  };
  attendance: { today: number; inRange: number; averagePerDay: number };
  money: {
    collectedInRange: string;
    outstanding: string;
    expensesInRange: string;
    netInRange: string;
    /** Today, whatever range is selected: what is in the till. */
    collectedToday: string;
    /** Every captured payment and every expense, for all time. */
    collectedEver: string;
    expensesEver: string;
    /** collectedEver less expensesEver. */
    balance: string;
  };
  /** Free trials, which are memberships that were given rather than sold. */
  memberships: { demosActive: number };
  leads: {
    open: number;
    newInRange: number;
    convertedInRange: number;
    conversionRate: number;
    followUpsToday: number;
  };
  retention: { renewalRate: number; renewedInRange: number; dueInRange: number; renewedToday: number };
  /**
   * The same length of time immediately before the chosen range.
   *
   * Counted in the same statement, so a trend arrow costs nothing extra. A
   * figure on its own tells an owner very little: ₹84,000 collected is good
   * news or bad news depending entirely on what the month before did.
   */
  previous: {
    label: string;
    collected: string;
    expenses: string;
    attendance: number;
    newMembers: number;
  };
}

/**
 * Percentage change, or null when there is nothing to compare against.
 *
 * Null rather than 0 or Infinity: going from no collection at all to
 * ₹40,000 is not "up 100%", it is the first money through the door, and a
 * dashboard that claims a percentage there is inventing precision.
 */
export function changePercent(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

/** A row of the one statement the summary runs. Every column arrives as text. */
interface SummaryRow {
  total: string;
  active: string;
  expired: string;
  expiring_soon: string;
  new_in_range: string;
  inactive30: string;
  attendance_today: string;
  attendance_in_range: string;
  collected: string;
  outstanding: string;
  expenses: string;
  open_leads: string;
  new_leads: string;
  converted_leads: string;
  renewals: string;
  due_for_renewal: string;
  prev_collected: string;
  prev_expenses: string;
  prev_attendance: string;
  prev_new_members: string;
  joined_today: string;
  collected_today: string;
  renewals_today: string;
  collected_ever: string;
  expenses_ever: string;
  expired_last7: string;
  demos_active: string;
  birthdays_today: string;
  anniversaries_today: string;
  followups_today: string;
  owing_count: string;
}

/**
 * What the comparison is against, in words a person would use.
 *
 * "the previous 251 days" is arithmetically true of a financial year to
 * date and nobody has ever said it. Past a quarter the exact count stops
 * being informative and starts being noise.
 */
function previousLabel(days: number): string {
  if (days === 1) return 'the day before';
  if (days === 7) return 'the week before';
  if (days >= 28 && days <= 31) return 'the month before';
  if (days <= 92) return `the previous ${days} days`;
  if (days >= 330) return 'the year before';
  return 'the same stretch before';
}

/**
 * Every figure on the dashboard, in ONE round trip.
 *
 * This was sixteen separate counts in a `Promise.all`, which reads as
 * concurrent and is not: a transaction is pinned to one connection and the
 * query engine sends statements down it in turn. Sixteen round trips against
 * a database in another country, at the ~290 ms this host measures to Neon
 * Singapore, is roughly four and a half seconds of waiting before the page
 * renders -- and the gym owner who reported "the application is too slow"
 * was looking at exactly this page.
 *
 * Scalar subqueries in a single SELECT do the same work with the same
 * indexes and one trip. The database does no less; the network does fifteen
 * times less.
 *
 * Tenant scope comes from row-level security, which reads the context
 * `withTenant` has already set -- the same way the chart queries below have
 * always worked. The isolation tests cover it.
 */
export async function getDashboardSummary(
  ctx: DashboardContext,
  permissions: ResolvedPermissions,
  options: { range?: DateRangeKey; from?: string; to?: string; branchId?: string } = {},
): Promise<DashboardSummary> {
  requirePermission(permissions, 'analytics.dashboard.read');

  const range = resolveRange(options.range ?? 'last30', { from: options.from, to: options.to });
  const todayLocal = businessDay();

  const days = Math.max(
    1,
    Math.round((range.to.getTime() - range.from.getTime()) / 86_400_000) + 1,
  );

  // The window of equal length ending the day before this one starts.
  const previousTo = addDays(range.from, -1);
  const previousFrom = addDays(range.from, -days);
  const previousFromInstant = new Date(range.fromInstant.getTime() - days * 86_400_000);

  // Date-only columns take dates; timestamp columns take the real instants
  // the business days cover. Mixing the two put a payment taken after
  // midnight IST into the wrong day, so they stay separate here too.
  const today = isoDay(todayLocal);
  const in7Days = isoDay(addDays(todayLocal, 7));
  const from = isoDay(range.from);
  const to = isoDay(range.to);
  const prevFrom = isoDay(previousFrom);
  const prevTo = isoDay(previousTo);
  const quietSince = addDays(todayLocal, -30);
  const branchId = options.branchId ?? null;

  // Today in its own right. Several figures a gym looks at first — what is in
  // the till, who walked in, whose birthday it is — mean today regardless of
  // which range the owner has selected above them.
  const todayWindow = businessDayRange('Asia/Kolkata', noonOn(todayLocal));
  const lapsedFrom = isoDay(addDays(todayLocal, -7));
  const yesterday = isoDay(addDays(todayLocal, -1));

  // 'MM-DD', so a birthday matches on day and month and ignores the year.
  const todayMonthDay = today.slice(5);

  /*
   * Someone born on 29 February has a birthday in one year out of four.
   *
   * Matching on month and day alone would mean the gym never wished them a
   * happy birthday in the other three. On a non-leap 28 February their
   * birthday is included here, which is the convention most of the world
   * uses and, more to the point, is better than silence.
   */
  const year = todayLocal.getUTCFullYear();
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const showsLeapDayBirthdays = todayMonthDay === '02-28' && !isLeapYear;

  return withTenant(ctx, async (tx) => {
    const [row] = await tx.$queryRaw<SummaryRow[]>`
      SELECT
        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS total,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."status" = 'ACTIVE'
            AND m."membershipExpiresAt" >= ${today}::date
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS active,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."membershipExpiresAt" < ${today}::date
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS expired,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."status" = 'ACTIVE'
            AND m."membershipExpiresAt" BETWEEN ${today}::date AND ${in7Days}::date
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS expiring_soon,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."joiningDate" BETWEEN ${from}::date AND ${to}::date
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS new_in_range,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."status" = 'ACTIVE'
            AND (m."lastVisitAt" IS NULL OR m."lastVisitAt" < ${quietSince})
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS inactive30,

        (SELECT COUNT(*) FROM attendance a
          WHERE a."attendanceDate" = ${today}::date
            AND (${branchId}::uuid IS NULL OR a."branchId" = ${branchId}::uuid)
        )::text AS attendance_today,

        (SELECT COUNT(*) FROM attendance a
          WHERE a."attendanceDate" BETWEEN ${from}::date AND ${to}::date
            AND (${branchId}::uuid IS NULL OR a."branchId" = ${branchId}::uuid)
        )::text AS attendance_in_range,

        (SELECT COALESCE(SUM(p."amount"), 0) FROM payments p
          WHERE p."status" = 'CAPTURED'
            AND p."receivedAt" >= ${range.fromInstant}
            AND p."receivedAt" < ${range.toInstant}
            AND (${branchId}::uuid IS NULL OR p."branchId" = ${branchId}::uuid)
        )::text AS collected,

        (SELECT COALESCE(SUM(m."outstandingAmount"), 0) FROM members m
          WHERE m."deletedAt" IS NULL
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS outstanding,

        (SELECT COALESCE(SUM(e."totalAmount"), 0) FROM expenses e
          WHERE e."deletedAt" IS NULL
            AND e."expenseDate" BETWEEN ${from}::date AND ${to}::date
            AND (${branchId}::uuid IS NULL OR e."branchId" = ${branchId}::uuid)
        )::text AS expenses,

        (SELECT COUNT(*) FROM leads l
          WHERE l."deletedAt" IS NULL
            AND l."status" NOT IN ('CONVERTED', 'LOST')
            AND (${branchId}::uuid IS NULL OR l."branchId" = ${branchId}::uuid)
        )::text AS open_leads,

        (SELECT COUNT(*) FROM leads l
          WHERE l."deletedAt" IS NULL
            AND l."createdAt" >= ${range.fromInstant}
            AND l."createdAt" < ${range.toInstant}
            AND (${branchId}::uuid IS NULL OR l."branchId" = ${branchId}::uuid)
        )::text AS new_leads,

        (SELECT COUNT(*) FROM leads l
          WHERE l."deletedAt" IS NULL
            AND l."status" = 'CONVERTED'
            AND l."convertedAt" >= ${range.fromInstant}
            AND l."convertedAt" < ${range.toInstant}
            AND (${branchId}::uuid IS NULL OR l."branchId" = ${branchId}::uuid)
        )::text AS converted_leads,

        (SELECT COUNT(*) FROM subscription_events se
          WHERE se."eventType" = 'RENEWED'
            AND se."createdAt" >= ${range.fromInstant}
            AND se."createdAt" < ${range.toInstant}
        )::text AS renewals,

        (SELECT COUNT(*) FROM subscriptions s
          WHERE s."deletedAt" IS NULL
            AND s."endDate" BETWEEN ${from}::date AND ${to}::date
            AND (${branchId}::uuid IS NULL OR s."branchId" = ${branchId}::uuid)
        )::text AS due_for_renewal,

        (SELECT COALESCE(SUM(p."amount"), 0) FROM payments p
          WHERE p."status" = 'CAPTURED'
            AND p."receivedAt" >= ${previousFromInstant}
            AND p."receivedAt" < ${range.fromInstant}
            AND (${branchId}::uuid IS NULL OR p."branchId" = ${branchId}::uuid)
        )::text AS prev_collected,

        (SELECT COALESCE(SUM(e."totalAmount"), 0) FROM expenses e
          WHERE e."deletedAt" IS NULL
            AND e."expenseDate" BETWEEN ${prevFrom}::date AND ${prevTo}::date
            AND (${branchId}::uuid IS NULL OR e."branchId" = ${branchId}::uuid)
        )::text AS prev_expenses,

        (SELECT COUNT(*) FROM attendance a
          WHERE a."attendanceDate" BETWEEN ${prevFrom}::date AND ${prevTo}::date
            AND (${branchId}::uuid IS NULL OR a."branchId" = ${branchId}::uuid)
        )::text AS prev_attendance,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."joiningDate" BETWEEN ${prevFrom}::date AND ${prevTo}::date
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS prev_new_members,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."joiningDate" = ${today}::date
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS joined_today,

        (SELECT COALESCE(SUM(p."amount"), 0) FROM payments p
          WHERE p."status" = 'CAPTURED'
            AND p."receivedAt" >= ${todayWindow.start}
            AND p."receivedAt" < ${todayWindow.end}
            AND (${branchId}::uuid IS NULL OR p."branchId" = ${branchId}::uuid)
        )::text AS collected_today,

        (SELECT COUNT(*) FROM subscription_events se
          WHERE se."eventType" = 'RENEWED'
            AND se."createdAt" >= ${todayWindow.start}
            AND se."createdAt" < ${todayWindow.end}
        )::text AS renewals_today,

        (SELECT COALESCE(SUM(p."amount"), 0) FROM payments p
          WHERE p."status" = 'CAPTURED'
            AND (${branchId}::uuid IS NULL OR p."branchId" = ${branchId}::uuid)
        )::text AS collected_ever,

        (SELECT COALESCE(SUM(e."totalAmount"), 0) FROM expenses e
          WHERE e."deletedAt" IS NULL
            AND (${branchId}::uuid IS NULL OR e."branchId" = ${branchId}::uuid)
        )::text AS expenses_ever,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."membershipExpiresAt" BETWEEN ${lapsedFrom}::date AND ${yesterday}::date
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS expired_last7,

        (SELECT COUNT(*) FROM subscriptions s
          WHERE s."deletedAt" IS NULL
            AND s."isDemo"
            AND s."status" = 'ACTIVE'
            AND (${branchId}::uuid IS NULL OR s."branchId" = ${branchId}::uuid)
        )::text AS demos_active,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."dateOfBirth" IS NOT NULL
            AND (
              to_char(m."dateOfBirth", 'MM-DD') = ${todayMonthDay}
              OR (${showsLeapDayBirthdays}::boolean AND to_char(m."dateOfBirth", 'MM-DD') = '02-29')
            )
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS birthdays_today,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."joiningDate" < ${today}::date
            AND to_char(m."joiningDate", 'MM-DD') = ${todayMonthDay}
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS anniversaries_today,

        (SELECT COUNT(*) FROM leads l
          WHERE l."deletedAt" IS NULL
            AND l."status" NOT IN ('CONVERTED', 'LOST')
            AND l."nextFollowUpAt" >= ${todayWindow.start}
            AND l."nextFollowUpAt" < ${todayWindow.end}
            AND (${branchId}::uuid IS NULL OR l."branchId" = ${branchId}::uuid)
        )::text AS followups_today,

        (SELECT COUNT(*) FROM members m
          WHERE m."deletedAt" IS NULL
            AND m."outstandingAmount" > 0
            AND (${branchId}::uuid IS NULL OR m."branchId" = ${branchId}::uuid)
        )::text AS owing_count`;

    // A SELECT of scalar subqueries always returns exactly one row. The
    // guard is for the type system, and for the day somebody edits the
    // statement into something that can return none.
    if (!row) throw new Error('The dashboard summary returned no row.');

    const count = (value: string | null | undefined): number => Number(value ?? 0);
    const collectedPaise = toPaise(row.collected);
    const expensesPaise = toPaise(row.expenses);
    const everCollectedPaise = toPaise(row.collected_ever);
    const everExpensesPaise = toPaise(row.expenses_ever);

    const newLeads = count(row.new_leads);
    const convertedLeads = count(row.converted_leads);
    const renewals = count(row.renewals);
    const dueForRenewal = count(row.due_for_renewal);
    const attendanceInRange = count(row.attendance_in_range);

    return {
      range: { from, to, label: range.label },
      members: {
        total: count(row.total),
        active: count(row.active),
        expired: count(row.expired),
        expiringIn7Days: count(row.expiring_soon),
        newInRange: count(row.new_in_range),
        inactive30Days: count(row.inactive30),
        expiredLast7Days: count(row.expired_last7),
        joinedToday: count(row.joined_today),
        owing: count(row.owing_count),
        birthdaysToday: count(row.birthdays_today),
        anniversariesToday: count(row.anniversaries_today),
      },
      attendance: {
        today: count(row.attendance_today),
        inRange: attendanceInRange,
        averagePerDay: Math.round((attendanceInRange / days) * 10) / 10,
      },
      money: {
        collectedInRange: toRupees(collectedPaise),
        outstanding: toRupees(toPaise(row.outstanding)),
        expensesInRange: toRupees(expensesPaise),
        netInRange: toRupees(collectedPaise - expensesPaise),
        collectedToday: toRupees(toPaise(row.collected_today)),
        collectedEver: toRupees(everCollectedPaise),
        expensesEver: toRupees(everExpensesPaise),
        balance: toRupees(everCollectedPaise - everExpensesPaise),
      },
      memberships: { demosActive: count(row.demos_active) },
      leads: {
        open: count(row.open_leads),
        newInRange: newLeads,
        convertedInRange: convertedLeads,
        conversionRate: newLeads === 0 ? 0 : Math.round((convertedLeads / newLeads) * 100),
        followUpsToday: count(row.followups_today),
      },
      retention: {
        renewedInRange: renewals,
        dueInRange: dueForRenewal,
        renewalRate: dueForRenewal === 0 ? 0 : Math.round((renewals / dueForRenewal) * 100),
        renewedToday: count(row.renewals_today),
      },
      previous: {
        label: previousLabel(days),
        collected: toRupees(toPaise(row.prev_collected)),
        expenses: toRupees(toPaise(row.prev_expenses)),
        attendance: count(row.prev_attendance),
        newMembers: count(row.prev_new_members),
      },
    };
  });
}

// --------------------------------------------------------------- charts ---

export interface SeriesPoint {
  period: string;
  value: number;
}

/**
 * Six months of revenue, attendance and joins, plus the two mix charts, in
 * two round trips rather than six.
 *
 * `generate_series` fills the empty months, so a chart with a quiet July
 * shows a gap at zero rather than silently skipping it and misleading the
 * eye about the trend.
 *
 * The three series were three separate statements, and the plan mix was a
 * `groupBy` followed by a second query to turn plan ids into plan names.
 * Serialised down one transaction's connection that is six trips to
 * Singapore for a page the owner opens every morning. The series now share
 * one months CTE, and the two mixes arrive together as a tagged union.
 *
 * The `::int` casts are load-bearing: Prisma sends a JavaScript number as
 * int8, and `make_interval(months => int8)` is not a function PostgreSQL has.
 */
export async function getCharts(
  ctx: DashboardContext,
  permissions: ResolvedPermissions,
  options: { months?: number; branchId?: string } = {},
): Promise<{
  revenue: SeriesPoint[];
  attendance: SeriesPoint[];
  joins: SeriesPoint[];
  /** Memberships that ran out that month — joins mean nothing without them. */
  expiries: SeriesPoint[];
  planMix: Array<{ label: string; value: number }>;
  collectionByMethod: Array<{ label: string; value: number }>;
}> {
  requirePermission(permissions, 'analytics.dashboard.read');
  const months = Math.min(options.months ?? 12, 36);
  const methodsSince = isoDay(addDays(businessDay(), -89));

  return withTenant(ctx, async (tx) => {
    const [series, mix] = await Promise.all([
      tx.$queryRaw<
        Array<{
          period: string;
          revenue: number;
          attendance: number;
          joins: number;
          expiries: number;
        }>
      >`
        WITH months AS (
          SELECT to_char(d, 'YYYY-MM') AS period, d::date AS start
            FROM generate_series(
              date_trunc('month', CURRENT_DATE) - make_interval(months => ${months - 1}::int),
              date_trunc('month', CURRENT_DATE),
              '1 month'
            ) AS d
        )
        SELECT m.period,
               (SELECT COALESCE(SUM(p."amount"), 0)::float8
                  FROM payments p
                 WHERE p."status" = 'CAPTURED'
                   AND date_trunc('month', p."receivedAt") = m.start) AS revenue,
               (SELECT COUNT(*)::float8
                  FROM attendance a
                 WHERE date_trunc('month', a."attendanceDate") = m.start) AS attendance,
               (SELECT COUNT(*)::float8
                  FROM members mem
                 WHERE mem."deletedAt" IS NULL
                   AND date_trunc('month', mem."joiningDate") = m.start) AS joins,
               /*
                * Memberships that ended that month.
                *
                * In the same CTE rather than its own statement: a fifth
                * scalar subquery costs one index scan, a fifth query costs
                * another round trip to Singapore on a page the owner opens
                * every morning.
                *
                * Counted by end date whatever the membership's status is
                * now, because "ran out in August" stays true after it is
                * renewed, cancelled or expired — and a churn chart that
                * quietly drops the renewals would flatter the gym.
                */
               (SELECT COUNT(*)::float8
                  FROM subscriptions sub
                 WHERE sub."deletedAt" IS NULL
                   AND sub."isDemo" = false
                   AND date_trunc('month', sub."endDate") = m.start) AS expiries
          FROM months m
         ORDER BY m.period`,

      tx.$queryRaw<Array<{ kind: string; label: string; value: number }>>`
        SELECT 'plan' AS kind,
               COALESCE(pl."name", 'Unknown plan') AS label,
               COUNT(*)::float8 AS value
          FROM subscriptions s
          LEFT JOIN membership_plans pl ON pl."id" = s."planId"
         WHERE s."status" = 'ACTIVE'
           AND s."deletedAt" IS NULL
         GROUP BY 1, 2
        UNION ALL
        SELECT 'method' AS kind,
               p."method"::text AS label,
               COALESCE(SUM(p."amount"), 0)::float8 AS value
          FROM payments p
         WHERE p."status" = 'CAPTURED'
           AND p."receivedAt" >= ${methodsSince}::date
         GROUP BY 1, 2
         ORDER BY 3 DESC`,
    ]);

    const pick = (kind: string) =>
      mix
        .filter((row) => row.kind === kind)
        .map((row) => ({ label: row.label, value: Number(row.value) }))
        .sort((a, b) => b.value - a.value);

    return {
      revenue: series.map((row) => ({ period: row.period, value: Number(row.revenue) })),
      attendance: series.map((row) => ({ period: row.period, value: Number(row.attendance) })),
      joins: series.map((row) => ({ period: row.period, value: Number(row.joins) })),
      expiries: series.map((row) => ({ period: row.period, value: Number(row.expiries) })),
      planMix: pick('plan'),
      collectionByMethod: pick('method'),
    };
  });
}

/**
 * Who to call today: expiring soon, overdue, and gone quiet.
 *
 * One statement, tagged by list. Three `findMany` calls down one
 * transaction's connection is three round trips for what the planner can
 * answer in one, and these three lists are the part of the dashboard a
 * receptionist actually works from.
 */
export async function getActionLists(
  ctx: DashboardContext,
  permissions: ResolvedPermissions,
  options: { limit?: number } = {},
) {
  requirePermission(permissions, 'analytics.dashboard.read');
  const limit = Math.min(options.limit ?? 10, 50);
  const todayLocal = businessDay();
  const today = isoDay(todayLocal);
  const in7Days = isoDay(addDays(todayLocal, 7));
  const quietSince = addDays(todayLocal, -14);

  return withTenant(ctx, async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        kind: string;
        id: string;
        member_code: string;
        name: string;
        phone: string;
        expires_at: Date | null;
        amount: string | null;
        last_visit_at: Date | null;
      }>
    >`
      (SELECT 'expiring' AS kind, m."id", m."memberCode" AS member_code,
              trim(concat_ws(' ', m."firstName", m."lastName")) AS name,
              m."phone",
              m."membershipExpiresAt" AS expires_at,
              NULL::text AS amount,
              NULL::timestamptz AS last_visit_at
         FROM members m
        WHERE m."deletedAt" IS NULL
          AND m."status" = 'ACTIVE'
          AND m."membershipExpiresAt" BETWEEN ${today}::date AND ${in7Days}::date
        ORDER BY m."membershipExpiresAt" ASC
        LIMIT ${limit}::int)
      UNION ALL
      (SELECT 'overdue' AS kind, m."id", m."memberCode",
              trim(concat_ws(' ', m."firstName", m."lastName")),
              m."phone",
              NULL::date,
              m."outstandingAmount"::text,
              NULL::timestamptz
         FROM members m
        WHERE m."deletedAt" IS NULL
          AND m."outstandingAmount" > 0
        ORDER BY m."outstandingAmount" DESC
        LIMIT ${limit}::int)
      UNION ALL
      (SELECT 'quiet' AS kind, m."id", m."memberCode",
              trim(concat_ws(' ', m."firstName", m."lastName")),
              m."phone",
              NULL::date,
              NULL::text,
              m."lastVisitAt"
         FROM members m
        WHERE m."deletedAt" IS NULL
          AND m."status" = 'ACTIVE'
          AND m."membershipExpiresAt" >= ${today}::date
          AND (m."lastVisitAt" IS NULL OR m."lastVisitAt" < ${quietSince})
        ORDER BY m."lastVisitAt" ASC
        LIMIT ${limit}::int)`;

    const of = (kind: string) => rows.filter((row) => row.kind === kind);

    return {
      expiringSoon: of('expiring').map((row) => ({
        id: row.id,
        memberCode: row.member_code,
        name: row.name,
        phone: row.phone,
        expiresAt: row.expires_at,
      })),
      overdue: of('overdue').map((row) => ({
        id: row.id,
        memberCode: row.member_code,
        name: row.name,
        phone: row.phone,
        amount: row.amount ?? '0',
      })),
      goneQuiet: of('quiet').map((row) => ({
        id: row.id,
        memberCode: row.member_code,
        name: row.name,
        phone: row.phone,
        lastVisitAt: row.last_visit_at,
      })),
    };
  });
}

/**
 * The counts behind the module grid on the dashboard.
 *
 * The dashboard is also the way into the rest of the app, and a tile that
 * says only "Shop" is a worse signpost than one that says three products are
 * below their reorder level. The point of the number is that it decides
 * whether you tap: an owner should be able to stand at the desk, look once,
 * and know which four of twenty areas want them today.
 *
 * Everything the summary already counts -- members, dues, expiries,
 * enquiries, check-ins -- is reused rather than counted again. This is only
 * what the summary does not have, and it is one statement of scalar
 * subqueries for the same reason the summary is: the round trip to Singapore
 * is the expensive part, and sixteen of them was four and a half seconds.
 */
export interface ModuleCounts {
  classesToday: number;
  lowStock: number;
  team: number;
  referralsPending: number;
  bannersLive: number;
  invoicesUnpaid: number;
}

export async function getModuleCounts(
  ctx: DashboardContext,
  permissions: ResolvedPermissions,
): Promise<ModuleCounts> {
  requirePermission(permissions, 'analytics.dashboard.read');

  return withTenant(ctx, async (tx) => {
    const [row] = await tx.$queryRaw<
      Array<{
        classes_today: number;
        low_stock: number;
        team: number;
        referrals_pending: number;
        banners_live: number;
        invoices_unpaid: number;
      }>
    >`
      SELECT
        (SELECT COUNT(*)::float8
           FROM classes c
          WHERE c."cancelledAt" IS NULL
            AND c."startsAt" >= date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')
                                  AT TIME ZONE 'Asia/Kolkata'
            AND c."startsAt" <  (date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')
                                  + interval '1 day') AT TIME ZONE 'Asia/Kolkata') AS classes_today,

        -- Reorder level of zero means "not tracked", not "reorder always".
        (SELECT COUNT(*)::float8
           FROM products p
          WHERE p."deletedAt" IS NULL
            AND p."isActive"
            AND p."reorderLevel" > 0
            AND p."quantityOnHand" <= p."reorderLevel") AS low_stock,

        (SELECT COUNT(*)::float8
           FROM staff_profiles s
          WHERE s."exitDate" IS NULL) AS team,

        (SELECT COUNT(*)::float8
           FROM referrals r
          WHERE r."status" = 'PENDING') AS referrals_pending,

        (SELECT COUNT(*)::float8
           FROM promo_banners b
          WHERE b."deletedAt" IS NULL
            AND b."isActive"
            AND b."startsOn" <= CURRENT_DATE
            AND b."endsOn"   >= CURRENT_DATE) AS banners_live,

        (SELECT COUNT(*)::float8
           FROM invoices i
          WHERE i."cancelledAt" IS NULL
            AND i."amountDue" > 0) AS invoices_unpaid`;

    return {
      classesToday: Number(row?.classes_today ?? 0),
      lowStock: Number(row?.low_stock ?? 0),
      team: Number(row?.team ?? 0),
      referralsPending: Number(row?.referrals_pending ?? 0),
      bannersLive: Number(row?.banners_live ?? 0),
      invoicesUnpaid: Number(row?.invoices_unpaid ?? 0),
    };
  });
}
