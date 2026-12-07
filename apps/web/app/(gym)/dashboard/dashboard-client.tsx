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
  range: { label: string };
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

  const figures: Figure[] = [
    {
      label: 'Active members',
      value: summary.members.active.toLocaleString('en-IN'),
      change: null,
      against: previous,
      note: `${summary.members.total.toLocaleString('en-IN')} on the books`,
    },
    {
      label: 'In today',
      value: summary.attendance.today.toLocaleString('en-IN'),
      change: null,
      against: previous,
      // The label is left as it came: "FY 2026-27" lowercased reads as a
      // typo, and "Last 30 days" is fine as it is.
      note: `${summary.attendance.averagePerDay} a day over ${summary.range.label}`,
    },
    {
      label: 'Joined',
      value: summary.members.newInRange.toLocaleString('en-IN'),
      change: change(summary.members.newInRange, summary.previous.newMembers),
      against: previous,
    },
    {
      label: 'Visits',
      value: summary.attendance.inRange.toLocaleString('en-IN'),
      change: change(summary.attendance.inRange, summary.previous.attendance),
      against: previous,
    },
  ];

  const moneyFigures: Figure[] = canSeeMoney
    ? [
        {
          label: 'Collected',
          value: rupees(summary.money.collectedInRange),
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
          change: change(Number(summary.money.expensesInRange), Number(summary.previous.expenses)),
          against: previous,
          higherIsBetter: false,
        },
        {
          label: 'Net',
          value: rupees(summary.money.netInRange),
          change: null,
          against: previous,
          note: 'Collected less expenses',
          tone: Number(summary.money.netInRange) >= 0 ? 'good' : 'warn',
        },
        {
          label: 'Renewal rate',
          value:
            summary.retention.dueInRange === 0 ? '—' : `${summary.retention.renewalRate}%`,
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
    <div className="mx-auto max-w-5xl space-y-12 pb-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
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

        <label className="flex items-center gap-2 text-sm text-ink-muted">
          <span className="sr-only sm:not-sr-only">Showing</span>
          <select
            value={range}
            onChange={(event) => pick(event.target.value)}
            className="input w-auto py-1.5"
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
        <p className="rounded-card border border-line bg-surface px-5 py-3 text-base text-danger">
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

      <Figures figures={figures} busy={busy} />

      {canSeeMoney && <Figures figures={moneyFigures} busy={busy} />}

      <NeedsYou items={items} />

      {quickActions.length > 0 && (
        <nav aria-label="Quick actions">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {quickActions.map((action) => (
              <li key={action.href}>
                <Link
                  href={action.href}
                  className="flex h-full flex-col justify-center rounded-card border border-line bg-surface px-4 py-3.5 text-center transition-all hover:-translate-y-0.5 hover:border-accent hover:shadow-card"
                >
                  <span className="text-base font-semibold text-ink">{action.label}</span>
                  <span className="mt-0.5 text-sm text-ink-muted">{action.hint}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <TrendChart
        revenue={charts.revenue}
        attendance={charts.attendance}
        joins={charts.joins}
        canSeeMoney={canSeeMoney}
      />

      <CallList lists={callLists} canCollect={canCollect} gymName={gymName} />
    </div>
  );
}
