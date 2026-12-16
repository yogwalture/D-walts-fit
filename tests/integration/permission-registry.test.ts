/**
 * The permission registry has to reach production, and the only thing that
 * runs on deploy is migrations.
 *
 * The seed is where permissions are authored, and for a long time it was the
 * only place they existed. That is invisible until something needs a key the
 * live database has never heard of: the guard throws inside a server
 * component, the sidebar hides the tab, and the feature is simply broken for
 * everyone. Diet plans shipped that way and nobody could tell from the code
 * that they had.
 *
 * So these tests read the migration SQL as text and check that the registry
 * travels with the schema. They need no database for that part, which is the
 * point -- they fail on a developer's machine, before a deploy, rather than
 * after one.
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { PERMISSIONS, ROLE_MATRIX } from '../../packages/db/prisma/seed-data/permissions';

const MIGRATIONS_DIR = join(process.cwd(), 'packages/db/prisma/migrations');

/**
 * Every migration's SQL, concatenated, with the comments stripped out.
 *
 * Stripping matters. Literals are found by pairing quote characters, and a
 * comment that contains an apostrophe -- "a member's reach", which is the
 * sort of thing these migrations explain themselves with -- shifts every
 * pairing after it by one. The first version of this file reported two keys
 * as missing from a migration that plainly contained them.
 */
function allMigrationSql(): string {
  return readdirSync(MIGRATIONS_DIR)
    .map((dir) => join(MIGRATIONS_DIR, dir, 'migration.sql'))
    .filter((path) => existsSync(path))
    .map((path) => readFileSync(path, 'utf8'))
    .map((sql) => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' '))
    .join('\n');
}

/**
 * A key counts as shipped when some migration mentions it as a SQL literal.
 * Deliberately crude: a stricter parse would need a SQL grammar, and the
 * failure this guards against is a key nobody wrote down at all.
 */
function literals(sql: string): Set<string> {
  return new Set([...sql.matchAll(/'([^']+)'/g)].map((m) => m[1]!));
}

describe('the permission registry ships as a migration', () => {
  const sql = allMigrationSql();
  const shipped = literals(sql);

  it('has a migration for every permission key in the seed', () => {
    const missing = PERMISSIONS.map((p) => p.key).filter((key) => !shipped.has(key));

    // If this fails you added a permission to the seed and not to a
    // migration. The feature will work on your machine and be dead in
    // production. Add the key to a new migration, additively and with
    // ON CONFLICT DO NOTHING, and grant it to the system roles that need it.
    expect(missing).toEqual([]);
  });

  it('has a migration for every system role the matrix defines', () => {
    const missing = ROLE_MATRIX.map((r) => r.key).filter((key) => !shipped.has(key));

    // The grants join to roles by key. A role that exists only in the seed
    // means the grants insert silently matches nothing, and a fresh database
    // comes up with permissions and no way to hold any of them.
    expect(missing).toEqual([]);
  });

  it('grants every role in the matrix at least one permission in SQL', () => {
    // Guards the shape above: a role name can appear in a comment. Every
    // role in the matrix that holds grants must appear in a VALUES row
    // alongside one of its own permission keys.
    const thin = ROLE_MATRIX.filter((role) => {
      const keys = Object.keys(role.grants);
      if (keys.length === 0) return false;
      return !keys.some((key) =>
        new RegExp(`'${role.key}'\\s*,\\s*'${key.replace(/\./g, '\\.')}'`).test(sql),
      );
    }).map((r) => r.key);

    expect(thin).toEqual([]);
  });
});

describe('the registry is internally consistent', () => {
  it('declares no key twice', () => {
    const keys = PERMISSIONS.map((p) => p.key);
    expect(keys.length).toBe(new Set(keys).size);
  });

  it('grants only keys that exist', () => {
    const known = new Set(PERMISSIONS.map((p) => p.key));
    const unknown = ROLE_MATRIX.flatMap((role) =>
      Object.keys(role.grants)
        .filter((key) => !known.has(key))
        .map((key) => `${role.key}: ${key}`),
    );

    expect(unknown).toEqual([]);
  });
});
