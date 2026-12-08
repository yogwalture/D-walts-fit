'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Finishing an import that was left half-done.
 *
 * Staging a file and creating the members are two different steps, and
 * only the first one survived a closed tab. Everything the import needs is
 * on the server — the parsed rows, the column mapping, the branch — but
 * the only button that could finish it lived in the wizard's memory, so a
 * failed commit left a perfectly good file stranded with no way forward
 * and nothing on screen admitting it. The gym's choice was to upload the
 * same file again and hope.
 *
 * This is that button, attached to the import rather than to the page that
 * happened to create it.
 */
export function ResumeImport({ importId, pending }: { importId: string; pending: number }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function finish() {
    setBusy(true);
    setError(null);

    // The server stops on its own clock and says whether more is left, so
    // this keeps asking until it says no.
    for (let guard = 0; guard < 500; guard += 1) {
      const response = await fetch(`/api/v1/members/import/${importId}/commit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ includeDuplicates: false, batchSize: 200 }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        setError(
          payload?.error?.message ??
            'That stopped partway. Whatever came across has been kept — try again to continue.',
        );
        break;
      }

      setCreated(payload.data.created);
      if (!payload.data.hasMore) break;
    }

    setBusy(false);
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={finish}
        disabled={busy}
        className="btn-secondary min-h-11 shrink-0 disabled:opacity-60"
      >
        {busy
          ? created === null
            ? 'Finishing…'
            : `${created.toLocaleString('en-IN')} so far…`
          : 'Finish import'}
      </button>
      {!busy && <span className="text-sm text-ink-subtle">{pending} still to come across</span>}
      {error && <span className="max-w-xs text-right text-sm text-danger">{error}</span>}
    </div>
  );
}
