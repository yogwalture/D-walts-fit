'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Emptying the member list.
 *
 * Three things have to be true before the button does anything: the person
 * has read what stays and what goes, they have typed the gym's name, and
 * there is actually something to archive. The name is the interesting one
 * -- a checkbox gets ticked by the same reflex that clicks submit, and this
 * is the screen where that reflex is the hazard.
 *
 * The numbers above the box are the real safeguard though. Somebody who
 * meant to clear a test gym and is looking at four hundred members and
 * thirty thousand rupees outstanding stops here.
 */

export interface Preview {
  gymName: string;
  members: number;
  withLiveMembership: number;
  outstandingTotal: string;
  invoicesKept: number;
  paymentsKept: number;
  attendanceKept: number;
}

const count = (value: number) => value.toLocaleString('en-IN');

export function ReplaceForm({ preview }: { preview: Preview }) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [typed, setTyped] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ archived: number } | null>(null);

  const matches = typed.trim().toLowerCase() === preview.gymName.trim().toLowerCase();
  const nothingToDo = preview.members === 0;

  async function replace() {
    setError(null);
    setWorking(true);

    const response = await fetch('/api/v1/members/replace-list', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmName: typed.trim() }),
    });

    const payload = await response.json().catch(() => null);
    setWorking(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'The list was not changed.');
      return;
    }

    setDone({ archived: payload.data.archived });
    setTyped('');
    startTransition(() => router.refresh());
  }

  if (done) {
    return (
      <div className="card p-5">
        <h2 className="text-base font-semibold text-ink">
          {count(done.archived)} {done.archived === 1 ? 'member' : 'members'} archived
        </h2>
        <p className="mt-1 text-base text-ink-muted">
          The list is empty and ready for the new file. Nobody was deleted — payments and
          invoices are untouched, and the archived members can be brought back if this was a
          mistake.
        </p>
        <Link href="/members/import" className="btn-primary mt-4 inline-flex">
          Import the new list
        </Link>
      </div>
    );
  }

  if (nothingToDo) {
    return (
      <div className="card p-5">
        <h2 className="text-base font-semibold text-ink">The list is already empty</h2>
        <p className="mt-1 text-base text-ink-muted">
          There is nothing to archive, so you can import the new file straight away.
        </p>
        <Link href="/members/import" className="btn-primary mt-4 inline-flex">
          Import the new list
        </Link>
      </div>
    );
  }

  return (
    <form
      className="card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (matches && !working) void replace();
      }}
    >
      <h2 className="text-base font-semibold text-ink">Empty the list</h2>
      <p className="mt-1 text-base text-ink-muted">
        To confirm, type the gym&rsquo;s name — <span className="font-medium text-ink">{preview.gymName}</span>
      </p>

      {error && (
        <p role="alert" className="mt-4 text-base text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      <label className="mt-4 block">
        <span className="sr-only">Gym name</span>
        <input
          className="input"
          value={typed}
          autoComplete="off"
          spellCheck={false}
          placeholder={preview.gymName}
          onChange={(event) => setTyped(event.target.value)}
        />
      </label>

      <button type="submit" className="btn-primary mt-4" disabled={!matches || working}>
        {working
          ? 'Archiving…'
          : `Archive ${count(preview.members)} ${preview.members === 1 ? 'member' : 'members'}`}
      </button>

      {!matches && typed.length > 0 && (
        <p className="mt-2 text-sm text-ink-muted">That is not the gym&rsquo;s name yet.</p>
      )}
    </form>
  );
}
