'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/** Clears the unread markers, and the badge in the header with them. */
export function MarkRead({ unread }: { unread: number }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [working, setWorking] = useState(false);

  async function markAll() {
    setWorking(true);
    await fetch('/api/v1/portal/notifications', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }).catch(() => undefined);
    setWorking(false);
    startTransition(() => router.refresh());
  }

  return (
    <button
      type="button"
      className="min-h-11 rounded-control border border-line px-3 text-sm font-medium text-ink-muted hover:bg-surface"
      onClick={markAll}
      disabled={working}
    >
      {working ? 'Marking…' : `Mark ${unread} read`}
    </button>
  );
}
