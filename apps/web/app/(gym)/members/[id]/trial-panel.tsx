'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Giving somebody a free trial.
 *
 * Separate from selling, because a trial is not a sale at a price of zero.
 * No invoice is raised, nothing is added to what the member owes, and the
 * gym's invoice numbering is untouched — a gym that runs twenty trials in a
 * month should not have twenty entries in its invoice book for sales that
 * never happened.
 *
 * Shown only to a member with nothing running, since starting a trial for
 * someone who is already paying would shorten their access to the end of
 * the trial.
 */

const LENGTHS = [1, 3, 7, 14] as const;

export function TrialPanel({
  memberId,
  memberName,
  plans,
}: {
  memberId: string;
  memberName: string;
  plans: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [days, setDays] = useState<number>(7);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (plans.length === 0) return null;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const response = await fetch('/api/v1/memberships/trials', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ memberId, planId, days }),
    });

    const payload = await response.json().catch(() => null);
    setSubmitting(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'The trial was not started.');
      return;
    }

    setOpen(false);
    startTransition(() => router.refresh());
  }

  if (!open) {
    return (
      <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Give a free trial</h2>
          <p className="mt-0.5 text-base text-ink-muted">
            {memberName} can train for a few days before deciding. No invoice is raised.
          </p>
        </div>
        <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>
          Start a trial
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card p-5">
      <h2 className="text-base font-semibold text-ink">Give a free trial</h2>

      {error && (
        <p role="alert" className="mt-3 text-base text-rose-700">
          {error}
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-ink-muted">Plan to try</span>
          <select
            className="input mt-1"
            value={planId}
            onChange={(event) => setPlanId(event.target.value)}
          >
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
        </label>

        <div>
          <span className="text-sm font-medium text-ink-muted">Length</span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {LENGTHS.map((length) => (
              <button
                key={length}
                type="button"
                aria-pressed={days === length}
                onClick={() => setDays(length)}
                className={
                  days === length
                    ? 'min-h-[2.75rem] rounded-control bg-accent px-3 text-sm font-medium text-accent-ink'
                    : 'min-h-[2.75rem] rounded-control border border-line px-3 text-sm font-medium text-ink-muted hover:bg-canvas'
                }
              >
                {length} {length === 1 ? 'day' : 'days'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 flex gap-3">
        <button type="submit" className="btn-primary" disabled={!planId || submitting}>
          {submitting ? 'Starting…' : 'Start trial'}
        </button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
