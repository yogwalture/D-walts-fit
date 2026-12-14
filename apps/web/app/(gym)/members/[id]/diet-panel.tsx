'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * The diet a member is actually on.
 *
 * Assigning a new plan closes the previous one rather than running two at
 * once: a member following two diets is not a state anybody can act on, and
 * in practice the second is always meant to replace the first. The old one
 * stays in the list below, so "what were they on in March" is still a
 * question with an answer.
 */

export interface DietAssignmentRow {
  id: string;
  planId: string;
  planName: string;
  status: string;
  startDate: string;
  endDate: string | null;
  dailyCalories: number | null;
}

const shortDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

export function DietPanel({
  memberId,
  memberName,
  assignments,
  plans,
  canAssign,
}: {
  memberId: string;
  memberName: string;
  assignments: DietAssignmentRow[];
  plans: Array<{ id: string; name: string }>;
  canAssign: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const live = assignments.find((a) => a.status === 'ACTIVE');
  const past = assignments.filter((a) => a.status !== 'ACTIVE');

  async function assign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);

    const response = await fetch('/api/v1/fitness/diet-plans/assign', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ memberId, dietPlanId: planId }),
    });

    const payload = await response.json().catch(() => null);
    setSaving(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'The plan was not assigned.');
      return;
    }

    setOpen(false);
    startTransition(() => router.refresh());
  }

  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Diet</h2>
          <p className="mt-0.5 text-base text-ink-muted">
            {live ? (
              <>
                On{' '}
                <Link href={`/fitness/diet-plans/${live.planId}`} className="text-accent hover:underline">
                  {live.planName}
                </Link>{' '}
                since {shortDate(live.startDate)}
                {live.dailyCalories !== null && ` · ${live.dailyCalories.toLocaleString('en-IN')} kcal a day`}
              </>
            ) : (
              `${memberName} is not on a diet plan.`
            )}
          </p>
        </div>

        {canAssign && plans.length > 0 && !open && (
          <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>
            {live ? 'Change plan' : 'Assign a plan'}
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={assign} className="border-b border-line p-5">
          {error && (
            <p role="alert" className="mb-3 text-base text-rose-700">
              {error}
            </p>
          )}

          <label className="block">
            <span className="text-sm font-medium text-ink-muted">Plan</span>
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

          {live && (
            <p className="mt-3 text-sm text-ink-subtle">
              {live.planName} will be closed off today and kept in the history below.
            </p>
          )}

          <div className="mt-4 flex gap-3">
            <button type="submit" className="btn-primary" disabled={!planId || saving}>
              {saving ? 'Assigning…' : 'Assign'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {past.length > 0 && (
        <ul className="divide-y divide-line">
          {past.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <Link href={`/fitness/diet-plans/${row.planId}`} className="text-base text-ink hover:text-accent">
                {row.planName}
              </Link>
              <span className="text-sm text-ink-muted">
                {shortDate(row.startDate)}
                {row.endDate ? ` – ${shortDate(row.endDate)}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
