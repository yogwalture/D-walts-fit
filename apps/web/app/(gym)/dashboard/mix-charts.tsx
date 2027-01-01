'use client';

import Link from 'next/link';
import { useId } from 'react';

/**
 * Which plans people are on, and how the money came in.
 *
 * Both are one question — how does this total split up — and both are
 * answered here as ranked horizontal bars rather than as pie charts. A pie
 * asks the eye to compare angles, which it is bad at; a ranked bar puts the
 * categories in order and gives every value a number beside it. With six
 * plans and seven payment methods, a pie would be unreadable at the size
 * this sits at on a phone.
 *
 * One colour per chart, not one per category. The bar's length carries the
 * magnitude and the label beside it carries the identity, so a second
 * encoding in colour would be decoration that a colour-blind reader has to
 * decode for nothing. The one colour is the gym's own accent, which is
 * per-tenant — so this reads as their software rather than ours.
 */

export interface MixRow {
  label: string;
  value: number;
}

const compactRupees = (paise: number): string => {
  const rupees = paise;
  if (rupees >= 1e7) return `₹${(rupees / 1e7).toFixed(2)}Cr`;
  if (rupees >= 1e5) return `₹${(rupees / 1e5).toFixed(2)}L`;
  if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(1)}k`;
  return `₹${Math.round(rupees)}`;
};

/** PAYMENT_METHOD as a person would say it. */
const METHOD_WORDS: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  RAZORPAY: 'Online (Razorpay)',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  CHEQUE: 'Cheque',
  WALLET: 'Wallet',
  OTHER: 'Other',
};

function Bars({
  rows,
  money,
  empty,
  total,
}: {
  rows: MixRow[];
  money: boolean;
  empty: string;
  total: number;
}) {
  if (rows.length === 0 || total === 0) {
    return <p className="py-8 text-center text-base text-ink-muted">{empty}</p>;
  }

  const peak = Math.max(...rows.map((row) => row.value), 1);

  return (
    <ul className="mt-3 space-y-2.5">
      {rows.slice(0, 7).map((row) => {
        const share = Math.round((row.value / total) * 100);
        return (
          <li key={row.label}>
            <div className="flex items-baseline justify-between gap-3 text-base">
              <span className="truncate text-ink">{row.label}</span>
              <span className="shrink-0 tabular-nums font-medium text-ink">
                {money ? compactRupees(row.value) : row.value.toLocaleString('en-IN')}
                <span className="ml-1.5 text-sm font-normal text-ink-subtle">{share}%</span>
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.max(2, (row.value / peak) * 100)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function MixCharts({
  planMix,
  collectionByMethod,
  canSeeMoney,
}: {
  planMix: MixRow[];
  collectionByMethod: MixRow[];
  canSeeMoney: boolean;
}) {
  const plansId = useId();
  const methodsId = useId();

  const planTotal = planMix.reduce((sum, row) => sum + row.value, 0);
  const methodRows = collectionByMethod.map((row) => ({
    label: METHOD_WORDS[row.label] ?? row.label,
    value: row.value,
  }));
  const methodTotal = methodRows.reduce((sum, row) => sum + row.value, 0);

  return (
    <div className={`grid gap-4 ${canSeeMoney ? 'lg:grid-cols-2' : ''}`}>
      <section aria-labelledby={plansId} className="card p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={plansId} className="text-lg font-semibold tracking-tight text-ink">
            Who is on which plan
          </h2>
          <Link href="/memberships/plans" className="text-sm font-medium text-accent hover:underline">
            Plans
          </Link>
        </div>
        <p className="mt-0.5 text-base text-ink-muted">
          {planTotal.toLocaleString('en-IN')} live membership{planTotal === 1 ? '' : 's'} right now.
        </p>
        <Bars
          rows={planMix}
          money={false}
          total={planTotal}
          empty="No live memberships yet — this fills in as you sell."
        />
      </section>

      {canSeeMoney && (
        <section aria-labelledby={methodsId} className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id={methodsId} className="text-lg font-semibold tracking-tight text-ink">
              How the money came in
            </h2>
            <Link href="/finance/payments" className="text-sm font-medium text-accent hover:underline">
              Payments
            </Link>
          </div>
          <p className="mt-0.5 text-base text-ink-muted">
            Last 90 days, by how it was taken.
          </p>
          <Bars
            rows={methodRows}
            money
            total={methodTotal}
            empty="Nothing collected in the last 90 days."
          />
        </section>
      )}
    </div>
  );
}
