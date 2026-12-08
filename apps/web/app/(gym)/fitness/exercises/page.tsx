import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { listExercises } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { ExerciseLibrary } from './library';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Exercises' };

/**
 * The exercise library.
 *
 * Most of it is shared: entries that arrive with the product, readable by
 * every gym and editable by none, so a trainer writing a plan at seven in
 * the morning is not first asked to type in what a squat is. A gym's own
 * entries sit alongside them and are marked as its own — the machine
 * nobody else has, the class format that is theirs.
 *
 * Every entry carries coaching notes and, where it matters, a caution,
 * because a plan is handed to members by people who are not always the
 * person who wrote it.
 */
export default async function ExercisesPage() {
  const { session, actor, ctx } = await requireActor('/fitness/exercises');
  if (!holds(session, 'fitness.exercise.read')) notFound();

  // The library is a few hundred rows at most; paging it would cost a round
  // trip to filter what the browser can filter instantly.
  const exercises = await listExercises(ctx, actor.permissions, { limit: 500 });

  return (
    <ExerciseLibrary
      exercises={exercises}
      canManage={holds(session, 'fitness.exercise.manage')}
    />
  );
}
