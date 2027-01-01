'use client';

import { useId, useState } from 'react';

/**
 * Twelve months of one figure, drawn by hand.
 *
 * This used to be a chart library, and the library cost 144 kB of
 * JavaScript on the one screen a gym owner opens every morning — the
 * dashboard was 251 kB against about 107 kB for every other page in the
 * app, and all of the difference was this chart. On a phone that is not a
 * download so much as a parse: a third of a second of a mid-range
 * Android's main thread before anything can be tapped, every visit.
 *
 * What it actually draws is one line, one fill under it and five gridlines,
 * which is a dozen lines of path arithmetic. So it does that instead, and
 * the dashboard ships the same JavaScript as the rest of the app.
 *
 * One chart you can switch, rather than three you cannot: three static
 * charts side by side ask the reader to compare shapes across three sets of
 * axes, which nobody does. The point of a trend is almost always "is this
 * going up", which is a question about one line at a time.
 */

export interface SeriesPoint {
  period: string;
  value: number;
}

type Key = 'revenue' | 'attendance' | 'joins';

const SERIES: Array<{ key: Key; label: string; money: boolean; noun: string }> = [
  { key: 'revenue', label: 'Collected', money: true, noun: 'collected' },
  { key: 'attendance', label: 'Visits', money: false, noun: 'visits' },
  { key: 'joins', label: 'New members', money: false, noun: 'joined' },
];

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

const compactRupees = (value: number): string => {
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(1)}Cr`;
  if (value >= 1e5) return `₹${(value / 1e5).toFixed(1)}L`;
  if (value >= 1000) return `₹${Math.round(value / 1000)}k`;
  return `₹${Math.round(value)}`;
};

/**
 * A rounded ceiling, so the top gridline is a number a person would say.
 *
 * ₹1,43,800 gives a top line of ₹1.5L rather than ₹1.438L, and the chart
 * reads as a measurement rather than as a readout.
 */
function niceCeiling(max: number): number {
  if (max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10]) {
    if (max <= step * magnitude) return step * magnitude;
  }
  return 10 * magnitude;
}

/**
 * A smooth path that cannot leave the data.
 *
 * Monotone cubic interpolation (Fritsch–Carlson), not plain Catmull-Rom.
 * The difference matters on exactly this chart: a Catmull-Rom curve between
 * a high December and a low January overshoots, so the line dipped below
 * the axis and the fill clipped flat at the top — a revenue chart that
 * draws money the gym never lost, and months that look higher than they
 * were. Monotone tangents are limited so the curve stays inside the
 * values it joins: between two points it can only go the way the data
 * goes.
 */
function smoothPath(points: Array<{ x: number; y: number }>): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0]!.x} ${points[0]!.y}`;

  // Secant slopes between neighbours.
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = points[i + 1]!.x - points[i]!.x;
    slope.push(dx === 0 ? 0 : (points[i + 1]!.y - points[i]!.y) / dx);
  }

  // Tangents: the average of the two neighbouring slopes, flattened
  // wherever the data turns, then limited so no segment can overshoot.
  const tangent: number[] = new Array(n).fill(0);
  tangent[0] = slope[0]!;
  tangent[n - 1] = slope[n - 2]!;
  for (let i = 1; i < n - 1; i += 1) {
    if (slope[i - 1]! * slope[i]! <= 0) tangent[i] = 0;
    else tangent[i] = (slope[i - 1]! + slope[i]!) / 2;
  }
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i]! / slope[i]!;
    const b = tangent[i + 1]! / slope[i]!;
    const magnitude = Math.hypot(a, b);
    if (magnitude > 3) {
      const scale = 3 / magnitude;
      tangent[i] = scale * a * slope[i]!;
      tangent[i + 1] = scale * b * slope[i]!;
    }
  }

  let d = `M ${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const h = points[i + 1]!.x - points[i]!.x;
    const c1x = points[i]!.x + h / 3;
    const c1y = points[i]!.y + (tangent[i]! * h) / 3;
    const c2x = points[i + 1]!.x - h / 3;
    const c2y = points[i + 1]!.y - (tangent[i + 1]! * h) / 3;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${points[i + 1]!.x.toFixed(2)} ${points[i + 1]!.y.toFixed(2)}`;
  }
  return d;
}

