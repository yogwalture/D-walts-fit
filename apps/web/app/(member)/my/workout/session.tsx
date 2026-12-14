'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExerciseCoaching } from '@/components/exercise-coaching';

/**
 * The session, one exercise at a time, on a phone held at the rack.
 *
 * The list view is for reading the plan; this is for doing it. It shows one
 * exercise, the number to beat, and a box per set — because somebody
 * standing between sets with chalk on their hands is not going to scroll a
 * table of thirty inputs.
 *
 * The rest timer starts itself the moment a set is marked done, which is
 * the only moment anybody would have pressed start anyway. It is deliberately
 * not a countdown that locks the screen: people talk, people take longer,
 * and a timer that nags is a timer people stop using.
 *
 * Nothing is sent until the session is finished, and the whole day lands in
 * one request. A gym floor has bad signal, and twelve requests means a
 * session half recorded. Progress is kept in sessionStorage as it goes, so
 * a phone that locks or an app that is swapped out does not lose the work;
 * that storage belongs to one phone and is cleared the moment the session
 * is filed.
 */

export interface SessionItem {
  id: string;
  exerciseName: string;
  muscleGroup: string;
  instructions: string | null;
  cautions: string | null;
  dos: string[];
  donts: string[];
  coachVideoUrl: string | null;
  gymClip: { id: string; url: string; title: string | null } | null;
  sets: number | null;
  reps: string | null;
  weightKg: string | null;
  restSeconds: number | null;
  trainerNotes: string | null;
  lastLogged: { weightKg: string | null; repsCompleted: string | null; on: string } | null;
}

export interface SessionDay {
  id: string;
  label: string;
  focus: string | null;
  items: SessionItem[];
}

/** One set as the member fills it in. */
interface SetEntry {
  weightKg: string;
  reps: string;
  done: boolean;
}

const storageKey = (dayId: string) => `workout-session:${dayId}`;

/** sessionStorage can be absent or throw; a dropped draft must never break the session. */
function readDraft(dayId: string): Record<string, SetEntry[]> | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(dayId));
    return raw ? (JSON.parse(raw) as Record<string, SetEntry[]>) : null;
  } catch {
    return null;
  }
}

function writeDraft(dayId: string, value: Record<string, SetEntry[]>): void {
  try {
    window.sessionStorage.setItem(storageKey(dayId), JSON.stringify(value));
  } catch {
    // A full or disabled store is not a reason to stop the workout.
  }
}

function clearDraft(dayId: string): void {
  try {
    window.sessionStorage.removeItem(storageKey(dayId));
  } catch {
    // As above.
  }
}

