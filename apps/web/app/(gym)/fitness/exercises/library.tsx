'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExerciseCoaching } from '@/components/exercise-coaching';

/**
 * Browsing a few hundred exercises on a phone.
 *
 * Filtering happens in the browser rather than on the server: the whole
 * library is already here, and a round trip to Singapore to hide some rows
 * would make typing in the search box feel broken.
 */

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: string;
  equipment: string | null;
  difficulty: string;
  instructions: string | null;
  cautions: string | null;
  dos: string[];
  donts: string[];
  /** The clip that ships with the product, the same for every gym. */
  coachVideoUrl: string | null;
  /** This gym's own footage, which it may add to any exercise it can see. */
  gymClip: { id: string; url: string; title: string | null } | null;
  /** True when this gym wrote it, false when it came with the product. */
  isOwn: boolean;
}

const SAID: Record<string, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
};

const TONE: Record<string, string> = {
  BEGINNER: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  INTERMEDIATE: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  ADVANCED: 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
};

export function ExerciseLibrary({
  exercises,
  canManage,
}: {
  exercises: Exercise[];
  canManage: boolean;
}) {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('All');
  const [adding, setAdding] = useState(false);

  const groups = useMemo(
    () => ['All', ...[...new Set(exercises.map((e) => e.muscleGroup))].sort()],
    [exercises],
  );

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return exercises.filter((exercise) => {
      if (group !== 'All' && exercise.muscleGroup !== group) return false;
      if (!needle) return true;
      return (
        exercise.name.toLowerCase().includes(needle) ||
        (exercise.equipment ?? '').toLowerCase().includes(needle)
      );
    });
  }, [exercises, search, group]);

  const own = exercises.filter((e) => e.isOwn).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Exercises</h1>
          <p className="mt-1 text-base text-ink-muted">
            {exercises.length} to build plans from
            {own > 0 ? `, ${own} of them yours` : ' — add your own alongside them'}.
          </p>
        </div>
        {canManage && (
          <button type="button" className="btn-primary min-h-11" onClick={() => setAdding(true)}>
            Add exercise
          </button>
        )}
      </div>

      {adding && <AddExercise groups={groups.filter((g) => g !== 'All')} onClose={() => setAdding(false)} />}

      <div className="space-y-3">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name or equipment"
          aria-label="Search exercises"
          className="input min-h-11"
        />

        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {groups.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setGroup(option)}
              className={`min-h-11 shrink-0 rounded-control px-3.5 text-sm font-medium transition-colors ${
                option === group
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink active:bg-surface-muted'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-card border border-line bg-surface py-12 text-center text-base text-ink-muted">
          Nothing matches that.
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((exercise) => (
            <li key={exercise.id}>
              <details className="group rounded-card border border-line bg-surface">
                <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-medium text-ink">{exercise.name}</span>
                      {exercise.isOwn && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                          Yours
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-muted">
                      {exercise.muscleGroup}
                      {exercise.equipment ? ` · ${exercise.equipment}` : ''}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      TONE[exercise.difficulty] ?? 'bg-surface-muted text-ink-muted'
                    }`}
                  >
                    {SAID[exercise.difficulty] ?? exercise.difficulty}
                  </span>
                </summary>

                <div className="space-y-3.5 border-t border-line px-4 py-3.5">
                  {exercise.instructions && (
                    <p className="text-base leading-relaxed text-ink-muted">{exercise.instructions}</p>
                  )}
                  {exercise.cautions && (
                    <p className="rounded-control bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                      <span className="font-medium">Take care: </span>
                      {exercise.cautions}
                    </p>
                  )}

                  <ExerciseCoaching coaching={exercise} />

                  {!exercise.instructions &&
                    !exercise.cautions &&
                    exercise.dos.length === 0 &&
                    exercise.donts.length === 0 && (
                      <p className="text-sm text-ink-subtle">No coaching notes on this one yet.</p>
                    )}

                  {canManage && <ClipControl exercise={exercise} />}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Adding the gym's own.
 *
 * Shared entries cannot be edited by a gym — the database refuses the write
 * rather than trusting the screen to hide the button — so this only ever
 * creates a new row belonging to this gym.
 */
