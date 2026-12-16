'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Referring a friend.
 *
 * Two fields, because that is all the gym needs to make the call. Asking a
 * member to fill in their friend's email, goal and preferred timing is how a
 * referral form gets abandoned halfway.
 *
 * It says what happens next in plain words. A member who taps this and sees
 * nothing assumes it failed and tells somebody at the desk, which is more
 * work than the referral saved.
 */
export function ReferForm({ canReferMore }: { canReferMore: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [friendName, setFriendName] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function send() {
    setError(null);
    setSending(true);

    const response = await fetch('/api/v1/portal/referrals', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        friendName: friendName.trim(),
        friendPhone: friendPhone.trim(),
      }),
    });

    const payload = await response.json().catch(() => null);
    setSending(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'That did not go through.');
      return;
    }

    setDone(true);
    setFriendName('');
    setFriendPhone('');
    startTransition(() => router.refresh());
  }

  if (!canReferMore) {
    return (
      <div className="card p-5">
        <p className="text-base text-ink">
          You have several referrals the gym has not followed up yet.
        </p>
        <p className="mt-1 text-sm text-ink-muted">
          Once they have called them, you can add more.
        </p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="card p-5">
        <p className="text-base font-medium text-ink">Passed on to the gym.</p>
        <p className="mt-1 text-sm text-ink-muted">
          They will call your friend. If they join, your reward shows up below and on your own
          expiry date.
        </p>
        <button type="button" className="btn-ghost mt-3" onClick={() => setDone(false)}>
          Refer somebody else
        </button>
      </div>
    );
  }

  const ready = friendName.trim().length > 0 && friendPhone.trim().length >= 7;

  return (
    <form
      className="card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !sending) void send();
      }}
    >
      <h2 className="text-base font-semibold text-ink">Refer a friend</h2>
      <p className="mt-0.5 text-sm text-ink-muted">
        The gym calls them. If they join, you get free days on your own membership.
      </p>

      {error && (
        <p role="alert" className="mt-4 text-base text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      <label className="mt-4 block">
        <span className="text-sm font-medium text-ink-muted">Their name</span>
        <input
          className="input mt-1"
          value={friendName}
          maxLength={160}
          autoComplete="off"
          onChange={(event) => setFriendName(event.target.value)}
        />
      </label>

      <label className="mt-4 block">
        <span className="text-sm font-medium text-ink-muted">Their phone number</span>
        <input
          className="input mt-1"
          value={friendPhone}
          maxLength={20}
          inputMode="tel"
          autoComplete="off"
          onChange={(event) => setFriendPhone(event.target.value)}
        />
      </label>

      <p className="mt-3 text-sm text-ink-subtle">
        Only share a number if your friend is happy to be called about the gym.
      </p>

      <button type="submit" className="btn-primary mt-4" disabled={!ready || sending}>
        {sending ? 'Sending…' : 'Send to the gym'}
      </button>
    </form>
  );
}
