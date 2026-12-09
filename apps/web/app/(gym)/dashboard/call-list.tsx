'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Who to call, and the means to do it without leaving the page.
 *
 * A list of names and a reason to ring them is the useful half of a
 * dashboard. Making somebody open each member's page to find the phone
 * number is how a list of twelve turns into a list of three.
 *
 * The WhatsApp button opens WhatsApp with the number and a draft. It does
 * not send anything: the gym reads it, changes it and presses send, which
 * is both the honest design and the only kind this product will do outside
 * the official Business API.
 */

export interface Row {
  id: string;
  name: string;
  phone: string;
  detail: string;
  /** Rupees owed, for the overdue list. */
  amount?: string;
}

export type ListKey = 'expiring' | 'overdue' | 'quiet';

/**
 * The three buttons on a row, sized for a thumb.
 *
 * On a phone they are a row of equal thirds, 44px tall, with a visible
 * border: a touch screen has no hover, so a tappable thing has to look
 * tappable standing still. On a laptop they shrink back to quiet text
 * buttons at the end of the name, which is what a pointer wants.
 */
const ACTION =
  'flex min-h-11 flex-1 items-center justify-center rounded-control border border-line px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink active:bg-surface-muted sm:min-h-0 sm:flex-none sm:border-transparent sm:px-2.5 sm:py-1.5';

const rupees = (amount: unknown): string =>
  `₹${Number(amount ?? 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const TABS: Array<{ key: ListKey; label: string; empty: string; money: boolean }> = [
  {
    key: 'expiring',
    label: 'Expiring',
    empty: 'Nobody is about to expire.',
    money: false,
  },
  { key: 'overdue', label: 'Owes money', empty: 'Nothing outstanding.', money: true },
  { key: 'quiet', label: 'Gone quiet', empty: 'Everyone has been in recently.', money: false },
];

export function CallList({
  lists,
  canCollect,
  gymName,
}: {
  lists: Record<ListKey, Row[]>;
  canCollect: boolean;
  gymName: string;
}) {
  const visible = TABS.filter((tab) => tab.key !== 'overdue' || lists.overdue.length > 0 || canCollect);
  const [active, setActive] = useState<ListKey>(
    (visible.find((t) => lists[t.key].length > 0) ?? visible[0]!).key,
  );

  const tab = visible.find((t) => t.key === active) ?? visible[0]!;
  const rows = lists[tab.key];

  return (
    <section aria-labelledby="calls-heading" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="calls-heading" className="text-lg font-semibold tracking-tight text-ink">
          Who to call
        </h2>

        <div
          role="tablist"
          aria-label="Which list"
          className="-mx-1 flex w-full gap-1 overflow-x-auto px-1 pb-1 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        >
          {visible.map((option) => {
            const on = option.key === tab.key;
            const count = lists[option.key].length;
            return (
              <button
                key={option.key}
                role="tab"
                type="button"
                aria-selected={on}
                onClick={() => setActive(option.key)}
                className={`min-h-11 shrink-0 rounded-control px-3.5 text-sm font-medium transition-colors sm:min-h-0 sm:py-1.5 ${
                  on
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink active:bg-surface-muted'
                }`}
              >
                {option.label}
                {count > 0 && <span className="ml-1.5 tabular-nums opacity-70">{count}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="border-t border-line py-10 text-center text-base text-ink-muted">
          {tab.empty}
        </p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {rows.map((row) => (
            <CallRow
              key={row.id}
              row={row}
              money={tab.money}
              canCollect={canCollect && tab.money}
              gymName={gymName}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function CallRow({
  row,
  money,
  canCollect,
  gymName,
}: {
  row: Row;
  money: boolean;
  canCollect: boolean;
  gymName: string;
}) {
  const [collecting, setCollecting] = useState(false);
  const [done, setDone] = useState(false);

  const firstName = row.name.split(' ')[0] || row.name;
  const draft = money
    ? `Hello ${firstName}, this is ${gymName}. Your membership balance of ${rupees(row.amount)} is pending. Could you settle it on your next visit? Thank you.`
    : `Hello ${firstName}, this is ${gymName}. Your membership is due for renewal on ${row.detail}. Shall we renew it for you?`;

  if (done) {
    return (
      <li className="flex items-center justify-between gap-3 py-3.5">
        <span className="text-base text-ink-muted">
          <span className="font-medium text-ink">{row.name}</span> — payment recorded
        </span>
        <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Done</span>
      </li>
    );
  }

  return (
    <li className="py-4 sm:py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          {/*
            The name and the line under it are one target. The name alone
            measured 17px tall at 390px — the row has the height, the link
            just was not claiming it, so a thumb aimed at a name landed on
            nothing.
          */}
          <Link
            href={`/members/${row.id}`}
            className="-my-1 block py-1.5 text-base font-medium text-ink hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="hover:underline">{row.name}</span>
            <span className="mt-0.5 block text-sm font-normal text-ink-muted">
            <span className="tabular-nums">{row.phone}</span>
            <span aria-hidden className="mx-1.5 text-ink-subtle">
              ·
            </span>
            <span className={money ? 'font-medium text-ink' : ''}>
              {money ? rupees(row.amount) : row.detail}
            </span>
            </span>
          </Link>
        </div>

        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:gap-1.5">
          <a href={`tel:+91${row.phone}`} className={ACTION}>
            Call
          </a>
          <a
            href={`https://wa.me/91${row.phone}?text=${encodeURIComponent(draft)}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Opens WhatsApp with a draft — you send it"
            className={ACTION}
          >
            WhatsApp
          </a>
          {canCollect && (
            <button
              type="button"
              onClick={() => setCollecting((open) => !open)}
              aria-expanded={collecting}
              className={`${ACTION} border-transparent bg-accent-soft text-accent hover:brightness-95 active:brightness-95 sm:border-transparent`}
            >
              {collecting ? 'Cancel' : 'Collect'}
            </button>
          )}
        </div>
      </div>

      {collecting && (
        <CollectPanel
          memberId={row.id}
          owed={row.amount ?? '0'}
          onDone={() => {
            setCollecting(false);
            setDone(true);
          }}
        />
      )}
    </li>
  );
}

