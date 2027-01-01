'use client';

import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

/**
 * One chart you can switch, rather than three you cannot.
 *
 * Three static charts side by side ask the reader to compare shapes across
 * three sets of axes, which nobody does. One chart with three series in it,
 * switched by a tap, puts them on the same ground — and the point of a
 * trend is almost always "is this going up", which is a question about one
 * line at a time.
 */

export interface SeriesPoint {
  period: string;
  value: number;
}

type Key = 'revenue' | 'attendance' | 'joins';

const SERIES: Array<{
  key: Key;
  label: string;
  colour: string;
  money: boolean;
  noun: string;
}> = [
  { key: 'revenue', label: 'Collected', colour: '#16a34a', money: true, noun: 'collected' },
  { key: 'attendance', label: 'Visits', colour: '#0891b2', money: false, noun: 'visits' },
  { key: 'joins', label: 'New members', colour: '#7c3aed', money: false, noun: 'joined' },
];

const monthLabel = (period: unknown): string => {
  const date = new Date(`${String(period)}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(period ?? '');
  return new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(date);
};

const longMonth = (period: unknown): string => {
  const date = new Date(`${String(period)}-01T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return String(period ?? '');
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
  return `₹${value}`;
};

const asNumber = (value: unknown): number => {
  const first = Array.isArray(value) ? value[0] : value;
  const parsed = Number(first);
  return Number.isFinite(parsed) ? parsed : 0;
};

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
  const available = SERIES.filter((s) => canSeeMoney || s.key !== 'revenue');
  const [active, setActive] = useState<Key>(available[0]!.key);

  const series = available.find((s) => s.key === active) ?? available[0]!;
  const data = { revenue, attendance, joins }[series.key];

  // Six months of zeros is not a trend, it is a new gym. Say so rather than
  // drawing a flat line and letting the reader wonder what broke.
  const everything = data.reduce((sum, point) => sum + point.value, 0);

  return (
    <section aria-labelledby="trend-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="trend-heading" className="text-lg font-semibold tracking-tight text-ink">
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
                onClick={() => setActive(option.key)}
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
        <div className="h-56 w-full sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              <defs>
                <linearGradient id={`fill-${series.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={series.colour} stopOpacity={0.2} />
                  <stop offset="100%" stopColor={series.colour} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="0"
                vertical={false}
                stroke="rgb(226 232 240)"
              />
              <XAxis
                dataKey="period"
                tickFormatter={monthLabel}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 13, fill: 'rgb(100 116 139)' }}
                dy={6}
              />
              <YAxis
                tickFormatter={series.money ? compactRupees : (v) => String(v)}
                tickLine={false}
                axisLine={false}
                width={series.money ? 56 : 40}
                allowDecimals={false}
                tick={{ fontSize: 13, fill: 'rgb(100 116 139)' }}
              />
              <Tooltip
                cursor={{ stroke: series.colour, strokeWidth: 1, strokeDasharray: '4 4' }}
                contentStyle={{
                  borderRadius: 10,
                  border: '1px solid rgb(226 232 240)',
                  boxShadow: '0 8px 24px -12px rgb(15 23 42 / 0.25)',
                  fontSize: 14,
                  padding: '8px 12px',
                }}
                formatter={(value) => [
                  series.money
                    ? `₹${asNumber(value).toLocaleString('en-IN')}`
                    : asNumber(value).toLocaleString('en-IN'),
                  series.label,
                ]}
                labelFormatter={longMonth}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={series.colour}
                strokeWidth={2.5}
                fill={`url(#fill-${series.key})`}
                activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
