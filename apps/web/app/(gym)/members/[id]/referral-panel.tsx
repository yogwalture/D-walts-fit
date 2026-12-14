'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Who this member has referred.
 *
 * Recorded from the member's own page rather than a central form, because
 * that is where the conversation happens: reception has the member in front
 * of them, the member says "my brother wants to join", and the name goes
 * down there and then. A separate screen with a member search is a screen
 * nobody opens while somebody is waiting at the desk.
 */

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Not joined yet',
  JOINED: 'Joined — reward due',
  REWARDED: 'Rewarded',
  LOST: 'Did not join',
};

const STATUS_CLASS: Record<string, string> = {
  PENDING: 'text-ink-muted',
  JOINED: 'font-medium text-amber-700',
  REWARDED: 'font-medium text-emerald-700',
  LOST: 'text-ink-subtle',
};

export interface MemberReferral {
  id: string;
  friendName: string;
  friendPhone: string;
  status: string;
  rewardDays: number | null;
}

export function ReferralPanel({
  memberId,
  memberName,
  referrals,
  canRecord,
}: {
  memberId: string;
  memberName: string;
  referrals: MemberReferral[];
  canRecord: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const form = new FormData(event.currentTarget);
    const text = (key: string): string | undefined => {
      const value = form.get(key);
      const trimmed = typeof value === 'string' ? value.trim() : '';
      return trimmed.length > 0 ? trimmed : undefined;
    };

    const response = await fetch('/api/v1/crm/referrals', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        referrerMemberId: memberId,
        friendName: text('friendName'),
        friendPhone: text('friendPhone'),
        notes: text('notes'),
      }),
    });

    const payload = await response.json().catch(() => null);
    setSubmitting(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'That referral was not recorded.');
      return;
    }

    setOpen(false);
    startTransition(() => router.refresh());
  }

  const due = referrals.filter((r) => r.status === 'JOINED').length;

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Referrals</h2>
          <p className="mt-0.5 text-base text-ink-muted">
            {referrals.length === 0
              ? `${memberName} has not referred anybody yet.`
              : due > 0
                ? `${due} ${due === 1 ? 'reward is' : 'rewards are'} due.`
                : `${referrals.length} referred.`}
          </p>
        </div>
        {canRecord && !open && (
          <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>
            Referred a friend
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
          {error && (
            <p role="alert" className="text-base text-rose-700">
              {error}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ref-name" className="block text-sm font-medium text-ink">
                Their name <span className="text-rose-600">*</span>
              </label>
              <input id="ref-name" name="friendName" className="input mt-1" required autoFocus />
            </div>
            <div>
              <label htmlFor="ref-phone" className="block text-sm font-medium text-ink">
                Their mobile number <span className="text-rose-600">*</span>
              </label>
              <input
                id="ref-phone"
                name="friendPhone"
                className="input mt-1"
                inputMode="numeric"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="ref-notes" className="block text-sm font-medium text-ink">
              Anything worth noting
            </label>
            <input id="ref-notes" name="notes" className="input mt-1" />
            <p className="mt-1 text-sm text-ink-subtle">
              This becomes an enquiry, so it will appear in the follow-up list.
            </p>
          </div>

          <div className="flex gap-3">
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Recording…' : 'Record referral'}
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {referrals.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {referrals.map((referral) => (
            <li key={referral.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-base text-ink">{referral.friendName}</p>
                <p className="text-sm tabular-nums text-ink-subtle">{referral.friendPhone}</p>
              </div>
              <span className={`shrink-0 text-sm ${STATUS_CLASS[referral.status] ?? ''}`}>
                {referral.status === 'REWARDED' && referral.rewardDays
                  ? `${referral.rewardDays} free ${referral.rewardDays === 1 ? 'day' : 'days'}`
                  : (STATUS_LABEL[referral.status] ?? referral.status)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