const METHODS = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CHEQUE'] as const;
const SAID: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  CHEQUE: 'Cheque',
};

/**
 * Taking the money, here, in the row.
 *
 * Prefilled with what is owed because that is what is usually handed over,
 * and editable because sometimes it is half. The receipt is issued by the
 * same endpoint the member's own page uses — this is a shortcut to it, not
 * a second way of recording a payment.
 */
function CollectPanel({
  memberId,
  owed,
  onDone,
}: {
  memberId: string;
  owed: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [amount, setAmount] = useState(Number(owed).toFixed(2));
  const [method, setMethod] = useState<(typeof METHODS)[number]>('CASH');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);

    const response = await fetch('/api/v1/finance/payments', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ memberId, amount, method }),
    });
    const payload = await response.json().catch(() => null);
    setBusy(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'That did not go through. Please try again.');
      return;
    }

    onDone();
    startTransition(() => router.refresh());
  }

  return (
    <div className="mt-3 flex flex-wrap items-end gap-3 rounded-card bg-surface-muted p-3">
      <div className="flex-1 sm:flex-none">
        <label className="label text-xs" htmlFor={`amount-${memberId}`}>
          Amount
        </label>
        <input
          id={`amount-${memberId}`}
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="input mt-1 w-full text-right tabular-nums sm:w-28"
        />
      </div>

      <div className="flex-1 sm:flex-none">
        <label className="label text-xs" htmlFor={`method-${memberId}`}>
          Method
        </label>
        <select
          id={`method-${memberId}`}
          value={method}
          onChange={(event) => setMethod(event.target.value as (typeof METHODS)[number])}
          className="input mt-1 w-full sm:w-36"
        >
          {METHODS.map((value) => (
            <option key={value} value={value}>
              {SAID[value]}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        className="btn-primary min-h-11 w-full sm:min-h-0 sm:w-auto"
        onClick={submit}
        disabled={busy}
      >
        {busy ? 'Recording…' : 'Record payment'}
      </button>

      {error && <p className="w-full text-sm text-danger">{error}</p>}
    </div>
  );
}