export function SessionPlayer({ day, onClose }: { day: SessionDay; onClose: () => void }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  // Start from the plan's prescription, or from what they lifted last time,
  // which is the honest default: the same again, and beating it is one
  // keystroke.
  const initial = useMemo(() => {
    const draft = readDraft(day.id);
    const fresh: Record<string, SetEntry[]> = {};

    for (const item of day.items) {
      const count = Math.max(1, Math.min(item.sets ?? 3, 10));
      const weight = item.lastLogged?.weightKg ?? item.weightKg ?? '';
      const reps = item.lastLogged?.repsCompleted ?? item.reps ?? '';
      fresh[item.id] = Array.from({ length: count }, () => ({
        weightKg: weight === null ? '' : String(weight),
        reps: reps === null ? '' : String(reps),
        done: false,
      }));
    }

    // A draft only wins where it still matches the plan's shape; a trainer
    // may have edited the plan since the draft was written.
    if (draft) {
      for (const item of day.items) {
        const saved = draft[item.id];
        if (Array.isArray(saved) && saved.length === fresh[item.id]!.length) {
          fresh[item.id] = saved;
        }
      }
    }

    return fresh;
  }, [day]);

  const [entries, setEntries] = useState<Record<string, SetEntry[]>>(initial);

  useEffect(() => {
    writeDraft(day.id, entries);
  }, [day.id, entries]);

  const item = day.items[index];
  const total = day.items.length;

  // ------------------------------------------------------------- timer ---
  const [restLeft, setRestLeft] = useState<number | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (restLeft === null) return;
    tick.current = setInterval(() => {
      setRestLeft((value) => {
        if (value === null) return null;
        if (value <= 1) return null;
        return value - 1;
      });
    }, 1000);
    return () => {
      if (tick.current) clearInterval(tick.current);
    };
  }, [restLeft === null]);

  const setField = useCallback(
    (itemId: string, setIndex: number, patch: Partial<SetEntry>) => {
      setEntries((current) => {
        const rows = current[itemId];
        if (!rows) return current;
        const next = rows.map((row, i) => (i === setIndex ? { ...row, ...patch } : row));
        return { ...current, [itemId]: next };
      });
    },
    [],
  );

  function markDone(itemId: string, setIndex: number, rest: number | null) {
    const already = entries[itemId]?.[setIndex]?.done ?? false;
    setField(itemId, setIndex, { done: !already });
    // Starting the rest only when a set is ticked, never when it is unticked.
    if (!already && rest && rest > 0) setRestLeft(rest);
  }

  async function finish() {
    setBusy(true);
    setError(null);

    const payload = {
      dayId: day.id,
      entries: day.items.map((planItem) => {
        const rows = entries[planItem.id] ?? [];
        const doneRows = rows.filter((row) => row.done);
        const used = doneRows.length > 0 ? doneRows : [];

        return {
          planItemId: planItem.id,
          setsCompleted: used.length,
          // The heaviest set that was actually completed is the number worth
          // keeping; averaging across warm-up sets flatters nobody.
          weightKg:
            used
              .map((row) => row.weightKg)
              .filter((value) => value !== '')
              .sort((a, b) => Number(b) - Number(a))[0] || undefined,
          repsCompleted: used.map((row) => row.reps).filter(Boolean).join(', ') || undefined,
          completed: used.length > 0,
        };
      }),
    };

    const response = await fetch('/api/v1/portal/workout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => null);
    setBusy(false);

    if (!response.ok) {
      setError(body?.error?.message ?? 'That did not save. Your session is still here — try again.');
      return;
    }

    clearDraft(day.id);
    setFinished(true);
    router.refresh();
  }

  const completedSets = Object.values(entries)
    .flat()
    .filter((row) => row.done).length;
  const totalSets = Object.values(entries).flat().length;

  if (finished) {
    return (
      <Shell onClose={onClose} title="Session logged">
        <div className="space-y-4 px-5 py-10 text-center">
          <p className="text-2xl font-semibold text-ink">Well done.</p>
          <p className="text-base text-ink-muted">
            {completedSets} {completedSets === 1 ? 'set' : 'sets'} recorded for {day.label}. Next
            time this screen will show today&rsquo;s numbers as the ones to beat.
          </p>
          <button type="button" className="btn-primary min-h-11 w-full" onClick={onClose}>
            Done
          </button>
        </div>
      </Shell>
    );
  }

  if (!item) {
    return (
      <Shell onClose={onClose} title={day.label}>
        <p className="px-5 py-10 text-center text-base text-ink-muted">
          There is nothing in this day yet.
        </p>
      </Shell>
    );
  }

  const rows = entries[item.id] ?? [];
  const last = day.items[index]?.lastLogged;

  return (
    <Shell onClose={onClose} title={day.label} subtitle={`Exercise ${index + 1} of ${total}`}>
      {/* How far through the session they are, at a glance. */}
      <div className="h-1 w-full bg-surface-muted" aria-hidden>
        <div
          className="h-full bg-accent transition-all duration-300"
          style={{ width: `${((index + 1) / total) * 100}%` }}
        />
      </div>

      <div className="space-y-5 px-5 py-5">
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-ink">{item.exerciseName}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">
            {item.muscleGroup}
            {item.sets && item.reps ? ` · ${item.sets} × ${item.reps} as written` : ''}
          </p>
        </div>

        {last && (
          <p className="rounded-control bg-accent-soft px-3 py-2 text-sm font-medium text-accent">
            Last time: {last.weightKg ? `${last.weightKg} kg` : 'bodyweight'}
            {last.repsCompleted ? ` × ${last.repsCompleted}` : ''} on {last.on}
          </p>
        )}

        {item.cautions && (
          <p className="rounded-control bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <span className="font-medium">Take care: </span>
            {item.cautions}
          </p>
        )}

        {item.trainerNotes && (
          <p className="text-sm text-ink-muted">
            <span className="font-medium text-ink">From your trainer: </span>
            {item.trainerNotes}
          </p>
        )}

        {/* Labelled so a screen reader announces what the rows are, and so a
            test can count set rows without catching every other list. */}
        <ul aria-label="Sets" className="space-y-2">
          {rows.map((row, setIndex) => (
            <li
              key={setIndex}
              className={`flex items-center gap-2 rounded-card border p-2 transition-colors ${
                row.done ? 'border-accent bg-accent-soft/40' : 'border-line bg-surface'
              }`}
            >
              <span className="w-12 shrink-0 pl-1 text-sm font-medium text-ink-muted">
                Set {setIndex + 1}
              </span>

              <label className="sr-only" htmlFor={`w-${item.id}-${setIndex}`}>
                Weight in kilograms for set {setIndex + 1}
              </label>
              <input
                id={`w-${item.id}-${setIndex}`}
                type="text"
                inputMode="decimal"
                value={row.weightKg}
                onChange={(event) => setField(item.id, setIndex, { weightKg: event.target.value })}
                placeholder="kg"
                className="input min-h-11 w-0 flex-1 text-center tabular-nums"
              />

              <label className="sr-only" htmlFor={`r-${item.id}-${setIndex}`}>
                Reps for set {setIndex + 1}
              </label>
              <input
                id={`r-${item.id}-${setIndex}`}
                type="text"
                inputMode="numeric"
                value={row.reps}
                onChange={(event) => setField(item.id, setIndex, { reps: event.target.value })}
                placeholder="reps"
                className="input min-h-11 w-0 flex-1 text-center tabular-nums"
              />

              <button
                type="button"
                onClick={() => markDone(item.id, setIndex, item.restSeconds)}
                aria-pressed={row.done}
                aria-label={`Mark set ${setIndex + 1} done`}
                className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control border text-lg transition-colors ${
                  row.done
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line text-ink-subtle active:bg-surface-muted'
                }`}
              >
                <span aria-hidden>✓</span>
              </button>
            </li>
          ))}
        </ul>

        {/*
          Collapsed by default, and deliberately so. A member who already
          knows the lift wants the set rows and the rest timer, not a wall
          of coaching above them; a member who does not know it taps once.
          The clip loads only when opened, which also keeps the session
          light on a phone connection.
        */}
        {(item.instructions ||
          item.dos.length > 0 ||
          item.donts.length > 0 ||
          item.coachVideoUrl ||
          item.gymClip) && (
          <details className="rounded-card border border-line bg-surface">
            <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 py-3 text-sm font-medium text-ink-muted">
              {item.coachVideoUrl || item.gymClip ? 'Watch and check your form' : 'How it is done'}
            </summary>
            <div className="space-y-3.5 border-t border-line px-4 py-3.5">
              {item.instructions && (
                <p className="text-base leading-relaxed text-ink-muted">{item.instructions}</p>
              )}
              <ExerciseCoaching coaching={item} />
            </div>
          </details>
        )}

        {error && <p className="text-sm text-danger">{error}</p>}
      </div>

      {/* Rest timer and the way forward, pinned where the thumb is. */}
      <div
        className="sticky bottom-0 space-y-2 border-t border-line bg-surface/95 px-5 py-3 backdrop-blur-sm"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        {restLeft !== null && (
          <div className="flex items-center justify-between gap-3 rounded-control bg-accent-soft px-3 py-2">
            <span className="text-sm font-medium text-accent">
              Rest · {Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => setRestLeft(null)}
              className="min-h-9 rounded-control px-2.5 text-sm font-medium text-accent"
            >
              Skip
            </button>
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="btn-secondary min-h-12 flex-1 disabled:opacity-40"
          >
            Back
          </button>

          {index < total - 1 ? (
            <button
              type="button"
              onClick={() => {
                setIndex((i) => i + 1);
                setRestLeft(null);
              }}
              className="btn-primary min-h-12 flex-[2]"
            >
              Next exercise
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              disabled={busy || completedSets === 0}
              className="btn-primary min-h-12 flex-[2] disabled:opacity-50"
            >
              {busy
                ? 'Saving…'
                : completedSets === 0
                  ? 'Tick a set to finish'
                  : `Finish · ${completedSets}/${totalSets} sets`}
            </button>
          )}
        </div>
      </div>
    </Shell>
  );
}

/** The full-screen frame. Escape and the close button both leave. */
function Shell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', escape);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', escape);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-canvas"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-ink">{title}</p>
          {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control text-sm font-medium text-ink-muted active:bg-surface-muted"
        >
          Close
        </button>
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}
