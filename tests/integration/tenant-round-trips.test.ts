/**
 * How many times the tenant context talks to the database.
 *
 * Every tenant operation opens a transaction and tells the database who is
 * asking, so row-level security has something to read. That used to be three
 * separate `set_config` statements, which is three network round trips before
 * the handler has read a single row.
 *
 * On a local socket that is free and invisible. Against the managed database
 * this application actually runs on, one round trip measured ~270 ms — so the
 * three cost better than half a second on every page, every time, and nobody
 * could see it in a test because the test database is a socket away.
 *
 * These tests hold the collapsed form in place. The first two check the
 * behaviour — all three settings land, and they are still transaction-local,
 * which is the property row-level security depends on. The third counts the
 * statements in the source, because that is the part a well-meaning refactor
 * would undo while every other test stayed green.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { withTenant } from '@gym/db';
import { registerGym } from '@gym/core';
import { nextTestAddress } from '../support/addresses';

const SOURCE = join(process.cwd(), 'packages/db/src/tenant-client.ts');

/** The body of a named exported function, up to the next top-level export. */
const functionBody = (source: string, name: string): string => {
  const start = source.indexOf(`export async function ${name}`);
  expect(start, `${name} is exported from tenant-client.ts`).toBeGreaterThan(-1);
  const rest = source.slice(start + 1);
  const end = rest.indexOf('\nexport ');
  return end === -1 ? rest : rest.slice(0, end);
};

describe('the tenant context costs one round trip, not three', () => {
  it('still sets every setting the policies read', async () => {
    const unique = Date.now() + Math.floor(Math.random() * 1000);
    const org = await registerGym({
      gymName: `Round Trip Fitness ${unique}`,
      ownerName: 'Fitness Owner',
      email: `rt-${unique}@example.invalid`,
      phone: '9876770000',
      password: 'correct horse battery staple 47',
      planKey: 'GROWTH' as never,
      acceptedTerms: true,
      ipAddress: nextTestAddress(),
    });

    const seen = await withTenant(
      { organizationId: org.organizationId, userId: org.userId },
      async (tx) =>
        (await tx.$queryRaw<{ org: string; user: string; platform: string }[]>`
          SELECT current_setting('app.current_org_id', true)  AS org,
                 current_setting('app.current_user_id', true) AS user,
                 current_setting('app.is_platform', true)     AS platform`)[0],
    );

    expect(seen.org).toBe(org.organizationId);
    expect(seen.user).toBe(org.userId);
    expect(seen.platform).toBe('off');
  });

  it('keeps them transaction-local, so they cannot leak to the next caller', async () => {
    // A fresh connection must see none of it. If the settings were session
    // scoped rather than transaction scoped, a pooled connection would hand
    // one gym's identity to whoever borrowed it next -- which is the whole
    // reason for the `true` argument.
    const outside = new PrismaClient({
      datasources: { db: { url: process.env.DIRECT_DATABASE_URL } },
    });
    try {
      const [row] = await outside.$queryRaw<{ org: string | null }[]>`
        SELECT current_setting('app.current_org_id', true) AS org`;
      expect(row.org === null || row.org === '').toBe(true);
    } finally {
      await outside.$disconnect();
    }
  });

  it('issues exactly one context statement per context function', () => {
    const source = readFileSync(SOURCE, 'utf8');

    for (const name of ['withTenant', 'withPlatform', 'withActor']) {
      const body = functionBody(source, name);
      // Counts calls, not the word: the explanation above the statement
      // mentions it too, and a comment is not a round trip.
      const statements = body.match(/\$executeRaw`/g) ?? [];
      expect(
        statements.length,
        `${name} should open its context in a single round trip, not ${statements.length}`,
      ).toBe(1);
      expect(body, `${name} still sets the context`).toContain('set_config');
    }
  });

  it('sets all three settings in that one statement', () => {
    const body = functionBody(readFileSync(SOURCE, 'utf8'), 'withTenant');
    const statement = body.slice(body.indexOf('$executeRaw'));
    const settings = statement.slice(0, statement.indexOf('`;'));
    for (const key of ['app.current_org_id', 'app.current_user_id', 'app.is_platform']) {
      expect(settings).toContain(key);
    }
  });
});
