import { withTenant } from '@gym/db';
import { requirePermission, type ResolvedPermissions } from '../rbac/engine';

/**
 * Insights.
 *
 * The dashboard answers "how is today going" and reports answer "what do I
 * give the accountant". Neither answers the question a gym owner actually
 * loses money on: are the members I signed up last spring still coming, and
 * are the ones whose membership ran out coming back.
 *
 * Everything here is a rate or a cohort rather than a running total, because
 * a total hides the thing that matters. A gym can grow its member count for
 * a year while losing eight of every ten people it signs — the headline goes
 * up the whole time, and then stops.
 *
 * Counted from this gym's own rows, like everywhere else: an empty gym shows
 * zeros and says so, rather than inventing a plausible curve.
 */

export interface InsightsContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

/** One month of the business, with the ratios already worked out. */
export interface MonthlyInsight {
  /** YYYY-MM. */
  period: string;
  /** Members whose joining date falls in this month. */
  joined: number;
  /** Of those, how many still hold an unexpired membership today. */
  stillActive: number;
  /** Memberships that ran out in this month. */
  expired: number;
  /** Of those, how many the member replaced within thirty days. */
  renewed: number;
  /** Captured payments received in this month, in rupees. */
  revenue: number;
  /** Members holding an unexpired membership at the end of this month. */
  activeAtMonthEnd: number;
  /** Enquiries recorded in this month. */
  enquiries: number;
  /** Of those, how many became members. */
  converted: number;
}

