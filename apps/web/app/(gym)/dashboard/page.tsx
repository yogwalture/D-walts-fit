import type { Metadata } from 'next';
import Link from 'next/link';
import {
  businessDayIso,
  changePercent,
  getDashboardSummary,
  getCharts,
  getActionLists,
  peakHours,
  type DateRangeKey,
} from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import {
  ActionCard,
  Card,
  EmptyState,
  PageHeader,
  QuickActions,
  StatTile,
  rupees,
  shortDate,
  spoken,
} from '@/components/ui';
import { CountChart, MixChart, PeakHoursChart, RevenueChart } from '@/components/charts';
import { RangePicker } from './range-picker';

export const metadata: Metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

const RANGES: DateRangeKey[] = [
  'today',
  'yesterday',
  'last7',
  'last30',
  'thisMonth',
  'lastMonth',
  'thisFinancialYear',
];

/**
 * The dashboard.
 *
 * Every figure is counted from this gym's own records, inside its own tenant
 * context. Nothing is fabricated: an empty gym shows zeros and a prompt, not
 * invented demo numbers.
 *
 * The page is ordered the way the day is, not the way the data model is.
 * First what needs doing, then the one-tap jobs reception repeats all day,
 * then the figures — each against the period before it, because ₹84,000
 * collected is good news or bad news depending entirely on what last month
 * did. The charts come last: they explain the trend, they do not set the
 * afternoon's work.
 */
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, actor, ctx } = await requireActor('/dashboard');
  const params = await searchParams;

  const requested = typeof params.range === 'string' ? params.range : 'last30';
  const range = (RANGES as string[]).includes(requested)
    ? (requested as DateRangeKey)
    : 'last30';

  const canSeeMoney = holds(session, 'finance.payment.read');

  const [summary, charts, lists, hours] = await Promise.all([
    getDashboardSummary(ctx, actor.permissions, { range }),
    getCharts(ctx, actor.permissions, { months: 6 }),
    getActionLists(ctx, actor.permissions, { limit: 8 }),
    holds(session, 'attendance.report.read')
      ? peakHours(ctx, actor.permissions, {
          fromDate: summaryWindowStart(),
          toDate: businessDayIso(),
        })
      : Promise.resolve([]),
  ]);

  const firstName = session.user.fullName.split(' ')[0];

  if (summary.members.total === 0) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeader
          title={`${greeting()}, ${firstName}`}
          subtitle={`${session.organization!.name} · ${session.role?.name}`}
        />
        <Card padded={false}>
          <EmptyState
            title="No members yet"
            description="Register your first member and this dashboard fills with your real numbers. Nothing here is sample data."
            action={
              holds(session, 'members.member.create') ? (
                <Link href="/members/new" className="btn-primary">
                  Register a member
                </Link>
              ) : undefined
            }
          />
        </Card>
      </div>
    );
  }

  // Only the panels with something in them. A row of zeros reads as a list
  // of problems a gym does not have, and buries the one it does.
  const needsAttention = [
    summary.members.expiringIn7Days > 0 && {
      key: 'expiring',
      count: summary.members.expiringIn7Days,
      title: summary.members.expiringIn7Days === 1 ? 'renewal due' : 'renewals due',
      description: 'Expiring within seven days',
      href: '/members?filter=expiring',
      tone: 'warn' as const,
    },
    canSeeMoney &&
      Number(summary.money.outstanding) > 0 && {
        key: 'owed',
        count: rupees(summary.money.outstanding),
        title: 'still owed',
        description: 'Across every member on the books',
        href: '/members?filter=unpaid',
        tone: 'danger' as const,
      },
    summary.members.inactive30Days > 0 && {
      key: 'quiet',
      count: summary.members.inactive30Days,
      title: 'gone quiet',
      description: 'No visit in the last month',
      href: '/members?filter=inactive',
      tone: 'info' as const,
    },
    summary.leads.open > 0 &&
      holds(session, 'crm.lead.read') && {
        key: 'leads',
        count: summary.leads.open,
        title: summary.leads.open === 1 ? 'open enquiry' : 'open enquiries',
        description: 'Nobody has closed these out yet',
        href: '/crm/leads',
        tone: 'calm' as const,
      },
  ].filter(Boolean) as Array<{
    key: string;
    count: string | number;
    title: string;
    description: string;
    href: string;
    tone: 'warn' | 'danger' | 'info' | 'calm';
  }>;

  const quickActions = [
    holds(session, 'members.member.create') && {
      href: '/members/new',
      label: 'New member',
      hint: 'Register and sell',
    },
    holds(session, 'attendance.checkin.create') && {
      href: '/attendance/today',
      label: 'Check in',
      hint: "Today's attendance",
    },
    // Not "take payment": a payment is taken on the member's own page,
    // where the amount owed and the receipt belong together. This goes to
    // the page that answers the end-of-shift question instead, because a
    // tile must do what its label says.
    canSeeMoney && {
      href: '/finance/payments',
      label: "Today's money",
      hint: 'What is in the till',
    },
    holds(session, 'members.member.read') && {
      href: '/members',
      label: 'Members',
      hint: `${summary.members.total.toLocaleString('en-IN')} on the books`,
    },
  ].filter(Boolean) as Array<{ href: string; label: string; hint: string }>;

  const previousLabel = summary.previous.label;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        subtitle={`${session.organization!.name} · ${summary.range.label}`}
        action={<RangePicker current={range} />}
      />

      {needsAttention.length > 0 && (
        <section aria-labelledby="needs-attention" className="space-y-3">
          <h2 id="needs-attention" className="text-base font-semibold text-ink">
            Needs you today
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {needsAttention.map((item) => (
              <ActionCard
                key={item.key}
                count={item.count}
                title={item.title}
                description={item.description}
                href={item.href}
                tone={item.tone}
              />
            ))}
          </div>
        </section>
      )}

      <QuickActions actions={quickActions} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Active members"
          value={summary.members.active}
          hint={`${summary.members.total.toLocaleString('en-IN')} on the books`}
        />
        <StatTile
          label="In today"
          value={summary.attendance.today}
          hint={`${summary.attendance.averagePerDay}/day over ${summary.range.label.toLowerCase()}`}
        />
        <StatTile
          label="Joined"
          value={summary.members.newInRange}
          delta={{
            percent: changePercent(summary.members.newInRange, summary.previous.newMembers),
            label: previousLabel,
          }}
        />
        <StatTile
          label="Visits"
          value={summary.attendance.inRange}
          delta={{
            percent: changePercent(summary.attendance.inRange, summary.previous.attendance),
            label: previousLabel,
          }}
        />
      </div>

      {canSeeMoney && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="Collected"
            value={rupees(summary.money.collectedInRange)}
            tone="good"
            delta={{
              percent: changePercent(
                Number(summary.money.collectedInRange),
                Number(summary.previous.collected),
              ),
              label: previousLabel,
            }}
          />
          <StatTile
            label="Expenses"
            value={rupees(summary.money.expensesInRange)}
            delta={{
              percent: changePercent(
                Number(summary.money.expensesInRange),
                Number(summary.previous.expenses),
              ),
              label: previousLabel,
              higherIsBetter: false,
            }}
          />
          <StatTile
            label="Net"
            value={rupees(summary.money.netInRange)}
            tone={Number(summary.money.netInRange) >= 0 ? 'good' : 'warn'}
            hint="Collected less expenses"
          />
          <StatTile
            label="Renewal rate"
            // A rate out of nothing is not 0%, it is not a rate yet. Saying
            // 0% where no membership came up for renewal reads as a gym
            // losing everybody.
            value={summary.retention.dueInRange === 0 ? '—' : `${summary.retention.renewalRate}%`}
            hint={
              summary.retention.dueInRange === 0
                ? 'Nothing came up for renewal'
                : `${summary.retention.renewedInRange} of ${summary.retention.dueInRange} due`
            }
          />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Expiring soon" description="Renew before they lapse" padded={false}>
          <CallList
            rows={lists.expiringSoon.map((row) => ({
              id: row.id,
              name: row.name,
              phone: row.phone,
              detail: shortDate(row.expiresAt),
            }))}
            empty="Nobody is about to expire."
            more={
              summary.members.expiringIn7Days > lists.expiringSoon.length
                ? { href: '/members?filter=expiring', label: 'See all' }
                : undefined
            }
          />
        </Card>

        {canSeeMoney && (
          <Card title="Money owed" description="Follow up" padded={false}>
            <CallList
              rows={lists.overdue.map((row) => ({
                id: row.id,
                name: row.name,
                phone: row.phone,
                detail: rupees(row.amount),
              }))}
              empty="Nothing outstanding."
              more={
                lists.overdue.length >= 8
                  ? { href: '/members?filter=unpaid', label: 'See all' }
                  : undefined
              }
            />
          </Card>
        )}

        <Card title="Gone quiet" description="No visit in 30 days" padded={false}>
          <CallList
            rows={lists.goneQuiet.map((row) => ({
              id: row.id,
              name: row.name,
              phone: row.phone,
              detail: row.lastVisitAt ? shortDate(row.lastVisitAt) : 'Never',
            }))}
            empty="Everyone has been in recently."
            more={
              summary.members.inactive30Days > lists.goneQuiet.length
                ? { href: '/members?filter=inactive', label: 'See all' }
                : undefined
            }
          />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {canSeeMoney && (
          <Card title="Collected by month" description="Last six months">
            <RevenueChart data={charts.revenue} />
          </Card>
        )}

        <Card title="Visits by month">
          <CountChart data={charts.attendance} label="Visits" color="#0891b2" />
        </Card>

        <Card title="New members by month">
          <CountChart data={charts.joins} label="Joined" color="#7c3aed" />
        </Card>

        {hours.length > 0 && (
          <Card title="Busiest hours" description="Last 30 days">
            <PeakHoursChart data={hours} />
          </Card>
        )}

        {charts.planMix.length > 0 && (
          <Card title="Which plans members are on">
            <MixChart data={charts.planMix} />
          </Card>
        )}

        {canSeeMoney && charts.collectionByMethod.length > 0 && (
          <Card title="How members pay">
            <MixChart
              data={charts.collectionByMethod.map((slice) => ({
                label: spoken(slice.label),
                value: slice.value,
              }))}
            />
          </Card>
        )}
      </div>
    </div>
  );
}