function AddExercise({ groups, onClose }: { groups: string[]; onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);

    const response = await fetch('/api/v1/fitness/exercises', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: String(form.get('name') ?? '').trim(),
        muscleGroup: String(form.get('muscleGroup') ?? '').trim(),
        equipment: String(form.get('equipment') ?? '').trim() || undefined,
        difficulty: String(form.get('difficulty') ?? 'BEGINNER'),
        instructions: String(form.get('instructions') ?? '').trim() || undefined,
        cautions: String(form.get('cautions') ?? '').trim() || undefined,
      }),
    });

    const payload = await response.json().catch(() => null);
    setBusy(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'That did not save. Please try again.');
      return;
    }

    onClose();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-card border border-line bg-surface p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="ex-name">
            Name
          </label>
          <input id="ex-name" name="name" required className="input mt-1 min-h-11" />
        </div>
        <div>
          <label className="label" htmlFor="ex-group">
            Muscle group
          </label>
          <input
            id="ex-group"
            name="muscleGroup"
            required
            list="muscle-groups"
            className="input mt-1 min-h-11"
          />
          <datalist id="muscle-groups">
            {groups.map((group) => (
              <option key={group} value={group} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="ex-equipment">
            Equipment
          </label>
          <input id="ex-equipment" name="equipment" className="input mt-1 min-h-11" />
        </div>
        <div>
          <label className="label" htmlFor="ex-difficulty">
            Difficulty
          </label>
          <select id="ex-difficulty" name="difficulty" className="input mt-1 min-h-11">
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="ex-instructions">
          How it is done
        </label>
        <textarea id="ex-instructions" name="instructions" rows={3} className="input mt-1" />
      </div>

      <div>
        <label className="label" htmlFor="ex-cautions">
          Anything to take care with <span className="font-normal text-ink-subtle">(optional)</span>
        </label>
        <textarea id="ex-cautions" name="cautions" rows={2} className="input mt-1" />
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary min-h-11" disabled={busy}>
          {busy ? 'Saving…' : 'Save exercise'}
        </button>
        <button type="button" className="btn-secondary min-h-11" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * Attaching this gym's own footage to an exercise.
 *
 * A link rather than an upload. Hosting a hundred gyms' video is a storage
 * and bandwidth bill nothing in the product currently pays for, and the
 * gyms that film their machines are already putting the files somewhere.
 *
 * Note which exercises this works on: any the gym can see, shared library
 * entries included. The clip is the gym's own row in its own table, so a
 * gym adding footage to "Lat Pulldown" changes nothing for anybody else —
 * the database enforces that, not this screen.
 */
function ClipControl({ exercise }: { exercise: Exercise }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);

    const response = await fetch('/api/v1/fitness/exercises/clip', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        exerciseId: exercise.id,
        url: String(form.get('url') ?? '').trim(),
        title: String(form.get('title') ?? '').trim() || undefined,
      }),
    });

    const payload = await response.json().catch(() => null);
    setBusy(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'That did not save. Please try again.');
      return;
    }

    setOpen(false);
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    setError(null);

    const response = await fetch(
      `/api/v1/fitness/exercises/clip?exerciseId=${encodeURIComponent(exercise.id)}`,
      { method: 'DELETE' },
    );

    setBusy(false);

    if (!response.ok) {
      setError('That did not remove. Please try again.');
      return;
    }

    router.refresh();
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 rounded-control px-3 text-sm font-medium text-accent hover:bg-accent-soft"
        >
          {exercise.gymClip ? 'Change our video' : 'Add our video'}
        </button>
        {exercise.gymClip && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="min-h-11 rounded-control px-3 text-sm font-medium text-ink-muted hover:bg-surface-muted disabled:opacity-50"
          >
            Remove
          </button>
        )}
        {error && <span className="text-sm text-rose-600 dark:text-rose-400">{error}</span>}
      </div>
    );
  }

  return (
    <form onSubmit={save} className="space-y-3 border-t border-line pt-3">
      <div>
        <label className="label" htmlFor={`clip-url-${exercise.id}`}>
          Video link
        </label>
        <input
          id={`clip-url-${exercise.id}`}
          name="url"
          type="url"
          required
          defaultValue={exercise.gymClip?.url ?? ''}
          placeholder="https://..."
          className="input mt-1 min-h-11"
        />
        <p className="mt-1 text-xs text-ink-subtle">
          A direct link to an .mp4 plays inside the app. Any other link opens in a new tab.
        </p>
      </div>
      <div>
        <label className="label" htmlFor={`clip-title-${exercise.id}`}>
          Caption <span className="font-normal text-ink-subtle">(optional)</span>
        </label>
        <input
          id={`clip-title-${exercise.id}`}
          name="title"
          defaultValue={exercise.gymClip?.title ?? ''}
          placeholder="Our machine"
          className="input mt-1 min-h-11"
        />
      </div>
      {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary min-h-11">
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-11 rounded-control px-3 text-sm font-medium text-ink-muted hover:bg-surface-muted"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
