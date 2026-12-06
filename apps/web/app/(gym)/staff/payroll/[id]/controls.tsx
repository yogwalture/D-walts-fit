'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Editing, approving and paying a run.
 *
 * Each figure saves on blur rather than behind a Save button, because a
 * payroll with twenty people on it is twenty small corrections and a single
 * Save at the bottom is a thing to lose work to.
 *
 * Approving and paying both ask first. They are the two steps that cannot be
 * undone from this screen.
 */

export interface Line {
  id: string;
  orgUserId: string;
  name: string;
  designation: string | null;
  baseSalary: string;
  commission: string;
  bonus: string;
  deductions: string;
  netPayable: string;
  daysPresent: string;
  notes: string | null;
}

const rupees = (amount: unknown): string =>
  `₹${Number(amount ?? 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

async function patch(runId: string, body: Record<string, unknown>) {
  const response = await fetch(`/api/v1/staff/payroll/${runId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    return {
      ok: false as const,
      message: payload?.error?.message ?? 'Something went wrong. Please try again.',
    };
  }
  return { ok: true as const, data: payload?.data ?? {} };
}

export function RunActions({
  runId,
  status,
  netTotal,
}: {
  runId: string;
  status: string;
  netTotal: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<'approve' | 'pay' | 'discard' | null>(null);

  if (status === 'PAID' || status === 'CANCELLED') return null;

  async function run(action: 'approve' | 'pay' | 'discard') {
    setBusy(true);
    setError(null);

    const result =
      action === 'discard'
        ? await (async () => {
            const response = await fetch(`/api/v1/staff/payroll/${runId}`, {
              method: 'DELETE',
            });
            const payload = await response.json().catch(() => null);
            return response.ok
              ? { ok: true as const, data: payload?.data ?? {} }
              : {
                  ok: false as const,
                  message: payload?.error?.message ?? 'Something went wrong.',
                };
          })()
        : await patch(runId, { action });

    setBusy(false);
    setConfirming(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    startTransition(() => {
      if (action === 'discard') router.push('/staff/payroll');
      else router.refresh();
    });
  }

  const prompt =
    confirming === 'approve'
      ? `Approve ${rupees(netTotal)} for payment? The figures cannot be changed afterwards.`
      : confirming === 'pay'
        ? `Mark ${rupees(netTotal)} as paid? It will be recorded as a salaries expense dated today.`
        : confirming === 'discard'
          ? 'Discard this draft and everything in it?'
          : null;

  return (
    <section className="card p-5">
      {prompt ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-base text-ink">{prompt}</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setConfirming(null)}
              disabled={busy}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => run(confirming!)}
              disabled={busy}
            >
              {busy ? 'Working…' : 'Yes, go ahead'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {status === 'DRAFT' && (
            <>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setConfirming('approve')}
              >
                Approve this run
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setConfirming('discard')}
              >
                Discard draft
              </button>
            </>
          )}
          {status === 'APPROVED' && (
            <button type="button" className="btn-primary" onClick={() => setConfirming('pay')}>
              Mark as paid
            </button>
          )}
        </div>
      )}

      {error && <p className="field-error">{error}</p>}
    </section>
  );
}

export function PayrollLines({
  runId,
  items,
  editable,
}: {
  runId: string;
  items: Line[];
  editable: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [rows, setRows] = useState(items);
  const [error, setError] = useState<string | null>(null);

  if (rows.length === 0) {
    return <p className="px-5 py-6 text-base text-ink-muted">Nobody is on this run.</p>;
  }

  async function save(line: Line, field: keyof Line, value: string) {
    if (String(line[field] ?? '') === value) return;

    const result = await patch(runId, { action: 'line', itemId: line.id, [field]: value });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setError(null);
    setRows((current) =>
      current.map((row) => (row.id === line.id ? { ...row, ...result.data } : row)),
    );
    // The run totals live on the server; a refresh is what keeps the four
    // tiles above honest rather than a second copy of the arithmetic here.
    startTransition(() => router.refresh());
  }

  return (
    <>
      {error && (
        <p className="border-b border-line px-5 py-2.5 text-sm text-danger">{error}</p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-base">
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="px-5 py-2.5 text-sm font-semibold text-ink-muted">
                Name
              </th>
              <th scope="col" className="px-3 py-2.5 text-right text-sm font-semibold text-ink-muted">
                Days
              </th>
              <th scope="col" className="px-3 py-2.5 text-right text-sm font-semibold text-ink-muted">
                Base
              </th>
              <th scope="col" className="hidden px-3 py-2.5 text-right text-sm font-semibold text-ink-muted md:table-cell">
                Commission
              </th>
              <th scope="col" className="px-3 py-2.5 text-right text-sm font-semibold text-ink-muted">
                Bonus
              </th>
              <th scope="col" className="px-3 py-2.5 text-right text-sm font-semibold text-ink-muted">
                Deductions
              </th>
              <th scope="col" className="px-5 py-2.5 text-right text-sm font-semibold text-ink-muted">
                Payable
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((line) => (
              <tr key={line.id} className="border-b border-line last:border-0">
                <td className="px-5 py-3">
                  <p className="font-medium text-ink">{line.name}</p>
                  {line.designation && (
                    <p className="text-sm text-ink-muted">{line.designation}</p>
                  )}
                </td>
                <td className="px-3 py-3 text-right tabular-nums text-ink-muted">
                  {line.daysPresent}
                </td>
                <Money line={line} field="baseSalary" editable={editable} onSave={save} />
                <Money
                  line={line}
                  field="commission"
                  editable={editable}
                  onSave={save}
                  hideOnMobile
                />
                <Money line={line} field="bonus" editable={editable} onSave={save} />
                <Money line={line} field="deductions" editable={editable} onSave={save} />
                <td className="px-5 py-3 text-right font-medium tabular-nums text-ink">
                  {rupees(line.netPayable)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Money({
  line,
  field,
  editable,
  onSave,
  hideOnMobile = false,
}: {
  line: Line;
  field: 'baseSalary' | 'commission' | 'bonus' | 'deductions';
  editable: boolean;
  onSave: (line: Line, field: keyof Line, value: string) => Promise<void>;
  hideOnMobile?: boolean;
}) {
  const className = `px-3 py-3 text-right ${hideOnMobile ? 'hidden md:table-cell' : ''}`;

  if (!editable) {
    return (
      <td className={`${className} tabular-nums text-ink-muted`}>{rupees(line[field])}</td>
    );
  }

  return (
    <td className={className}>
      <input
        type="text"
        inputMode="decimal"
        defaultValue={Number(line[field]).toFixed(2)}
        aria-label={`${field} for ${line.name}`}
        className="input w-24 text-right tabular-nums"
        onBlur={(event) => onSave(line, field, event.target.value)}
      />
    </td>
  );
}
