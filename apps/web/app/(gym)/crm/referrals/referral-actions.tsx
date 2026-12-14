'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Working a referral to its end.
 *
 * Three things can happen to a referral and each is one tap: the friend
 * joined, the friend did not, or the referrer gets paid. The reward asks
 * for a number of days because a gym that offers "a free month" to one
 * member and "two weeks" to another needs to record which it gave, not
 * which it meant to give.
 */

export function ReferralActions({
  referralId,
  status,
  friendName,
  defaultRewardDays,
  canReward,
}: {
  referralId: string;
  status: string;
  friendName: string;
  defaultRewardDays: number;
  canReward: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rewarding, setRewarding] = useState(false);
  const [days, setDays] = useState(defaultRewardDays);

  async function post(path: string, body: unknown, failure: string) {
    setError(null);
    setBusy(true);
    const response = await fetch(`/api/v1/crm/referrals/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    setBusy(false);
    if (!response.ok) {
      setError(payload?.error?.message ?? failure);
      return;
    }
    setRewarding(false);
    startTransition(() => router.refresh());
  }

  if (status === 'REWARDED' || status === 'LOST') return null;

  return (
    <div className="flex flex-col items-end gap-1.5">
      {error && (
        <p role="alert" className="max-w-xs text-right text-sm text-rose-700">
          {error}
        </p>
      )}

      {status === 'PENDING' && (
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={busy}
            className="min-h-[2.75rem] rounded-control border border-line px-3 text-sm font-medium text-ink-muted hover:bg-canvas disabled:opacity-50"
            onClick={() =>
              post('lost', { referralId }, 'That was not recorded.')
            }
          >
            Did not join
          </button>
        </div>
      )}

      {status === 'JOINED' &&
        canReward &&
        (rewarding ? (
          <div className="flex items-center gap-1.5">
            <label className="sr-only" htmlFor={`days-${referralId}`}>
              Free days for referring {friendName}
            </label>
            <input
              id={`days-${referralId}`}
              type="number"
              min={1}
              max={365}
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
              className="input h-11 w-20 tabular-nums"
            />
            <span className="text-sm text-ink-muted">days</span>
            <button
              type="button"
              disabled={busy || !Number.isInteger(days) || days < 1}
              className="btn-primary min-h-[2.75rem] disabled:opacity-50"
              onClick={() =>
                post('reward', { referralId, days }, 'The reward was not granted.')
              }
            >
              {busy ? 'Adding…' : 'Add'}
            </button>
            <button
              type="button"
              className="btn-ghost min-h-[2.75rem]"
              onClick={() => {
                setRewarding(false);
                setError(null);
              }}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn-primary min-h-[2.75rem]"
            onClick={() => setRewarding(true)}
          >
            Give reward
          </button>
        ))}
    </div>
  );
}
