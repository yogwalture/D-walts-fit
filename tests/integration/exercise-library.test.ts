/**
 * The shared exercise library.
 *
 * The first version of this shipped twelve rows whose instructions read
 * "Seeded library entry. Replace with your own coaching notes." A trainer
 * opening the library found a dozen names and no content, which is worse
 * than an empty library: it looks finished.
 *
 * These guard the thing that makes the workout module usable at all —
 * that every entry carries real coaching notes, that nothing is duplicated,
 * and that the placeholder never comes back.
 */

import { describe, expect, it } from 'vitest';
import { SHARED_EXERCISES } from '../../packages/db/prisma/seed-data/exercises';

describe('the exercise library', () => {
  it('is big enough to write a plan from without typing anything in', () => {
    expect(SHARED_EXERCISES.length).toBeGreaterThanOrEqual(120);
  });

  it('names nothing twice', () => {
    const names = SHARED_EXERCISES.map((exercise) => exercise.name);
    const duplicates = [...new Set(names.filter((name, i) => names.indexOf(name) !== i))];
    expect(duplicates, `duplicated: ${duplicates.join(', ')}`).toEqual([]);
  });

  it('carries real coaching notes on every entry, not a placeholder', () => {
    const thin = SHARED_EXERCISES.filter(
      (exercise) => !exercise.instructions || exercise.instructions.trim().length < 60,
    ).map((exercise) => exercise.name);
    expect(thin, `too thin to be useful: ${thin.join(', ')}`).toEqual([]);

    const placeholder = SHARED_EXERCISES.filter((exercise) =>
      /replace with your own|lorem|todo|tbd/i.test(exercise.instructions ?? ''),
    ).map((exercise) => exercise.name);
    expect(placeholder, `still a placeholder: ${placeholder.join(', ')}`).toEqual([]);
  });

  it('covers every part of the body a gym programmes for', () => {
    const groups = new Set(SHARED_EXERCISES.map((exercise) => exercise.muscleGroup));
    for (const required of ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio']) {
      expect(groups.has(required), `nothing for ${required}`).toBe(true);
    }
  });

  it('gives every muscle group enough to choose between', () => {
    const counted = new Map<string, number>();
    for (const exercise of SHARED_EXERCISES) {
      counted.set(exercise.muscleGroup, (counted.get(exercise.muscleGroup) ?? 0) + 1);
    }
    const thin = [...counted.entries()].filter(([, n]) => n < 8).map(([group, n]) => `${group} (${n})`);
    expect(thin, `too few to programme around: ${thin.join(', ')}`).toEqual([]);
  });

  it('offers something a beginner can start with in every group', () => {
    const groups = new Set(SHARED_EXERCISES.map((exercise) => exercise.muscleGroup));
    const without = [...groups].filter(
      (group) =>
        !SHARED_EXERCISES.some(
          (exercise) => exercise.muscleGroup === group && exercise.difficulty === 'BEGINNER',
        ),
    );
    expect(without, `nothing for a beginner in: ${without.join(', ')}`).toEqual([]);
  });

  it('warns about the lifts that hurt people, and not about all the rest', () => {
    // A caution on every row trains people to read none of them.
    const byName = new Map(SHARED_EXERCISES.map((exercise) => [exercise.name, exercise]));
    for (const name of ['Deadlift', 'Barbell Bench Press', 'Barbell Back Squat']) {
      expect(byName.get(name)?.cautions, `${name} carries no caution`).toBeTruthy();
    }

    const withCautions = SHARED_EXERCISES.filter((exercise) => exercise.cautions).length;
    expect(withCautions).toBeLessThan(SHARED_EXERCISES.length / 2);
  });

  it('says what equipment each one needs, so a plan can be filtered by it', () => {
    const missing = SHARED_EXERCISES.filter((exercise) => !exercise.equipment?.trim()).map(
      (exercise) => exercise.name,
    );
    expect(missing, `no equipment named: ${missing.join(', ')}`).toEqual([]);
  });
});
