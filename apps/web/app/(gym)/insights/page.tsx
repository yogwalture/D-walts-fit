import type { Metadata } from 'next';
import { getInsights, perMember, rate } from '@gym/core';
import { requireActor } from '@/lib/current-session';
import { Card, DataTable, EmptyState, PageHeader, StatTile, rupees } from '@/components/ui';
import { CohortBars, CohortKey, RateBars, VisitBars } from './charts';

export const metadata: Metadata = { title: 'Insights' };
export const dynamic = 'force-dynamic';

/**
 * Insights.
 *
 * Three questions, in the order a gym owner loses money on them: do the
 * people whose membership ran out come back, do the people who sign up stay,
 * and when is the place actually busy.
 *
 * Deliberately not more figures. The dashboard already carries the counts
 * and reports already carry the filings; what neither has is a rate, and a
 * rate is the only thing here that an owner cannot work out in their head.
 */
export default async function InsightsPage() {
  const { actor, ctx } = await requireActor('/insights');

  const insights = await getInsights(ctx, actor.permissions, { months: 6, windowDays: 90 });

  const months = insights.months;
  const latest = months[months.length - 1];

  // Rates over the whole window rather than the latest month: one month of a
  // small gym is a dozen memberships, and a dozen is noise. The month-by-month
  // chart below is there for the trend.
  const expired = months.reduce((sum, m) => sum + m.expired, 0);
  const renewed = months.reduce((sum, m) => sum + m.renewed, 0);
  const enquiries = months.reduce((sum, m) => sum + m.enquiries, 0);
  const converted = months.reduce((sum, m) => sum + m.converted, 0);

  const renewalRate = rate(renewed, expired);
  const conversionRate = rate(converted, enquiries);
  const revenuePerMember = latest ? perMember(latest.revenue, latest.activeAtMonthEnd) : null;

  const busiest = insights.byWeekday.reduce(
    (best, day) => (day.visits > best.visits ? day : best),
    insights.byWeekday[0] ?? { label: '—', visits: 0, weekday: 0 },
  );
  const busiestHour = insights.byHour.reduce(
    (best, slot) => (slot.visits > best.visits ? slot : best),
    insights.byHour[0] ?? { hour: 0, visits: 0 },
  );

  const nothingYet = months.every((m) => m.joined === 0 && m.revenue === 0 && m.expired === 0);

  const hourLabel = (hour: number) => {
    const period = hour < 12 ? 'am' : 'pm';
    const twelve = hour % 12 === 0 ? 12 : hour % 12;
    return `${twelve}${period}`;
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title="Insights"
        subtitle={`Last ${months.length} months · rhythm over the last ${insights.windowDays} days`}
      />

      {nothingYet ? (
        <Card padded={false}>
          <EmptyState
            title="Not enough history yet"
            description="Insights are rates — renewals against expiries, joins against enquiries. They start to mean something once the gym has a few months of both. Keep registering members and taking payments, and this page fills itself in."
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label="Renewal rate"
              value={renewalRate === null ? 'No data' : `${renewalRate}%`}
              hint={
                renewalRate === null
                  ? 'Nothing has expired yet'
                  : `${renewed} of ${expired} renewed`
              }
              tone={renewalRate !== null && renewalRate < 50 ? 'warn' : 'default'}
            />
            <StatTile
              label="Enquiry conversion"
              value={conversionRate === null ? 'No data' : `${conversionRate}%`}
              hint={
                conversionRate === null
                  ? 'No enquiries recorded yet'
                  : `${converted} of ${enquiries} joined`
              }
            />
            <StatTile
              label="Revenue per member"
              value={revenuePerMember === null ? 'No data' : rupees(revenuePerMember)}
              hint={latest ? `${latest.activeAtMonthEnd} active this month` : undefined}
            />
            <StatTile
              label="Busiest"
              value={busiest.visits === 0 ? 'No visits' : busiest.label}
              hint={
                busiest.visits === 0
                  ? 'No check-ins in this period'
                  : `Peak around ${hourLabel(busiestHour.hour)}`
              }
            />
          </div>

          <Card
            title="Do members come back"
            description="Memberships that ran out in each month, and the share the member replaced within thirty days. A renewal is a new membership actually sold, not a box somebody ticked."
          >
            <RateBars
              data={months.map((m) => ({ period: m.period, rate: rate(m.renewed, m.expired) }))}
              measured="expired"
            />
          </Card>

          <Card
            title="Do the people we sign stay"
            description="Everyone who joined in each month, and how many of them still hold an unexpired membership today. The older bars should be shorter — the question is how much shorter."
          >
            <CohortBars
              data={months.map((m) => ({
                period: m.period,
                joined: m.joined,
                stillActive: m.stillActive,
              }))}
            />
            <div className="px-5 pb-4">
              <CohortKey />
            </div>
          </Card>

          <Card
            title="When the gym is busy"
            description={`Check-ins over the last ${insights.windowDays} days. The solid bar is the peak.`}
          >
            <div className="space-y-5 px-5 py-4">
              <div>
                <h3 className="mb-1 text-sm font-semibold text-ink-muted">By day</h3>
                <VisitBars
                  data={insights.byWeekday.map((d) => ({
                    key: d.label,
                    label: d.label.slice(0, 3),
                    visits: d.visits,
                  }))}
                />
              </div>
              <div>
                <h3 className="mb-1 text-sm font-semibold text-ink-muted">By hour</h3>
                <VisitBars
                  data={insights.byHour.map((h) => ({
                    key: hourLabel(h.hour),
                    // Every third hour is printed; the others keep their own
                    // bar and simply go unlabelled, so the axis stays legible
                    // on a phone without twenty-four bars collapsing into four.
                    label: h.hour % 3 === 0 ? hourLabel(h.hour) : '',
                    visits: h.visits,
                  }))}
                  height={160}
                />
              </div>
            </div>
          </Card>

          <Card
            title="Month by month"
            description="The same figures as numbers, for the months the charts round off."
            padded={false}
          >
            <DataTable
              rows={months}
              columns={[
                {
                  key: 'period',
                  header: 'Month',
                  cell: (m) =>
                    new Intl.DateTimeFormat('en-IN', {
                      month: 'short',
                      year: '2-digit',
                      timeZone: 'UTC',
                    }).format(new Date(`${m.period}-01T00:00:00Z`)),
                },
                { key: 'joined', header: 'Joined', cell: (m) => m.joined, align: 'right' },
                {
                  key: 'active',
                  header: 'Active',
                  cell: (m) => m.activeAtMonthEnd,
                  align: 'right',
                  hideOnMobile: true,
                },
                {
                  key: 'expired',
                  header: 'Expired',
                  cell: (m) => m.expired,
                  align: 'right',
                  hideOnMobile: true,
                },
                {
                  key: 'renewal',
                  header: 'Renewed',
                  cell: (m) => {
                    const value = rate(m.renewed, m.expired);
                    return value === null ? '—' : `${m.renewed} · ${value}%`;
                  },
                  align: 'right',
                },
                {
                  key: 'revenue',
                  header: 'Collected',
                  cell: (m) => rupees(m.revenue),
                  align: 'right',
                  hideOnMobile: true,
                },
                {
                  key: 'perMember',
                  header: 'Per member',
                  cell: (m) => {
                    const value = perMember(m.revenue, m.activeAtMonthEnd);
                    return value === null ? '—' : rupees(value);
                  },
                  align: 'right',
                  hideOnMobile: true,
                },
              ]}
              empty={<EmptyState title="No months to show" description="" />}
            />
          </Card>

          <Card
            title="Where enquiries come from"
            description={`Enquiries recorded in the last ${insights.windowDays} days, and how many became members.`}
            padded={false}
          >
            <DataTable
              rows={insights.bySource}
              columns={[
                {
                  key: 'source',
                  header: 'Source',
                  cell: (row) => row.source.replace(/_/g, ' ').toLowerCase(),
                },
                {
                  key: 'enquiries',
                  header: 'Enquiries',
                  cell: (row) => row.enquiries,
                  align: 'right',
                },
                { key: 'joined', header: 'Joined', cell: (row) => row.converted, align: 'right' },
                {
                  key: 'rate',
                  header: 'Converted',
                  cell: (row) => {
                    const value = rate(row.converted, row.enquiries);
                    return value === null ? '—' : `${value}%`;
                  },
                  align: 'right',
                },
              ]}
              empty={
                <EmptyState
                  title="No enquiries recorded"
                  description="Enquiries logged in the CRM show up here with the share that became members, so you can tell which channel is worth the money."
                />
              }
            />
          </Card>
        </>
      )}
    </div>
  );
}
