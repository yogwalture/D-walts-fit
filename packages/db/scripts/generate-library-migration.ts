/**
 * Turns the shared exercise library into SQL a migration can apply.
 *
 * The library lives in prisma/seed-data/exercises.ts and reaches a developer's
 * database through the seed. It never reached production, because the seed
 * does not run in the deploy pipeline — which is how the repository came to
 * hold a hundred and forty-four exercises while the live site showed twelve.
 *
 * Migrations do run there. So the content ships as one, generated from the
 * same file rather than retyped beside it: exercises.ts stays the single
 * source of truth, and a test fails if this output and that file disagree.
 *
 * The SQL is idempotent by construction — it updates what is already there
 * and inserts only what is missing — so re-running it is a no-op, and a
 * later content change is a fresh migration generated the same way.
 *
 *   pnpm db:library:sql > path/to/migration.sql
 */

import { SHARED_EXERCISES, type SeedExercise } from '../prisma/seed-data/exercises.js';

/** A single-quoted SQL string literal, or NULL. */
function lit(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  return `'${value.replace(/'/g, "''")}'`;
}

/** A text[] literal. Empty arrays still need the cast to type the column. */
function textArray(values: string[]): string {
  if (values.length === 0) return `ARRAY[]::text[]`;
  return `ARRAY[${values.map(lit).join(', ')}]::text[]`;
}

/** The same slug the seed computes, so the two agree on every row. */
function slugOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function row(exercise: SeedExercise): string {
  return [
    '    (',
    `      ${lit(exercise.name)},`,
    `      ${lit(slugOf(exercise.name))},`,
    `      ${lit(exercise.muscleGroup)},`,
    `      ${textArray(exercise.secondaryMuscles)},`,
    `      ${lit(exercise.equipment)},`,
    `      ${lit(exercise.difficulty)}::"ExerciseDifficulty",`,
    `      ${lit(exercise.category)},`,
    `      ${lit(exercise.instructions)},`,
    `      ${lit(exercise.cautions)},`,
    `      ${textArray(exercise.dos)},`,
    `      ${textArray(exercise.donts)}`,
    '    )',
  ].join('\n');
}

const out: string[] = [];
const w = (line = '') => out.push(line);

w('-- The shared exercise library.');
w('--');
w('-- GENERATED from prisma/seed-data/exercises.ts. Do not edit by hand:');
w('-- run `pnpm db:library:sql` and commit what it prints. A test fails if');
w('-- this file and that one disagree.');
w('--');
w(`-- ${SHARED_EXERCISES.length} exercises, each with its coaching notes, its do's and its don'ts.`);
w('--');
w('-- These rows carry a NULL organizationId, which row-level security treats');
w('-- as a shared library: every gym reads them, no gym writes to them. The');
w('-- shared_library_maintenance policy is what lets this statement run at');
w('-- all — the migration role owns the table but holds no BYPASSRLS, so');
w('-- without that policy FORCE ROW LEVEL SECURITY refuses the write.');
w();

w('WITH library (');
w('  name, slug, muscle_group, secondary_muscles, equipment,');
w('  difficulty, category, instructions, cautions, dos, donts');
w(') AS (');
w('  VALUES');
w(SHARED_EXERCISES.map(row).join(',\n'));
w('),');
w();
w('-- Updated first. The INSERT below reads the table as it was before this');
w('-- statement began, so a row updated here is still "already present"');
w('-- there and is not inserted a second time.');
w('updated AS (');
w('  UPDATE exercises e SET');
w('    slug               = l.slug,');
w('    "muscleGroup"      = l.muscle_group,');
w('    "secondaryMuscles" = l.secondary_muscles,');
w('    equipment          = l.equipment,');
w('    difficulty         = l.difficulty,');
w('    category           = l.category,');
w('    instructions       = l.instructions,');
w('    cautions           = l.cautions,');
w('    dos                = l.dos,');
w('    donts              = l.donts,');
w('    "isActive"         = true,');
w('    "updatedAt"        = now()');
w('  FROM library l');
w('  WHERE e."organizationId" IS NULL');
w('    AND e.name = l.name');
w('  RETURNING e.name');
w(')');
w();
w('INSERT INTO exercises (');
w('  id, "organizationId", name, slug, "muscleGroup", "secondaryMuscles",');
w('  equipment, difficulty, category, instructions, cautions, dos, donts,');
w('  "isActive", "createdAt", "updatedAt"');
w(')');
w('SELECT');
w('  -- v4 rather than the v7 the application mints. Nothing orders the');
w('  -- shared library by id, and a migration has no uuid7 to hand.');
w('  gen_random_uuid(), NULL, l.name, l.slug, l.muscle_group, l.secondary_muscles,');
w('  l.equipment, l.difficulty, l.category, l.instructions, l.cautions, l.dos, l.donts,');
w('  true, now(), now()');
w('FROM library l');
w('WHERE NOT EXISTS (');
w('  SELECT 1 FROM exercises e');
w('  WHERE e."organizationId" IS NULL AND e.name = l.name');
w(');');
w();

w('-- Anything the library no longer lists stops being offered, but is not');
w('-- deleted: a gym may have it in a plan somebody is still training on.');
w('UPDATE exercises SET "isActive" = false, "updatedAt" = now()');
w('WHERE "organizationId" IS NULL');
w('  AND "isActive"');
w('  AND name NOT IN (');
w(SHARED_EXERCISES.map((e) => `    ${lit(e.name)}`).join(',\n'));
w('  );');

process.stdout.write(out.join('\n') + '\n');