function CallList({
  rows,
  empty,
  more,
}: {
  rows: Array<{ id: string; name: string; phone: string; detail: string }>;
  empty: string;
  more?: { href: string; label: string };
}) {
  if (rows.length === 0) {
    // Centred rather than pinned to the top: the three cards are the same
    // height, and a line of text stranded above a hand's width of white
    // reads as something that failed to load.
    return (
      <p className="flex min-h-28 items-center justify-center px-5 py-6 text-center text-base text-ink-muted">
        {empty}
      </p>
    );
  }

  return (
    <>
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
            <div className="min-w-0">
              <Link
                href={`/members/${row.id}`}
                className="block truncate text-base font-medium text-accent hover:underline"
              >
                {row.name}
              </Link>
              <a
                href={`tel:+91${row.phone}`}
                className="text-sm text-ink-muted tabular-nums hover:underline"
              >
                {row.phone}
              </a>
            </div>
            <span className="shrink-0 text-sm tabular-nums text-ink-muted">{row.detail}</span>
          </li>
        ))}
      </ul>
      {more && (
        <div className="border-t border-line px-5 py-2.5">
          <Link href={more.href} className="text-sm font-medium text-accent hover:underline">
            {more.label}
          </Link>
        </div>
      )}
    </>
  );
}

/** 30 days back, in the gym's own day rather than the server's. */
function summaryWindowStart(): string {
  return businessDayIso('Asia/Kolkata', new Date(Date.now() - 30 * 86_400_000));
}

function greeting(): string {
  // The gym's timezone, not the server's. Hostinger runs UTC.
  const hour = Number(
    new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    }).format(new Date()),
  );
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
