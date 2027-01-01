'use client';

import type { DashboardSummary } from '@gym/core';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Figures, type Figure } from './figures';
import { NeedsYou, type Item } from './needs-you';
import { TrendChart, type SeriesPoint } from './trend-chart';
import { CallList, type ListKey, type Row } from './call-list';
import { ModuleGrid, type ModuleSection } from './module-grid';
import { GrowthChart } from './growth-chart';
import { MixCharts, type MixRow } from './mix-charts';
import { BannerStrip, type DashboardBanner } from './banner-strip';
import { PhoneHero, type HeroStat } from './phone-hero';
import { NavIcon } from '@/components/nav-icons';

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

/**
 * Exactly what the service returns, rather than a copy of the fields this
 * screen happens to use today.
 *
 * It was a hand-written subset, and the two drifted the moment the summary
 * grew: the server was sending figures this file's own type insisted did
 * not exist. Type-only, so no server code reaches the browser bundle.
 */
export type Summary = DashboardSummary;

export interface Charts {
  revenue: SeriesPoint[];
  attendance: SeriesPoint[];
  joins: SeriesPoint[];
  expiries: SeriesPoint[];
  planMix: MixRow[];
  collectionByMethod: MixRow[];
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
  canSeeInsights,
  quickActions,
  moduleSections,
  banners,
}: {
  initial: { range: string; summary: Summary; charts: Charts; lists: Lists };
  greeting: string;
  firstName: string;
  gymName: string;
  canSeeMoney: boolean;
  canCollect: boolean;
  canSeeLeads: boolean;
  canSeeInsights: boolean;
  quickActions: Array<{ href: string; icon: string; label: string; hint: string }>;
  moduleSections: ModuleSection[];
  banners: DashboardBanner[];
}) {
  const [range, setRange] = useState(initial.range);
  const [summary, setSummary] = useState(initial.summary);
  const [charts, setCharts] = useState(initial.charts);
  const [lists, setLists] = useState(initial.lists);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Phone only: whether the navigation grid and the softer figures show. */
  const [showAll, setShowAll] = useState(false);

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
          fetch('/api/v1/dashboard/charts?months=12').then((r) => r.json()),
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

  const n = (value: number): string => value.toLocaleString('en-IN');

  /*
   * Today, whatever range is selected above.
   *
   * These four answer "how is today going", which is the question an owner
   * opens the app to ask. They deliberately ignore the range picker: a
   * figure labelled "In today" that changes when you select last month is
   * a figure nobody can trust.
   */
  const todayFigures: Figure[] = [
    {
      label: 'In today',
      icon: 'checkin',
      scope: 'Today',
      value: n(summary.attendance.today),
      href: '/attendance/today',
      change: null,
      against: previous,
      note: `${summary.attendance.averagePerDay} a day over ${summary.range.label}`,
      size: 'lead',
    },
    {
      label: 'Joined today',
      icon: 'members',
      scope: 'Today',
      value: n(summary.members.joinedToday),
      href: '/members',
      change: null,
      against: previous,
      note: `${n(summary.members.newInRange)} over ${summary.range.label}`,
    },
    {
      label: 'Renewed today',
      icon: 'subscriptions',
      scope: 'Today',
      value: n(summary.retention.renewedToday),
      href: '/memberships/subscriptions',
      change: null,
      against: previous,
      note: `${n(summary.retention.renewedInRange)} over ${summary.range.label}`,
    },
    ...(canSeeMoney
      ? [
          {
            label: 'Collected today',
      icon: 'payments',
      scope: 'Today',
            value: rupees(summary.money.collectedToday),
            href: '/finance/payments',
            change: null,
            against: previous,
            note: 'What is in the till',
            tone: 'good' as const,
            size: 'lead' as const,
          },
        ]
      : []),
  ];

  /*
   * People worth a message today.
   *
   * Grouped because they are one job, not four: somebody sits down with the
   * phone and works through them. Scattered across a wall of tiles sorted by
   * subject — members here, money there — that job never looks like a job,
   * which is why these are the numbers gyms say they never get round to.
   */
  const reachFigures: Figure[] = [
    {
      label: 'Birthdays',
      icon: 'members',
      scope: 'Today',
      value: n(summary.members.birthdaysToday),
      href: '/members?filter=birthday',
      change: null,
      against: previous,
      note: 'Today',
      tone: summary.members.birthdaysToday > 0 ? 'good' : 'default',
    },
    {
      label: 'Anniversaries',
      icon: 'members',
      scope: 'Today',
      value: n(summary.members.anniversariesToday),
      href: '/members?filter=anniversary',
      change: null,
      against: previous,
      note: 'Years since joining',
    },
    {
      label: 'Follow-ups',
      icon: 'enquiries',
      scope: 'Today',
      value: n(summary.leads.followUpsToday),
      href: '/crm/leads?filter=today',
      change: null,
      against: previous,
      note: 'Enquiries due today',
      tone: summary.leads.followUpsToday > 0 ? 'warn' : 'default',
    },
    {
      label: 'Just lapsed',
      icon: 'subscriptions',
      scope: '7 days',
      value: n(summary.members.expiredLast7Days),
      href: '/members?filter=lapsed',
      change: null,
      against: previous,
      note: 'In the last seven days',
      tone: summary.members.expiredLast7Days > 0 ? 'warn' : 'default',
    },
    {
      // The dashboard counted follow-ups due today and never said how many
      // enquiries were open at all, which is the figure that says whether
      // there is anything to follow up on next week.
      label: 'Open enquiries',
      icon: 'enquiries',
      scope: 'Open',
      value: n(summary.leads.open),
      href: '/crm/leads?filter=open',
      change: null,
      against: previous,
      note: 'Not yet decided',
    },
    {
      label: 'Owed by',
      icon: 'invoices',
      scope: 'Due',
      value: n(summary.members.owing),
      href: '/members?filter=unpaid',
      change: null,
      against: previous,
      note:
        summary.members.owing === 1 ? 'member who owes money' : 'members who owe money',
      tone: summary.members.owing > 0 ? 'warn' : 'default',
    },
  ];

  const figures: Figure[] = [
    {
      label: 'Active members',
      icon: 'members',
      scope: 'Live',
      value: n(summary.members.active),
      href: '/members?filter=active',
      change: null,
      against: previous,
      note:
        summary.members.total > 0
          ? `${Math.round((summary.members.active / summary.members.total) * 100)}% of everyone on the books`
          : 'Nobody on the books yet',
      size: 'lead',
    },
    {
      label: 'On the books',
      icon: 'members',
      scope: 'Total',
      value: n(summary.members.total),
      href: '/members',
      change: null,
      against: previous,
      note: 'Everyone ever registered',
    },
    {
      label: 'Lapsed',
      icon: 'subscriptions',
      scope: 'Expired',
      value: n(summary.members.expired),
      href: '/members?filter=expired',
      change: null,
      against: previous,
      // Everyone whose membership has run out, not only the recent ones --
      // "Just lapsed" above counts the last seven days, which is the window
      // where a call still works. This is the whole backlog, which is a
      // different question: how much of the gym has quietly drifted off.
      note: 'Membership run out',
      tone: summary.members.expired > 0 ? 'warn' : 'default',
    },
    {
      label: 'Expiring',
      icon: 'subscriptions',
      scope: '1-7 days',
      value: n(summary.members.expiringIn7Days),
      href: '/members?filter=expiring',
      change: null,
      against: previous,
      note: 'Within seven days',
      tone: summary.members.expiringIn7Days > 0 ? 'warn' : 'default',
    },
    {
      label: 'On trial',
      icon: 'plans',
      scope: 'Demo',
      value: n(summary.memberships.demosActive),
      href: '/members?filter=demo',
      change: null,
      against: previous,
      note: 'Free trials running',
    },
    {
      label: 'Visits',
      icon: 'attendance',
      scope: summary.range.label,
      value: n(summary.attendance.inRange),
      href: `/reports?${period}`,
      change: change(summary.attendance.inRange, summary.previous.attendance),
      against: previous,
    },
  ];

  const moneyFigures: Figure[] = canSeeMoney
    ? [
        {
          label: 'Collected',
      icon: 'payments',
      scope: summary.range.label,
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
      icon: 'expenses',
      scope: summary.range.label,
          value: rupees(summary.money.expensesInRange),
          href: '/finance/expenses',
          change: change(Number(summary.money.expensesInRange), Number(summary.previous.expenses)),
          against: previous,
          higherIsBetter: false,
        },
        {
          label: 'Net',
      icon: 'reports',
      scope: summary.range.label,
          value: rupees(summary.money.netInRange),
          href: `/reports?${period}`,
          change: null,
          against: previous,
          note: 'Collected less expenses',
          tone: Number(summary.money.netInRange) >= 0 ? 'good' : 'warn',
        },
        {
          label: 'Renewal rate',
      icon: 'subscriptions',
      scope: summary.range.label,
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

  /*
   * The phone's first screen.
   *
   * Drawn from the same summary as every band below, so there is no second
   * source of truth to drift — only a different order for a different
   * screen. Money is dropped for a role that may not see it, leaving three,
   * which the grid handles.
   */
  const heroStats: HeroStat[] = [
    {
      label: 'Live members',
      value: n(summary.members.active),
      href: '/members',
      icon: 'members',
    },
    {
      label: 'Expiring',
      value: n(summary.members.expiringIn7Days),
      href: '/memberships/subscriptions?filter=expiring',
      icon: 'subscriptions',
      urgent: summary.members.expiringIn7Days > 0,
    },
    ...(canSeeMoney
      ? [
          {
            label: 'Owed to you',
            value: rupees(summary.money.outstanding),
            href: '/finance/invoices?status=unpaid',
            icon: 'invoices',
            urgent: Number(summary.money.outstanding) > 0,
          },
        ]
      : []),
    {
      label: 'In today',
      value: n(summary.attendance.today),
      href: '/attendance/today',
      icon: 'checkin',
    },
  ];

  /*
   * The books, for all time.
   *
   * Kept apart from the figures above because they answer a different
   * question. Everything else on this screen moves with the range picker;
   * these three do not move at all, and putting them in the same row as
   * "Collected" would invite reading one as a subset of the other.
   */
  const ledgerFigures: Figure[] = canSeeMoney
    ? [
        {
          label: 'Total collected',
      icon: 'payments',
      scope: 'All time',
          value: rupees(summary.money.collectedEver),
          href: '/finance/payments',
          change: null,
          against: previous,
          note: 'Every payment ever taken',
          tone: 'good',
        },
        {
          label: 'Total spent',
      icon: 'expenses',
      scope: 'All time',
          value: rupees(summary.money.expensesEver),
          href: '/finance/expenses',
          change: null,
          against: previous,
          note: 'Every expense ever recorded',
          higherIsBetter: false,
        },
        {
          label: 'Balance',
      icon: 'reports',
      scope: 'All time',
          value: rupees(summary.money.balance),
          href: `/reports?${period}`,
          change: null,
          against: previous,
          note: 'Collected less spent',
          tone: Number(summary.money.balance) >= 0 ? 'good' : 'warn',
          size: 'lead',
        },
        {
          label: 'Owed to you',
          value: rupees(summary.money.outstanding),
          href: '/members?filter=unpaid',
          change: null,
          against: previous,
          note:
            summary.members.owing === 0
              ? 'Nobody owes anything'
              : `${n(summary.members.owing)} ${summary.members.owing === 1 ? 'member' : 'members'}`,
          tone: Number(summary.money.outstanding) > 0 ? 'warn' : 'default',
          higherIsBetter: false,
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
    <div className="mx-auto flex max-w-5xl flex-col gap-7 pb-4 lg:gap-12">
      {/*
        Twelve blocks at gap-12 is thirty-six rem of deliberate whitespace.
        On a laptop that is the rhythm of the page; on a phone it was most
        of a screen's worth of scrolling spent on nothing, so the phone gets
        a tighter one.
      */}
      <header className="order-1 flex flex-wrap items-end justify-between gap-3 lg:gap-4">
        <div className="min-w-0">
          {/*
            One line on a phone. "Good afternoon, Yogeshwar" at 1.75rem
            wrapped to two lines and took a third of the first screen —
            a greeting is not worth a third of the screen.
          */}
          <h1 className="truncate text-xl font-semibold tracking-tight text-ink sm:text-3xl">
            {greeting}, {firstName}
          </h1>
          <p className="mt-0.5 text-sm text-ink-muted lg:mt-1 lg:text-base">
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
            className="input min-h-11 w-auto py-1.5 sm:min-h-0"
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

      {/*
        Two views of the same gym, one tap apart.
 
        Insights already existed as its own screen and nothing on the
        dashboard pointed at it, so it may as well not have. A pair of tabs
        says there are two views and which one you are on — the dashboard
        answers "what is happening today", insights answers "what is
        happening over months", and an owner moves between them constantly.
      */}
      {canSeeInsights && (
        <nav aria-label="Dashboard views" className="order-2 lg:order-1">
          <div className="inline-flex w-full rounded-control border border-line bg-surface p-0.5 sm:w-auto">
            <span
              aria-current="page"
              className="flex-1 rounded-[6px] bg-ink px-4 py-2 text-center text-sm font-medium text-surface sm:flex-none"
            >
              Dashboard
            </span>
            <Link
              href="/insights"
              className="lift flex-1 rounded-[6px] px-4 py-2 text-center text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink sm:flex-none"
            >
              Insights
            </Link>
          </div>
        </nav>
      )}

      <PhoneHero stats={heroStats} />

      <BannerStrip banners={banners} />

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

      <div className="rise order-7 lg:order-3" style={{ animationDelay: '120ms' }}>
        <Section title="Today" href="/attendance/today" />
        <Figures figures={todayFigures} busy={busy} />
      </div>

      <div className="rise order-4 lg:order-4" style={{ animationDelay: '60ms' }}>
        <Section title="Needs you today" />
        <NeedsYou items={items} />
      </div>

      <div className="rise order-8 lg:order-7" style={{ animationDelay: '160ms' }}>
        <Section title="Members" href="/members" />
        <Figures figures={figures} busy={busy} columns={3} />
      </div>

      {canSeeMoney && (
        <div className="rise order-9 lg:order-8" style={{ animationDelay: '200ms' }}>
          <Section title="Money" href={`/reports?${period}`} />
          <Figures figures={moneyFigures} busy={busy} />

          <p className="mb-2 mt-5 text-sm font-semibold uppercase tracking-wide text-ink-subtle">
            All time
          </p>
          <Figures figures={ledgerFigures} busy={busy} />
        </div>
      )}

      {quickActions.length > 0 && (
        <nav aria-label="Quick actions" className="order-12 lg:order-9">
          <ul className="grid grid-cols-4 gap-2 sm:gap-3">
            {quickActions.map((action) => (
              <li key={action.href}>
                <Link
                  href={action.href}
                  className="lift flex h-full flex-col items-center gap-1.5 rounded-card border border-line bg-surface px-2 py-3 text-center hover:border-accent hover:shadow-raised active:border-accent sm:min-h-[4.5rem] sm:flex-row sm:gap-3 sm:px-4 sm:py-3.5 sm:text-left"
                >
                  {/* The same square the module tiles use, so the row reads
                      as part of the same screen rather than four leftover
                      boxes under a grid of proper tiles. */}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-accent text-accent-ink">
                    <NavIcon name={action.icon} />
                  </span>
                  {/* Wrapping, not truncating. Adding the icon took enough
                      width that on a 390px phone these clipped to "Today's
                      mo…" and "What is in th…", which is worse than two
                      lines. The tile has the height to spare. */}
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold leading-tight text-ink sm:text-base">
                      {action.label}
                    </span>
                    {/* The hint explains the tile on a laptop. On a phone
                        four of them wrapped to three lines each and turned
                        a shortcut row into half a screen. */}
                    <span className="mt-0.5 hidden text-sm leading-tight text-ink-muted sm:block">
                      {action.hint}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {/*
        Everything else, folded away on a phone.
 
        The module grid is navigation, and a phone already has the bottom
        bar and More for that — twenty-odd tiles were four screens of
        scrolling between the owner and their own charts. On a laptop the
        sidebar is on screen and these read as the band between the numbers
        and the detail, so there they stay open and in their old place.
      */}
      <div className="order-last lg:order-5">
        <button
          type="button"
          onClick={() => setShowAll((current) => !current)}
          aria-expanded={showAll}
          className="mb-3 flex w-full items-center justify-between rounded-card border border-line bg-surface px-4 py-3 text-base font-medium text-ink active:bg-canvas lg:hidden"
        >
          {showAll ? 'Hide the rest' : 'Everything in your gym'}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className={`h-4 w-4 text-ink-subtle transition-transform ${showAll ? 'rotate-180' : ''}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <div className={`${showAll ? 'block' : 'hidden'} space-y-10 lg:block lg:space-y-0`}>
          <div>
            <Section title="Everything in your gym" />
            <ModuleGrid sections={moduleSections} />
          </div>

          <div className="lg:mt-12">
            <Section title="Worth a message" href="/members" />
            {/* Three across, not four: six figures in a four-column grid
                leave two stranded on a second row, which reads as a layout
                that ran out rather than one that was laid out. */}
            <Figures figures={reachFigures} busy={busy} columns={3} />
          </div>
        </div>
      </div>

      <div className="rise card order-6 p-5 lg:order-10" style={{ animationDelay: '100ms' }}>
        <TrendChart
          revenue={charts.revenue}
          attendance={charts.attendance}
          joins={charts.joins}
          canSeeMoney={canSeeMoney}
        />
      </div>

      {/*
        Growth, then the two splits. In this order because they answer
        progressively narrower questions: is the gym growing, who is on
        what, and where the money came from.
      */}
      <div className="rise order-5 lg:order-11" style={{ animationDelay: '80ms' }}>
        <GrowthChart joins={charts.joins} expiries={charts.expiries} />
      </div>

      <div className="rise order-10 lg:order-12" style={{ animationDelay: '140ms' }}>
        <MixCharts
          planMix={charts.planMix}
          collectionByMethod={charts.collectionByMethod}
          canSeeMoney={canSeeMoney}
        />
      </div>

      {/* order-last, not order-13: Tailwind's scale stops at 12, so an
          order-13 is not a class at all — it falls back to 0 and the call
          list jumps above the greeting. */}
      <div className="order-11 lg:order-last">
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
