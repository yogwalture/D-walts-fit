'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Figures, type Figure } from './figures';
import { NeedsYou, type Item } from './needs-you';
import { TrendChart, type SeriesPoint } from './trend-chart';
import { CallList, type ListKey, type Row } from './call-list';

/**
 * The dashboard, after the first paint.
 *
 * The server renders this page fully and hands the result in as
 * `initial`, so the first view costs nothing extra — which matters when
 * the database answers from Singapore. Changing the range after that is a
 * fetch of the three endpoints in parallel and a swap of the numbers in
 * place: no navigation, no white flash, no second round of everything the
 * layout already drew.
 */

export interface Summary {
  range: { label: string; from: string; to: string };
  members: {
    total: number;
    active: number;
    expiringIn7Days: number;
    newInRange: number;
    inactive30Days: number;
  };
  attendance: { today: number; inRange: number; averagePerDay: number };
  money: { collectedInRange: string; outstanding: string; expensesInRange: string; netInRange: string };
  leads: { open: number };
  retention: { renewalRate: number; renewedInRange: number; dueInRange: number };
  previous: { label: string; collected: string; expenses: string; attendance: number; newMembers: number };
}

export interface Charts {
  revenue: SeriesPoint[];
  attendance: SeriesPoint[];
  joins: SeriesPoint[];
}

export interface Lists {
  expiringSoon: Array<{ id: string; name: string; phone: string; expiresAt: string | Date | null }>;
  overdue: Array<{ id: string; name: string; phone: string; amount: string }>;
  goneQuiet: Array<{ id: string; name: string; phone: string; lastVisitAt: string | Date | null }>;
}

const RANGES = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 days' },
  { value: 'last30', label: 'Last 30 days' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'thisFinancialYear', label: 'This financial year' },
] as const;

