import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getDashboardSummary,
  getCharts,
  listBanners,
  getActionLists,
  getModuleCounts,
  type DateRangeKey,
} from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { Card, EmptyState, PageHeader } from '@/components/ui';
import { DashboardClient } from './dashboard-client';
import type { ModuleSection, ModuleTile } from './module-grid';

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

  const [summary, charts, lists, modules, banners] = await Promise.all([
    getDashboardSummary(ctx, actor.permissions, { range }),
    getCharts(ctx, actor.permissions, { months: 12 }),
    getActionLists(ctx, actor.permissions, { limit: 8 }),
    getModuleCounts(ctx, actor.permissions),
    /*
     * The gym's own live offers, on the gym's own dashboard.
     *
     * They already go to members; staff had no way to see what the gym is
     * currently promoting without opening the banners screen, which is how
     * a receptionist ends up not knowing about the offer a member is
     * ringing about. Nothing is invented here — an empty list draws
     * nothing at all.
     */
    holds(session, 'crm.banner.read')
      ? listBanners(ctx, actor.permissions).catch(() => [])
      : Promise.resolve([]),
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

  /**
   * The module grid.
   *
   * Built here rather than in the browser because the permission check and
   * the counts both live on this side, and a tile the acting role cannot
   * open should never be drawn at all -- a greyed-out tile is a worse answer
   * than no tile, since it invites the tap anyway.
   *
   * Every href is a route that exists. A tile that leads nowhere teaches the
   * person using it to distrust the rest of them.
   */
  const tile = (
    permission: string,
    rest: ModuleTile,
  ): ModuleTile | null => (holds(session, permission) ? rest : null);

  const kept = (...tiles: Array<ModuleTile | null>): ModuleTile[] =>
    tiles.filter((entry): entry is ModuleTile => entry !== null);

  const moduleSections: ModuleSection[] = [
    {
      heading: 'Members',
      tiles: kept(
        tile('members.member.read', {
          href: '/members',
          icon: 'members',
          label: 'Members',
          count: summary.members.active,
          hint: 'on a live membership',
        }),
        tile('memberships.subscription.read', {
          href: '/memberships/subscriptions',
          icon: 'subscriptions',
          label: 'Subscriptions',
          count: summary.members.expiringIn7Days,
          hint: 'expiring this week',
          attention: true,
        }),
        tile('attendance.record.read', {
          href: '/attendance/today',
          icon: 'attendance',
          label: 'Attendance',
          count: summary.attendance.today,
          hint: 'checked in today',
        }),
        tile('attendance.checkin.create', {
          href: '/attendance/qr',
          icon: 'checkinCode',
          label: 'Check-in code',
          hint: 'the QR at the door',
        }),
        tile('memberships.plan.read', {
          href: '/memberships/plans',
          icon: 'plans',
          label: 'Plans',
          hint: 'what you sell',
        }),
      ),
    },
    {
      heading: 'Money',
      tiles: kept(
        tile('finance.payment.read', {
          href: '/finance/payments',
          icon: 'payments',
          label: 'Payments',
          count: summary.members.owing,
          hint: 'members owing',
          attention: true,
        }),
        tile('finance.invoice.read', {
          href: '/finance/invoices',
          icon: 'invoices',
          label: 'Invoices',
          count: modules.invoicesUnpaid,
          hint: 'still unpaid',
          attention: true,
        }),
        tile('finance.expense.read', {
          href: '/finance/expenses',
          icon: 'expenses',
          label: 'Expenses',
          hint: 'what the gym spends',
        }),
        tile('finance.report.read', {
          href: '/reports',
          icon: 'reports',
          label: 'Reports',
          hint: 'for the accountant',
        }),
        tile('analytics.report.read', {
          href: '/insights',
          icon: 'insights',
          label: 'Insights',
          hint: 'renewals and retention',
        }),
      ),
    },
    {
      heading: 'Growth',
      tiles: kept(
        tile('crm.lead.read', {
          href: '/crm/leads',
          icon: 'enquiries',
          label: 'Enquiries',
          count: summary.leads.followUpsToday,
          hint: 'to follow up today',
          attention: true,
        }),
        tile('crm.referral.read', {
          href: '/crm/referrals',
          icon: 'referrals',
          label: 'Referrals',
          count: modules.referralsPending,
          hint: 'waiting on a call',
          attention: true,
        }),
        tile('crm.banner.read', {
          href: '/crm/banners',
          icon: 'banners',
          label: 'Banners',
          count: modules.bannersLive,
          hint: 'showing to members',
        }),
        tile('comms.campaign.create', {
          href: '/communication/announcements',
          icon: 'announcements',
          label: 'Announcements',
          hint: 'a note in their app',
        }),
        tile('comms.message.send', {
          href: '/communication/compose',
          icon: 'messages',
          label: 'Messages',
          hint: 'reach one or many',
        }),
      ),
    },
    {
      heading: 'Operations',
      tiles: kept(
        tile('classes.class.read', {
          href: '/classes/schedule',
          icon: 'classes',
          label: 'Classes',
          count: modules.classesToday,
          hint: 'on today',
        }),
        tile('inventory.product.read', {
          href: '/inventory/products',
          icon: 'shop',
          label: 'Shop',
          count: modules.lowStock,
          hint: 'below reorder level',
          attention: true,
        }),
        tile('staff.profile.read', {
          href: '/staff',
          icon: 'team',
          label: 'Team',
          count: modules.team,
          hint: 'on the payroll',
        }),
        tile('staff.attendance.read', {
          href: '/staff/rota',
          icon: 'rota',
          label: 'Rota',
          hint: 'who is on shift',
        }),
        tile('staff.payroll.read', {
          href: '/staff/payroll',
          icon: 'payroll',
          label: 'Payroll',
          hint: 'salaries and runs',
        }),
        tile('fitness.workout.read', {
          href: '/fitness/workout-plans',
          icon: 'workouts',
          label: 'Workouts',
          hint: 'plans you assign',
        }),
        tile('fitness.diet.read', {
          href: '/fitness/diet-plans',
          icon: 'diet',
          label: 'Diet plans',
          hint: 'plans you assign',
        }),
        tile('fitness.exercise.read', {
          href: '/fitness/exercises',
          icon: 'exercises',
          label: 'Exercises',
          hint: 'the library',
        }),
      ),
    },
  ];

  // Every one of these is a route that exists. A tile that leads nowhere
  // teaches the person using it to distrust the rest.
  const quickActions = [
    holds(session, 'members.member.create') && {
      href: '/members/new',
      icon: 'members',
      label: 'New member',
      hint: 'Register and sell',
    },
    holds(session, 'attendance.checkin.create') && {
      href: '/attendance/today',
      icon: 'attendance',
      label: 'Check in',
      hint: "Today's attendance",
    },
    canSeeMoney && {
      href: '/finance/payments',
      icon: 'payments',
      label: "Today's money",
      hint: 'What is in the till',
    },
    holds(session, 'members.member.read') && {
      href: '/members',
      icon: 'members',
      label: 'Members',
      hint: `${summary.members.total.toLocaleString('en-IN')} on the books`,
    },
  ].filter(Boolean) as Array<{ href: string; icon: string; label: string; hint: string }>;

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
      canSeeInsights={holds(session, 'analytics.report.read')}
      quickActions={quickActions}
      moduleSections={moduleSections}
      banners={banners
        .filter((banner) => banner.state === 'live')
        .slice(0, 3)
        .map((banner) => ({
          id: banner.id,
          title: banner.title,
          body: banner.body,
          ctaLabel: banner.ctaLabel,
          ctaUrl: banner.ctaUrl,
        }))}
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
