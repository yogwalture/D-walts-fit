'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

/**
 * The charts on the insights page.
 *
 * Bars rather than lines throughout. A line implies that the points between
 * the months mean something, and "renewal rate in April" is a single figure
 * about a finished month, not a reading off a curve. Weekday and hour are
 * categories and could not be a line at all.
 *
 * One measure per axis. A revenue line and a member-count line share no
 * units, and putting them on two scales in one frame lets the eye read a
 * crossing point that does not exist.
 */

const AXIS = { fontSize: 12, fill: 'rgb(var(--ink-muted))' } as const;

/** Soft, so the bars sit in front of it rather than on top of a cage. */
const GRID = 'rgb(var(--line))';

function Frame({ height, children }: { height: number; children: React.ReactElement }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

/**
 * The legend, drawn here rather than by the chart library.
 *
 * The bars take their colour from a Tailwind class, because the accent is a
 * CSS variable the gym chooses and a fixed hex would ignore it. The library
 * reads its legend swatch off the `fill` prop instead, which is unset -- so
 * the chart was correct and its key was two black squares.
 */
function SeriesKey({ series }: { series: Array<{ label: string; className: string }> }) {
  return (
    <ul className="mt-1 flex flex-wrap justify-center gap-4">
      {series.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5 text-sm text-ink-muted">
          <span className={`h-2.5 w-2.5 rounded-sm ${item.className}`} aria-hidden="true" />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

const tooltipStyle = {
  contentStyle: {
    background: 'rgb(var(--surface))',
    border: '1px solid rgb(var(--line))',
    borderRadius: 10,
    fontSize: 13,
    color: 'rgb(var(--ink))',
  },
  labelStyle: { color: 'rgb(var(--ink))', fontWeight: 600 },
  cursor: { fill: 'rgb(var(--accent) / 0.06)' },
} as const;

const monthLabel = (period: unknown): string => {
  const date = new Date(`${String(period)}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(period ?? '');
  return new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(date);
};

/**
 * A rate per month, where a month with nothing to measure is left out.
 *
 * A month in which no membership expired has no renewal rate. Plotting it as
 * zero says the gym lost everyone that month, which is the opposite of what
 * happened, so those months carry no bar and the axis simply skips them.
 */
export function RateBars({
  data,
  measured,
}: {
  data: Array<{ period: string; rate: number | null }>;
  measured: string;
}) {
  const plotted = data.filter((row) => row.rate !== null);

  if (plotted.length === 0) {
    return (
      <p className="px-5 py-6 text-base text-ink-muted">
        Nothing has {measured} yet, so there is no rate to show.
      </p>
    );
  }

  return (
    <Frame height={200}>
      <BarChart data={plotted} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
        <XAxis
          dataKey="period"
          tickFormatter={monthLabel}
          tickLine={false}
          axisLine={false}
          tick={AXIS}
        />
        <YAxis
          tickFormatter={(value) => `${value}%`}
          domain={[0, 100]}
          tickLine={false}
          axisLine={false}
          tick={AXIS}
          width={52}
        />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(period) => monthLabel(period)}
          formatter={(value: unknown) => [`${Number(value)}%`, 'Rate']}
        />
        <Bar dataKey="rate" className="fill-accent" radius={[4, 4, 0, 0]} maxBarSize={44} />
      </BarChart>
    </Frame>
  );
}

/**
 * Joined against still-with-us, per cohort.
 *
 * Two bars side by side rather than one stacked: the question is "how much
 * of that bar is left", and a stack makes the remainder a length you have
 * to subtract by eye.
 */
export function CohortBars({
  data,
}: {
  data: Array<{ period: string; joined: number; stillActive: number }>;
}) {
  if (data.every((row) => row.joined === 0)) {
    return (
      <p className="px-5 py-6 text-base text-ink-muted">
        Nobody has joined in this period yet.
      </p>
    );
  }

  return (
    <Frame height={220}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
        <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
        <XAxis
          dataKey="period"
          tickFormatter={monthLabel}
          tickLine={false}
          axisLine={false}
          tick={AXIS}
        />
        <YAxis tickLine={false} axisLine={false} tick={AXIS} allowDecimals={false} width={44} />
        <Tooltip {...tooltipStyle} labelFormatter={(period) => monthLabel(period)} />
        <Bar
          dataKey="joined"
          name="Joined"
          className="fill-accent/35"
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
        />
        <Bar
          dataKey="stillActive"
          name="Still with us"
          className="fill-accent"
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
        />
      </BarChart>
    </Frame>
  );
}

/** The key for the two bars above, drawn in the gym's own accent. */
export function CohortKey() {
  return (
    <SeriesKey
      series={[
        { label: 'Joined', className: 'bg-accent/35' },
        { label: 'Still with us', className: 'bg-accent' },
      ]}
    />
  );
}

/**
 * Visits by category — weekday or hour.
 *
 * The busiest bar is drawn solid and the rest at a third, so the answer to
 * "when do I need another person at the desk" is visible without reading a
 * single number. That is a highlight of the data's own maximum, not a
 * colour scale: there is one measure here and it needs one hue.
 */
export function VisitBars({
  data,
  height = 180,
}: {
  /**
   * `key` identifies the bar and must be unique; `label` is only what the
   * axis prints, and may be blank to thin a crowded axis. They were one
   * field, which meant twenty-four hours shared four labels and the chart
   * had four categories where it should have had twenty-four.
   */
  data: Array<{ key: string; label: string; visits: number }>;
  height?: number;
}) {
  const peak = Math.max(...data.map((row) => row.visits), 0);

  if (peak === 0) {
    return (
      <p className="px-5 py-6 text-base text-ink-muted">
        No check-ins recorded in this period.
      </p>
    );
  }

  return (
    <Frame height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
        <XAxis
          dataKey="key"
          tickFormatter={(key) => data.find((row) => row.key === key)?.label ?? ''}
          tickLine={false}
          axisLine={false}
          tick={AXIS}
          interval={0}
        />
        <YAxis tickLine={false} axisLine={false} tick={AXIS} allowDecimals={false} width={44} />
        <Tooltip
          {...tooltipStyle}
          labelFormatter={(key) => data.find((row) => row.key === key)?.key ?? ''}
          formatter={(value: unknown) => [`${Number(value)} visits`, 'Check-ins']}
        />
        <Bar dataKey="visits" radius={[4, 4, 0, 0]} maxBarSize={40}>
          {data.map((row) => (
            <Cell
              key={row.key}
              className={row.visits === peak ? 'fill-accent' : 'fill-accent/35'}
            />
          ))}
        </Bar>
      </BarChart>
    </Frame>
  );
}