export function TrendChart({
  revenue,
  attendance,
  joins,
  canSeeMoney,
}: {
  revenue: SeriesPoint[];
  attendance: SeriesPoint[];
  joins: SeriesPoint[];
  canSeeMoney: boolean;
}) {
  const headingId = useId();
  const gradientId = useId();
  const available = SERIES.filter((s) => canSeeMoney || s.key !== 'revenue');
  const [active, setActive] = useState<Key>(available[0]!.key);
  const [hover, setHover] = useState<number | null>(null);

  const series = available.find((s) => s.key === active) ?? available[0]!;
  const data = { revenue, attendance, joins }[series.key];

  const everything = data.reduce((sum, point) => sum + point.value, 0);
  const peak = niceCeiling(Math.max(...data.map((p) => p.value), 0));

  // The drawing box, in its own units. Padded on the left for the axis
  // labels and at the top so the highest point is not clipped by its dot.
  const width = 100;
  const height = 42;
  const padLeft = 1;
  const padRight = 1;
  const usable = width - padLeft - padRight;

  const points = data.map((point, index) => ({
    x: padLeft + (data.length === 1 ? usable / 2 : (index / (data.length - 1)) * usable),
    y: height - (point.value / peak) * (height - 3) - 1,
    ...point,
  }));

  const line = smoothPath(points);
  const area = points.length > 0
    ? `${line} L ${points[points.length - 1]!.x} ${height} L ${points[0]!.x} ${height} Z`
    : '';

  const current = hover === null ? null : points[hover];
  const total = data.reduce((sum, p) => sum + p.value, 0);

  const format = (value: number) =>
    series.money ? `₹${Math.round(value).toLocaleString('en-IN')}` : value.toLocaleString('en-IN');

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight text-ink">
          Last twelve months
        </h2>

        <div
          role="group"
          aria-label="Which figure to chart"
          className="inline-flex w-full rounded-control border border-line bg-surface p-0.5 sm:w-auto"
        >
          {available.map((option) => {
            const on = option.key === series.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => {
                  setActive(option.key);
                  setHover(null);
                }}
                aria-pressed={on}
                className={`min-h-11 flex-1 rounded-[6px] px-3 text-sm font-medium transition-colors sm:min-h-0 sm:flex-none sm:py-1.5 ${
                  on
                    ? 'bg-ink text-surface'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink active:bg-surface-muted'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {everything === 0 ? (
        <p className="py-14 text-center text-base text-ink-muted">
          Nothing to chart yet — {series.noun} will appear here as the months go by.
        </p>
      ) : (
        <>
          <div className="flex gap-2">
            {/* The scale, outside the drawing box so it never squashes it. */}
            <div
              className="flex w-11 shrink-0 flex-col justify-between py-0.5 text-right text-[11px] tabular-nums text-ink-subtle sm:w-14"
              aria-hidden
            >
              {[1, 0.75, 0.5, 0.25, 0].map((fraction) => (
                <span key={fraction}>
                  {series.money
                    ? compactRupees(peak * fraction)
                    : Math.round(peak * fraction).toLocaleString('en-IN')}
                </span>
              ))}
            </div>

            <div className="min-w-0 flex-1">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-44 w-full sm:h-52"
                preserveAspectRatio="none"
                role="img"
                aria-label={`${series.label} by month. ${format(total)} over ${data.length} months.`}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" className="text-accent" stopColor="currentColor" stopOpacity="0.18" />
                    <stop offset="100%" className="text-accent" stopColor="currentColor" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
                  <line
                    key={fraction}
                    x1="0"
                    x2={width}
                    y1={height - fraction * (height - 3) - 1}
                    y2={height - fraction * (height - 3) - 1}
                    stroke="rgb(var(--line))"
                    strokeWidth="0.3"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}

                <path d={area} fill={`url(#${gradientId})`} />
                <path
                  d={line}
                  fill="none"
                  /*
                   * pathLength="1" makes the dash units a fraction of the
                   * line rather than user units. With a fixed dash length
                   * the draw-in animation silently broke the chart: a
                   * twelve-month line with two steep peaks is longer than
                   * the dash, so the far half of it simply was not drawn.
                   */
                  pathLength={1}
                  className="stroke-accent motion-safe:animate-[draw_700ms_ease-out]"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />

                {current && (
                  <>
                    <line
                      x1={current.x}
                      x2={current.x}
                      y1="0"
                      y2={height}
                      stroke="rgb(var(--ink-subtle))"
                      strokeWidth="0.3"
                      strokeDasharray="1 1"
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle
                      cx={current.x}
                      cy={current.y}
                      r="1.1"
                      className="fill-accent"
                      stroke="rgb(var(--surface))"
                      strokeWidth="0.6"
                    />
                  </>
                )}

                {/* One hit column per month, on top of the drawing. */}
                {points.map((point, index) => (
                  <rect
                    key={point.period}
                    x={padLeft + (index - 0.5) * (usable / Math.max(points.length - 1, 1))}
                    y="0"
                    width={usable / Math.max(points.length - 1, 1)}
                    height={height}
                    fill="transparent"
                    tabIndex={0}
                    role="button"
                    aria-label={`${monthLong(point.period)}: ${format(point.value)}`}
                    onMouseEnter={() => setHover(index)}
                    onMouseLeave={() => setHover((c) => (c === index ? null : c))}
                    onFocus={() => setHover(index)}
                    onBlur={() => setHover((c) => (c === index ? null : c))}
                    className="outline-none focus-visible:fill-ink/5"
                  />
                ))}
              </svg>

              <div
                className="mt-1 grid text-center text-[11px] text-ink-subtle"
                style={{ gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))` }}
                aria-hidden
              >
                {data.map((point, index) => (
                  <span key={point.period} className="truncate">
                    {/* Every other month on a phone; all twelve would
                        overlap into a grey smear. */}
                    <span className={index % 2 === 0 ? '' : 'hidden sm:inline'}>
                      {monthShort(point.period)}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* The figure in words, for the month under the pointer or the
              whole period when there is none. A panel rather than a
              floating tooltip, because a phone has no hover. */}
          <div className="rounded-control bg-surface-muted px-3.5 py-2.5">
            <p className="text-sm font-medium text-ink">
              {current ? monthLong(current.period) : `All ${data.length} months`}
            </p>
            <p className="mt-0.5 text-base text-ink-muted">
              <span className="font-semibold text-ink">
                {format(current ? current.value : total)}
              </span>{' '}
              {series.noun}
            </p>
          </div>
        </>
      )}
    </section>
  );
}
