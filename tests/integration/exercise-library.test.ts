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

  // ---------------------------------------------------------- coaching ---

  /**
   * Do's and don'ts are the content a member reads mid-set, and they are
   * the content most likely to rot: a list that quietly empties, a line
   * that repeats a myth, a "don't use bad form" that corrects nothing.
   * These guard against each of those specifically.
   */
  describe("do's and don'ts", () => {
    it('are present on every exercise', () => {
      const bare = SHARED_EXERCISES.filter(
        (exercise) => exercise.dos.length === 0 || exercise.donts.length === 0,
      ).map((exercise) => exercise.name);
      expect(bare, `no coaching lists: ${bare.join(', ')}`).toEqual([]);
    });

    it('give at least two things to do and one thing not to', () => {
      const thin = SHARED_EXERCISES.filter(
        (exercise) => exercise.dos.length < 2 || exercise.donts.length < 1,
      ).map((exercise) => exercise.name);
      expect(thin, `too few lines: ${thin.join(', ')}`).toEqual([]);
    });

    it('stay short enough to read between sets', () => {
      // Past five lines nobody finishes the list, and the last line is the
      // one that gets dropped — so a long list quietly loses content.
      const long = SHARED_EXERCISES.filter(
        (exercise) => exercise.dos.length > 5 || exercise.donts.length > 5,
      ).map((exercise) => exercise.name);
      expect(long, `list too long to be read: ${long.join(', ')}`).toEqual([]);

      const rambling = SHARED_EXERCISES.flatMap((exercise) =>
        [...exercise.dos, ...exercise.donts]
          .filter((line) => line.length > 160)
          .map((line) => `${exercise.name}: ${line.slice(0, 40)}…`),
      );
      expect(rambling, `lines too long: ${rambling.join(' | ')}`).toEqual([]);
    });

    it('say something specific rather than "use good form"', () => {
      const vague = SHARED_EXERCISES.flatMap((exercise) =>
        [...exercise.dos, ...exercise.donts]
          .filter((line) =>
            /\b(good|bad|proper|correct|incorrect) form\b|be careful\.?$|use common sense/i.test(
              line,
            ),
          )
          .map((line) => `${exercise.name}: ${line}`),
      );
      expect(vague, `says nothing usable: ${vague.join(' | ')}`).toEqual([]);
    });

    it('repeats none of the gym myths we decided to leave out', () => {
      // Each of these is in the library's own rules as something NOT to
      // say, because each is either false or unenforceable. A line that
      // reintroduces one has to be noticed, not argued about later.
      const myths: Array<[RegExp, string]> = [
        [/knees?\s+(should\s+)?(never|not)\s+(go|travel|pass)/i, 'knees past the toes'],
        [/behind\s+the\s+neck/i, 'behind-the-neck pressing as a cue'],
        [/breathe\s+out\s+on\s+the\s+way\s+up/i, 'breathing as a safety rule'],
        [/never\s+lock\s+(out\s+)?(your\s+)?(elbows|knees)\b/i, 'never locking out'],
      ];

      const found: string[] = [];
      for (const exercise of SHARED_EXERCISES) {
        for (const line of [...exercise.dos, ...exercise.donts]) {
          for (const [pattern, label] of myths) {
            // The lat pulldown don't names behind-the-neck in order to
            // forbid it, which is the opposite of repeating the myth.
            if (label === 'behind-the-neck pressing as a cue' && /never|do not/i.test(line)) {
              continue;
            }
            if (pattern.test(line)) found.push(`${exercise.name} (${label}): ${line}`);
          }
        }
      }
      expect(found, `gym folklore crept in: ${found.join(' | ')}`).toEqual([]);
    });

    it("names the don't that matters most first on the lifts that injure people", () => {
      const byName = new Map(SHARED_EXERCISES.map((exercise) => [exercise.name, exercise]));

      // The first line is the one people read. On these three it has to be
      // the mechanism of the actual injury, not a secondary tidiness note.
      expect(byName.get('Deadlift')!.donts[0]).toMatch(/round/i);
      expect(byName.get('Barbell Back Squat')!.donts[0]).toMatch(/cave/i);
      expect(byName.get('Lat Pulldown')!.donts[0]).toMatch(/behind your neck/i);
    });

    it('never duplicates a line between the dos and the donts of one exercise', () => {
      const overlapping = SHARED_EXERCISES.filter((exercise) =>
        exercise.dos.some((line) => exercise.donts.includes(line)),
      ).map((exercise) => exercise.name);
      expect(overlapping).toEqual([]);
    });
  });
});

