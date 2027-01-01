'use client';

import Link from 'next/link';
import { useId, useState } from 'react';

/**
 * Joined against ran out, month by month.
 *
 * The one chart a gym owner actually needs and almost never has. New
 * members alone flatter a gym: forty joined in March reads like growth
 * until you notice thirty-eight memberships ended the same month. Putting
 * the two on one baseline answers the real question — is this gym getting
 * bigger — in one glance.
 *
 * **Why up and down rather than two colours.** Joins rise from the
 * baseline, expiries hang below it. Position carries the meaning, which
 * matters because the obvious colouring — green for joins, red for
 * expiries — is the single worst pair for colour blindness: those two reds
 * and greens sit 29 apart in OKLab to normal vision and 5.8 apart under
 * deuteranopia, well under the 8 needed to tell them apart. The teal and
 * amber used here clear it (16.3 and 11.5 under the two common kinds), and
 * the up/down position means the chart still reads with no colour at all.
 *
 * Drawn as plain SVG rather than pulled through a chart library: this is
 * two rows of rectangles, and the library's column chart brings its own
 * axis model, its own tooltip and forty kilobytes for the privilege.
 */

export interface SeriesPoint {
  period: string;
  value: number;
}

const monthShort = (period: string): string => {
  const date = new Date(`${period}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return period;
  return new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(date);
};

const monthLong = (period: string): string => {
  const date = new Date(`${period}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return period;
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
};

export function GrowthChart({
  joins,
  expiries,
}: {
  joins: SeriesPoint[];
  expiries: SeriesPoint[];
}) {
  const headingId = useId();
  const [hover, setHover] = useState<number | null>(null);

  const months = joins.map((point, index) => ({
    period: point.period,
    joined: point.value,
    expired: expiries[index]?.value ?? 0,
  }));

  const peak = Math.max(1, ...months.map((m) => Math.max(m.joined, m.expired)));
  const everything = months.reduce((sum, m) => sum + m.joined + m.expired, 0);

  const totals = months.reduce(
    (sum, m) => ({ joined: sum.joined + m.joined, expired: sum.expired + m.expired }),
    { joined: 0, expired: 0 },
  );
  const net = totals.joined - totals.expired;

  // Geometry. One grid, both halves, so the two series share a scale.
  const width = 100;
  const half = 34;
  const gap = 3;
  const slot = width / Math.max(months.length, 1);
  const barWidth = Math.max(2.2, Math.min(9, slot * 0.46));

  const active = hover === null ? null : months[hover];

  return (
    <section aria-labelledby={headingId} className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-lg font-semibold tracking-tight text-ink">
            Joined against ran out
          </h2>
          <p className="mt-0.5 text-base text-ink-muted">
            {months.length} months. New members above the line, memberships that ended below it.
          </p>
        </div>

        <div className="text-right">
          <p
            className={`text-2xl font-semibold tabular-nums ${
              net > 0 ? 'text-teal-700 dark:text-teal-300' : net < 0 ? 'text-amber-700 dark:text-amber-300' : 'text-ink'
            }`}
          >
            {net > 0 ? '+' : ''}
            {net.toLocaleString('en-IN')}
          </p>
          <p className="text-sm text-ink-muted">net over the period</p>
        </div>
      </div>

      {everything === 0 ? (
        <p className="py-14 text-center text-base text-ink-muted">
          Nothing to chart yet. Joins and expiries appear here as the months go by.
        </p>
      ) : (
        <>
          <div className="mt-4">
            <svg
              viewBox={`0 0 ${width} ${half * 2 + gap * 2 + 8}`}
              className="h-52 w-full sm:h-60"
              role="img"
              aria-label={`New members and expiries by month. ${totals.joined} joined, ${totals.expired} memberships ended.`}
              preserveAspectRatio="none"
            >
              {/* The baseline both series hang off. */}
              <line
                x1="0"
                x2={width}
                y1={half + gap}
                y2={half + gap}
                stroke="rgb(var(--line))"
                strokeWidth="0.4"
                vectorEffect="non-scaling-stroke"
              />

              {months.map((month, index) => {
                const centre = slot * index + slot / 2;
                const x = centre - barWidth / 2;
                const up = (month.joined / peak) * half;
                const down = (month.expired / peak) * half;
                const on = hover === index;

                return (
                  <g key={month.period}>
                    {month.joined > 0 && (
                      <rect
                        x={x}
                        y={half + gap - up}
                        width={barWidth}
                        height={up}
                        rx="0.8"
                        className={`fill-teal-700 transition-opacity dark:fill-teal-400 ${
                          hover === null || on ? 'opacity-100' : 'opacity-40'
                        }`}
                      />
                    )}
                    {month.expired > 0 && (
                      <rect
                        x={x}
                        y={half + gap}
                        width={barWidth}
                        height={down}
                        rx="0.8"
                        className={`fill-amber-600 transition-opacity dark:fill-amber-400 ${
                          hover === null || on ? 'opacity-100' : 'opacity-40'
                        }`}
                      />
                    )}
                    {/*
                      The hit target comes last so it sits ON TOP of the
                      bars. Drawn first, the bar itself intercepted the
                      pointer and the tallest columns — the ones worth
                      asking about — were the ones that did not respond.
                    */}
                    <rect
                      x={slot * index}
                      y="0"
                      width={slot}
                      height={half * 2 + gap * 2}
                      fill="transparent"
                      onMouseEnter={() => setHover(index)}
                      onMouseLeave={() => setHover((current) => (current === index ? null : current))}
                      onFocus={() => setHover(index)}
                      onBlur={() => setHover((current) => (current === index ? null : current))}
                      tabIndex={0}
                      role="button"
                      aria-label={`${monthLong(month.period)}: ${month.joined} joined, ${month.expired} ended`}
                      className="outline-none focus-visible:fill-ink/5"
                    />
                  </g>
                );
              })}
            </svg>

            <div
              className="mt-1 grid text-center text-[11px] text-ink-subtle"
              style={{ gridTemplateColumns: `repeat(${Math.max(months.length, 1)}, minmax(0, 1fr))` }}
              aria-hidden
            >
              {months.map((month) => (
                <span key={month.period} className="truncate">
                  {monthShort(month.period)}
                </span>
              ))}
            </div>
          </div>

          {/* The figures in words, for the month under the pointer or the
              whole period when there is none. Not a floating tooltip: on a
              phone there is no hover, and a panel that is always there
              beats one that needs a finger held still. */}
          <div className="mt-3 rounded-control bg-surface-muted px-3.5 py-2.5">
            <p className="text-sm font-medium text-ink">
              {active ? monthLong(active.period) : `All ${months.length} months`}
            </p>
            <p className="mt-0.5 text-base text-ink-muted">
              <span className="font-semibold text-teal-700 dark:text-teal-300">
                {(active ? active.joined : totals.joined).toLocaleString('en-IN')} joined
              </span>
              {' · '}
              <span className="font-semibold text-amber-700 dark:text-amber-300">
                {(active ? active.expired : totals.expired).toLocaleString('en-IN')} ended
              </span>
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-teal-700 dark:bg-teal-400" aria-hidden />
              Joined
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-amber-600 dark:bg-amber-400" aria-hidden />
              Ran out
            </span>
            <Link href="/memberships" className="ml-auto font-medium text-accent hover:underline">
              Memberships
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
