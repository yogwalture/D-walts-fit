'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Opening a month.
 *
 * Defaults to last month, because that is the one a gym is paying for when
 * it sits down to do the salaries. Opening a month that is already open goes
 * to the run that exists rather than making a second one.
 */

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function lastMonth(): { month: number; year: number } {
  const now = new Date();
  const month = now.getUTCMonth(); // 0-based today is 1-based last month
  return month === 0
    ? { month: 12, year: now.getUTCFullYear() - 1 }
    : { month, year: now.getUTCFullYear() };
}

export function OpenMonthPanel() {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const start = lastMonth();
  const [month, setMonth] = useState(start.month);
  const [year, setYear] = useState(start.year);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const thisYear = new Date().getUTCFullYear();
  const years = [thisYear, thisYear - 1, thisYear - 2];

  async function open() {
    setBusy(true);
    setError(null);
    const response = await fetch('/api/v1/staff/payroll', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ periodMonth: month, periodYear: year }),
    });
    const payload = await response.json().catch(() => null);
    setBusy(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'Something went wrong. Please try again.');
      return;
    }
    startTransition(() => router.push(`/staff/payroll/${payload.data.id}`));
  }

  return (
    <section className="card p-5">
      <h2 className="text-base font-semibold text-ink">Run a month</h2>
      <p className="mt-0.5 text-sm text-ink-muted">
        Everybody with a salary on their staff record is added, pro-rated by the days marked
        on the register.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="payroll-month">
            Month
          </label>
          <select
            id="payroll-month"
            className="input mt-1 w-40"
            value={month}
            onChange={(event) => setMonth(Number(event.target.value))}
          >
            {MONTHS.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label" htmlFor="payroll-year">
            Year
          </label>
          <select
            id="payroll-year"
            className="input mt-1 w-28"
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
          >
            {years.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>

        <button type="button" className="btn-primary" onClick={open} disabled={busy}>
          {busy ? 'Opening…' : 'Open this month'}
        </button>
      </div>

      {error && <p className="field-error">{error}</p>}
    </section>
  );
}