// =========================================================================

/**
 * The library ships twice over, and the two must agree.
 *
 * exercises.ts reaches a developer's database through the seed. Production
 * never runs the seed, which is how the live site sat on twelve exercises
 * while this file held a hundred and forty-four. So the content also ships
 * as a migration, generated from this same file.
 *
 * Generated, not retyped — but a generator only helps if somebody reruns
 * it. This fails when the library changes and the migration does not.
 */
describe('the generated library migration', () => {
  const migrationDir = 'packages/db/prisma/migrations';

  const latestLibraryMigration = async () => {
    const { readdir, readFile } = await import('node:fs/promises');
    const dirs = (await readdir(migrationDir))
      .filter((name) => name.endsWith('_shared_exercise_library_content'))
      .sort();
    expect(dirs.length, 'no library content migration is committed').toBeGreaterThan(0);
    return readFile(`${migrationDir}/${dirs.at(-1)}/migration.sql`, 'utf8');
  };

  it('matches what the generator produces from the current library', async () => {
    const { execFileSync } = await import('node:child_process');

    const regenerated = execFileSync(
      'pnpm',
      ['exec', 'tsx', 'scripts/generate-library-migration.ts'],
      { cwd: 'packages/db', encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
    );

    expect(
      await latestLibraryMigration(),
      'the library changed but the migration was not regenerated — run `pnpm db:library:sql`',
    ).toBe(regenerated);
  }, 60_000);

  it('carries every exercise, with its coaching, into SQL', async () => {
    const sql = await latestLibraryMigration();

    // Spot-checked rather than re-parsed: a full SQL parse here would just
    // be the generator again, and would agree with itself by construction.
    for (const name of ['Deadlift', 'Barbell Back Squat', 'Lat Pulldown', 'Leg Swings']) {
      expect(sql, `${name} is missing from the migration`).toContain(`'${name}'`);
    }

    expect(sql).toContain('Do not let the knees cave inwards');

    // An apostrophe in the data is the obvious way to break generated SQL,
    // and the library contains exactly one name carrying it.
    expect(sql, "Farmer's Walk is not escaped").toContain("'Farmer''s Walk'");
    expect(sql, 'an apostrophe was left unescaped').not.toMatch(/'Farmer's/);
  });

  it('writes only rows that belong to no gym', async () => {
    const sql = await latestLibraryMigration();

    // Every statement that touches the table must be fenced to the shared
    // library. One that is not would rewrite a gym's own exercises.
    const statements = sql.split(';').filter((s) => /\b(UPDATE|INSERT INTO)\s+exercises/i.test(s));
    expect(statements.length).toBeGreaterThan(0);

    for (const statement of statements) {
      expect(
        statement,
        `a statement touches exercises without fencing to the shared library:\n${statement.slice(0, 160)}`,
      ).toMatch(/"organizationId"\s+IS\s+NULL/i);
    }
  });

  it('retires what the library drops instead of deleting it', async () => {
    const sql = await latestLibraryMigration();

    // A gym may have a retired exercise in a plan somebody is mid-way
    // through. Deleting it would cascade their logged history away.
    expect(sql).not.toMatch(/DELETE\s+FROM\s+exercises/i);
    expect(sql).toMatch(/SET\s+"isActive"\s*=\s*false/i);
  });
});