const rupees = (amount: unknown): string =>
  `₹${Number(amount ?? 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

const shortDate = (value: string | Date | null): string => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
};

/** Percentage change, or null when there is nothing to compare against. */
function change(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

export function DashboardClient({
  initial,
  greeting,
  firstName,
  gymName,
  canSeeMoney,
  canCollect,
  canSeeLeads,
  quickActions,
}: {
  initial: { range: string; summary: Summary; charts: Charts; lists: Lists };
  greeting: string;
  firstName: string;
  gymName: string;
  canSeeMoney: boolean;
  canCollect: boolean;
  canSeeLeads: boolean;
  quickActions: Array<{ href: string; label: string; hint: string }>;
}) {
  const [range, setRange] = useState(initial.range);
  const [summary, setSummary] = useState(initial.summary);
  const [charts, setCharts] = useState(initial.charts);
  const [lists, setLists] = useState(initial.lists);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // A slow answer for a range nobody is looking at any more must not land
  // on top of a fast answer for the one they are.
  const latest = useRef(0);

  const load = useCallback(
    async (next: string) => {
      const ticket = ++latest.current;
      setBusy(true);
      setFailed(false);

      try {
        const [s, c, l] = await Promise.all([
          fetch(`/api/v1/dashboard?range=${next}`).then((r) => r.json()),
          fetch('/api/v1/dashboard/charts?months=6').then((r) => r.json()),
          fetch('/api/v1/dashboard/actions?limit=8').then((r) => r.json()),
        ]);

        if (ticket !== latest.current) return;
        if (!s?.data || !c?.data || !l?.data) throw new Error('bad payload');

        setSummary(s.data);
        setCharts(c.data);
        setLists(l.data);
      } catch {
        if (ticket === latest.current) setFailed(true);
      } finally {
        if (ticket === latest.current) setBusy(false);
      }
    },
    [],
  );

  // The URL keeps the chosen range, so a refresh or a shared link lands on
  // the same view. Replaced rather than pushed: the back button should
  // leave the dashboard, not walk back through every range tried.
  useEffect(() => {
    if (range === initial.range) return;
    const url = new URL(window.location.href);
    url.searchParams.set('range', range);
    window.history.replaceState(null, '', url);
  }, [range, initial.range]);

  function pick(next: string) {
    setRange(next);
    void load(next);
  }

  const previous = summary.previous.label;

  /*
   * Where each figure leads.
   *
   * The range travels with the ones whose destination understands dates,
   * so tapping "Collected" over last month lands on last month's payments
   * rather than on today's. Every path here resolves to a screen that
   * exists and a parameter it actually reads — a tile that leads nowhere,
   * or to an unfiltered list, teaches people to stop tapping.
   */
  const period = `from=${summary.range.from}&to=${summary.range.to}`;

  const figures: Figure[] = [
    {
      label: 'Active members',
      value: summary.members.active.toLocaleString('en-IN'),
      href: '/members?filter=active',
      change: null,
      against: previous,
      note: `${summary.members.total.toLocaleString('en-IN')} on the books`,
      size: 'lead',
    },
    {
      label: 'In today',
      value: summary.attendance.today.toLocaleString('en-IN'),
      href: '/attendance/today',
      change: null,
      against: previous,
      // The label is left as it came: "FY 2026-27" lowercased reads as a
      // typo, and "Last 30 days" is fine as it is.
      note: `${summary.attendance.averagePerDay} a day over ${summary.range.label}`,
      size: 'lead',
    },
    {
      label: 'Joined',
      value: summary.members.newInRange.toLocaleString('en-IN'),
      href: '/members',
      change: change(summary.members.newInRange, summary.previous.newMembers),
      against: previous,
    },
    {
      label: 'Visits',
      value: summary.attendance.inRange.toLocaleString('en-IN'),
      href: `/reports?${period}`,
      change: change(summary.attendance.inRange, summary.previous.attendance),
      against: previous,
    },
  ];

  const moneyFigures: Figure[] = canSeeMoney
    ? [
        {
          label: 'Collected',
          value: rupees(summary.money.collectedInRange),
          href: `/finance/payments?${period}`,
          size: 'lead',
          change: change(
            Number(summary.money.collectedInRange),
            Number(summary.previous.collected),
          ),
          against: previous,
          tone: 'good',
        },
        {
          label: 'Expenses',
          value: rupees(summary.money.expensesInRange),
          href: '/finance/expenses',
          change: change(Number(summary.money.expensesInRange), Number(summary.previous.expenses)),
          against: previous,
          higherIsBetter: false,
        },
        {
          label: 'Net',
          value: rupees(summary.money.netInRange),
          href: `/reports?${period}`,
          change: null,
          against: previous,
          note: 'Collected less expenses',
          tone: Number(summary.money.netInRange) >= 0 ? 'good' : 'warn',
        },
        {
          label: 'Renewal rate',
          value:
            summary.retention.dueInRange === 0 ? '—' : `${summary.retention.renewalRate}%`,
          href: '/memberships/subscriptions?expiring=1',
          change: null,
          against: previous,
          note:
            summary.retention.dueInRange === 0
              ? 'Nothing came up for renewal'
              : `${summary.retention.renewedInRange} of ${summary.retention.dueInRange} due`,
        },
      ]
    : [];

  const items: Item[] = [
    summary.members.expiringIn7Days > 0 && {
      key: 'expiring',
      count: summary.members.expiringIn7Days.toLocaleString('en-IN'),
      title: summary.members.expiringIn7Days === 1 ? 'renewal due' : 'renewals due',
      detail: 'Expiring within seven days',
      href: '/members?filter=expiring',
      tone: 'urgent' as const,
    },
    canSeeMoney &&
      Number(summary.money.outstanding) > 0 && {
        key: 'owed',
        count: rupees(summary.money.outstanding),
        title: 'still owed',
        detail: 'Across every member on the books',
        href: '/members?filter=unpaid',
        tone: 'money' as const,
      },
    summary.members.inactive30Days > 0 && {
      key: 'quiet',
      count: summary.members.inactive30Days.toLocaleString('en-IN'),
      title: 'gone quiet',
      detail: 'No visit in the last month',
      href: '/members?filter=inactive',
      tone: 'quiet' as const,
    },
    canSeeLeads &&
      summary.leads.open > 0 && {
        key: 'leads',
        count: summary.leads.open.toLocaleString('en-IN'),
        title: summary.leads.open === 1 ? 'open enquiry' : 'open enquiries',
        detail: 'Nobody has closed these out yet',
        href: '/crm/leads',
        tone: 'calm' as const,
      },
  ].filter(Boolean) as Item[];

  const callLists: Record<ListKey, Row[]> = {
    expiring: lists.expiringSoon.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      detail: shortDate(r.expiresAt),
    })),
    overdue: lists.overdue.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      detail: '',
      amount: r.amount,
    })),
    quiet: lists.goneQuiet.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      detail: r.lastVisitAt ? `Last in ${shortDate(r.lastVisitAt)}` : 'Never been in',
    })),
  };

  return (
    /*
     * The order differs by screen, on purpose.
     *
     * On a laptop the figures lead, because the eye takes in four numbers
     * across in one go. On a phone they would be two screens of scrolling
     * before anything you can act on, so there the running order is act,
     * then chase, then read: quick actions, what needs you, and the
     * figures after. Same markup, same data — only the order moves.
     */
    <div className="mx-auto flex max-w-5xl flex-col gap-12 pb-4">
      <header className="order-1 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-semibold tracking-tight text-ink sm:text-3xl">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-base text-ink-muted">
            {gymName}
            <span aria-hidden className="mx-1.5 text-ink-subtle">
              ·
            </span>
            {summary.range.label}
            {busy && <span className="ml-2 text-sm text-ink-subtle">updating…</span>}
          </p>
        </div>

        <label className="flex w-full items-center gap-2 text-sm text-ink-muted sm:w-auto">
          <span className="sr-only sm:not-sr-only">Showing</span>
          <select
            value={range}
            onChange={(event) => pick(event.target.value)}
            className="input min-h-11 w-full sm:min-h-0 sm:w-auto sm:py-1.5"
            aria-label="Date range"
          >
            {RANGES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      {failed && (
        <p className="order-2 rounded-card border border-line bg-surface px-5 py-3 text-base text-danger">
          Those figures did not load.{' '}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => void load(range)}
          >
            Try again
          </button>
        </p>
      )}

      {/*
        The one state this gym is most likely to be in on day one, and the
        one the dashboard used to handle worst: members on the books and
        not a single live membership, so every figure reads nought and the
        whole screen looks broken. It is not broken. It is telling the
        truth about a gym that has imported its people and not yet sold
        them anything, and the useful thing is to say so and point at the
        next step.
      */}
      {summary.members.total > 0 && summary.members.active === 0 && (
        <section className="order-2 rounded-card border border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-900 dark:bg-amber-950">
          <h2 className="text-base font-semibold text-amber-900 dark:text-amber-200">
            {summary.members.total.toLocaleString('en-IN')} members, none on a live membership
          </h2>
          <p className="mt-1 text-sm text-amber-900/80 dark:text-amber-200/80">
            Every figure below reads nought because nothing is currently sold. Sell a membership
            against a member and this dashboard starts showing your real numbers.
          </p>
          <Link
            href="/members"
            className="mt-3 inline-flex min-h-11 items-center rounded-control bg-amber-900 px-4 text-sm font-medium text-white hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950"
          >
            Open the member list
          </Link>
        </section>
      )}

      <div className="order-4 lg:order-3">
        <Section title="Needs you today" />
        <NeedsYou items={items} />
      </div>

      <div className="order-5 lg:order-4">
        <Section title="Members" href="/members" />
        <Figures figures={figures} busy={busy} />
      </div>

      {canSeeMoney && (
        <div className="order-6 lg:order-5">
          <Section title="Money" href={`/reports?${period}`} />
          <Figures figures={moneyFigures} busy={busy} />
        </div>
      )}

      {quickActions.length > 0 && (
        <nav aria-label="Quick actions" className="order-3 lg:order-6">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {quickActions.map((action) => (
              <li key={action.href}>
                <Link
                  href={action.href}
                  className="flex h-full min-h-[4.5rem] flex-col justify-center rounded-card border border-line bg-surface px-4 py-3.5 text-center transition-all hover:-translate-y-0.5 hover:border-accent hover:shadow-card active:border-accent active:bg-canvas sm:min-h-0"
                >
                  <span className="text-base font-semibold text-ink">{action.label}</span>
                  <span className="mt-0.5 text-sm text-ink-muted">{action.hint}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="order-7">
        <TrendChart
          revenue={charts.revenue}
          attendance={charts.attendance}
          joins={charts.joins}
          canSeeMoney={canSeeMoney}
        />
      </div>

      <div className="order-8">
        <CallList lists={callLists} canCollect={canCollect} gymName={gymName} />
      </div>
    </div>
  );
}
/**
 * A heading over each band of the dashboard.
 *
 * Eight figures in one unbroken grid is a wall. Naming the bands — what
 * needs doing, members, money — lets somebody find the part they came for
 * without reading all of it.
 */
function Section({ title, href }: { title: string; href?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-subtle">{title}</h2>
      {href && (
        // -my-2 py-2 keeps the band tight while giving the finger a 44px
        // target. Measured at 390px it was 20px tall, which on a phone is
        // a link you aim at rather than tap.
        <Link
          href={href}
          className="-my-2 inline-flex min-h-[2.75rem] items-center rounded-control px-2 py-2 text-sm font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          See all
        </Link>
      )}
    </div>
  );
}
