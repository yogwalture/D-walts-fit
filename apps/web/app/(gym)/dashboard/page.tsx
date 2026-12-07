import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getDashboardSummary,
  getCharts,
  getActionLists,
  type DateRangeKey,
} from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { Card, EmptyState, PageHeader } from '@/components/ui';
import { DashboardClient } from './dashboard-client';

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
 * Every figure is counted from this gym's own records, inside its own
 * tenant context. Nothing is fabricated: an empty gym shows a prompt, not
 * invented demo numbers.
 *
 * The page is rendered here, in full, and handed to the client component
 * as its starting state. That ordering is the whole performance story:
 * first paint costs one set of queries, and everything after it — picking
 * a different month, switching the chart, taking a payment from the list —
 * happens without another page load.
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

  const [summary, charts, lists] = await Promise.all([
    getDashboardSummary(ctx, actor.permissions, { range }),
    getCharts(ctx, actor.permissions, { months: 6 }),
    getActionLists(ctx, actor.permissions, { limit: 8 }),
  ]);

  const firstName = session.user.fullName.split(' ')[0] ?? session.user.fullName;
  const gymName = session.organization?.branding.displayName ?? session.organization!.name;

  if (summary.members.total === 0) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title={`${greeting()}, ${firstName}`}
          subtitle={`${gymName} · ${session.role?.name}`}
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

  // Every one of these is a route that exists. A tile that leads nowhere
  // teaches the person using it to distrust the rest.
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

  return (
    <DashboardClient
      initial={{
        range,
        summary: JSON.parse(JSON.stringify(summary)),
        charts: JSON.parse(JSON.stringify(charts)),
        lists: JSON.parse(JSON.stringify(lists)),
      }}
      greeting={greeting()}
      firstName={firstName}
      gymName={gymName}
      canSeeMoney={canSeeMoney}
      canCollect={holds(session, 'finance.payment.create')}
      canSeeLeads={holds(session, 'crm.lead.read')}
      quickActions={quickActions}
    />
  );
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