export interface InsightsResult {
  months: MonthlyInsight[];
  /** Check-ins by weekday over the window. 0 is Sunday. */
  byWeekday: Array<{ weekday: number; label: string; visits: number }>;
  /** Check-ins by hour of day over the window, in the gym's own clock. */
  byHour: Array<{ hour: number; visits: number }>;
  /** Where enquiries came from over the window. */
  bySource: Array<{ source: string; enquiries: number; converted: number }>;
  /** Days the rhythm and source figures cover. */
  windowDays: number;
  /** True when the gym has no attendance at all, so the rhythm says nothing. */
  rhythmIsEmpty: boolean;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * A renewal is a replacement membership, not a flag somebody remembered to
 * tick. So it is found by looking for the next subscription the same member
 * started around the time the old one ended: within a week before — people
 * renew early — and thirty days after, which is roughly when a gym stops
 * being somewhere you used to go.
 */
export async function getInsights(
  ctx: InsightsContext,
  permissions: ResolvedPermissions,
  options: { months?: number; windowDays?: number } = {},
): Promise<InsightsResult> {
  requirePermission(permissions, 'analytics.report.read');

  const months = Math.min(Math.max(options.months ?? 6, 1), 24);
  const windowDays = Math.min(Math.max(options.windowDays ?? 90, 7), 365);

  return withTenant(ctx, async (tx) => {
    const [series, rhythm] = await Promise.all([
      tx.$queryRaw<
        Array<{
          period: string;
          joined: number;
          still_active: number;
          expired: number;
          renewed: number;
          revenue: number;
          active_at_month_end: number;
          enquiries: number;
          converted: number;
        }>
      >`
        WITH months AS (
          SELECT to_char(d, 'YYYY-MM') AS period,
                 d::date               AS start,
                 (d + interval '1 month' - interval '1 day')::date AS finish
            FROM generate_series(
              date_trunc('month', CURRENT_DATE) - make_interval(months => ${months - 1}::int),
              date_trunc('month', CURRENT_DATE),
              '1 month'
            ) AS d
        )
        SELECT
          m.period,
          (SELECT COUNT(*)::float8
             FROM members mem
            WHERE mem."deletedAt" IS NULL
              AND date_trunc('month', mem."joiningDate") = m.start) AS joined,

          (SELECT COUNT(*)::float8
             FROM members mem
            WHERE mem."deletedAt" IS NULL
              AND date_trunc('month', mem."joiningDate") = m.start
              AND mem."membershipExpiresAt" >= CURRENT_DATE) AS still_active,

          (SELECT COUNT(*)::float8
             FROM subscriptions s
            WHERE s."deletedAt" IS NULL
              AND date_trunc('month', s."endDate") = m.start
              AND s."endDate" <= CURRENT_DATE) AS expired,

          (SELECT COUNT(*)::float8
             FROM subscriptions s
            WHERE s."deletedAt" IS NULL
              AND date_trunc('month', s."endDate") = m.start
              AND s."endDate" <= CURRENT_DATE
              AND EXISTS (
                SELECT 1 FROM subscriptions nxt
                 WHERE nxt."deletedAt" IS NULL
                   AND nxt."memberId" = s."memberId"
                   AND nxt."id" <> s."id"
                   AND nxt."startDate" BETWEEN s."endDate" - 7 AND s."endDate" + 30
              )) AS renewed,

          (SELECT COALESCE(SUM(p."amount"), 0)::float8
             FROM payments p
            WHERE p."status" = 'CAPTURED'
              AND date_trunc('month', p."receivedAt") = m.start) AS revenue,

          (SELECT COUNT(*)::float8
             FROM members mem
            WHERE mem."deletedAt" IS NULL
              AND mem."joiningDate" <= m.finish
              AND mem."membershipExpiresAt" >= m.finish) AS active_at_month_end,

          (SELECT COUNT(*)::float8
             FROM leads l
            WHERE l."deletedAt" IS NULL
              AND date_trunc('month', l."createdAt") = m.start) AS enquiries,

          (SELECT COUNT(*)::float8
             FROM leads l
            WHERE l."deletedAt" IS NULL
              AND date_trunc('month', l."createdAt") = m.start
              AND l."convertedAt" IS NOT NULL) AS converted
        FROM months m
       ORDER BY m.period`,

      tx.$queryRaw<Array<{ kind: string; bucket: string; a: number; b: number }>>`
        SELECT 'weekday' AS kind,
               EXTRACT(DOW FROM a."attendanceDate")::text AS bucket,
               COUNT(*)::float8 AS a,
               0::float8 AS b
          FROM attendance a
         WHERE a."attendanceDate" >= CURRENT_DATE - make_interval(days => ${windowDays}::int)
         GROUP BY 1, 2
        UNION ALL
        SELECT 'hour' AS kind,
               EXTRACT(HOUR FROM a."checkedInAt" AT TIME ZONE 'Asia/Kolkata')::text AS bucket,
               COUNT(*)::float8 AS a,
               0::float8 AS b
          FROM attendance a
         WHERE a."attendanceDate" >= CURRENT_DATE - make_interval(days => ${windowDays}::int)
           AND a."checkedInAt" IS NOT NULL
         GROUP BY 1, 2
        UNION ALL
        SELECT 'source' AS kind,
               l."source"::text AS bucket,
               COUNT(*)::float8 AS a,
               COUNT(*) FILTER (WHERE l."convertedAt" IS NOT NULL)::float8 AS b
          FROM leads l
         WHERE l."deletedAt" IS NULL
           AND l."createdAt" >= CURRENT_DATE - make_interval(days => ${windowDays}::int)
         GROUP BY 1, 2`,
    ]);

    const of = (kind: string) => rhythm.filter((row) => row.kind === kind);

    // Every weekday and every hour is present even at zero: a gap in a bar
    // chart reads as "nobody came on Tuesday", and a missing bar reads as a
    // bug. Sunday first, matching Postgres' own day numbering.
    const weekdayCounts = new Map(of('weekday').map((r) => [Number(r.bucket), Number(r.a)]));
    const hourCounts = new Map(of('hour').map((r) => [Number(r.bucket), Number(r.a)]));

    return {
      months: series.map((row) => ({
        period: row.period,
        joined: Number(row.joined),
        stillActive: Number(row.still_active),
        expired: Number(row.expired),
        renewed: Number(row.renewed),
        revenue: Number(row.revenue),
        activeAtMonthEnd: Number(row.active_at_month_end),
        enquiries: Number(row.enquiries),
        converted: Number(row.converted),
      })),
      byWeekday: WEEKDAYS.map((label, weekday) => ({
        weekday,
        label,
        visits: weekdayCounts.get(weekday) ?? 0,
      })),
      byHour: Array.from({ length: 24 }, (_, hour) => ({
        hour,
        visits: hourCounts.get(hour) ?? 0,
      })),
      bySource: of('source')
        .map((row) => ({
          source: row.bucket,
          enquiries: Number(row.a),
          converted: Number(row.b),
        }))
        .sort((x, y) => y.enquiries - x.enquiries),
      windowDays,
      rhythmIsEmpty: of('weekday').length === 0,
    };
  });
}

/**
 * A percentage, or null when the denominator is zero.
 *
 * Null rather than 0: a month in which nothing expired has no renewal rate,
 * and showing it as 0% tells an owner they lost everybody.
 */
export function rate(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

/** Revenue divided by the members who were there to produce it. */
export function perMember(revenue: number, active: number): number | null {
  if (active <= 0) return null;
  return Math.round(revenue / active);
}
