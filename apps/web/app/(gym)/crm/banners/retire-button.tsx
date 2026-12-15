'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Taking a banner down.
 *
 * Asks once before doing it. Not because it is destructive — the banner is
 * kept, so last March's offer can still be looked up — but because the
 * button sits in a row of them and a mis-tap pulls a live offer off every
 * member's screen.
 */
export function RetireButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function retire() {
    setError(null);
    setWorking(true);

    const response = await fetch(`/api/v1/crm/banners/${id}/retire`, { method: 'POST' });
    const payload = await response.json().catch(() => null);

    setWorking(false);
    setConfirming(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'It was not taken down.');
      return;
    }

    startTransition(() => router.refresh());
  }

  if (error) {
    return (
      <span role="alert" className="text-sm text-rose-700 dark:text-rose-300">
        {error}
      </span>
    );
  }

  if (!confirming) {
    return (
      <button
        type="button"
        className="btn-ghost whitespace-nowrap text-sm"
        onClick={() => setConfirming(true)}
      >
        Take down
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-sm text-ink-muted">Take “{title}” down?</span>
      <button
        type="button"
        className="btn-primary text-sm"
        disabled={working}
        onClick={() => void retire()}
      >
        {working ? 'Working…' : 'Yes'}
      </button>
      <button type="button" className="btn-ghost text-sm" onClick={() => setConfirming(false)}>
        No
      </button>
    </span>
  );
}
