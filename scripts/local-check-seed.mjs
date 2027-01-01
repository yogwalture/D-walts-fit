/**
 * A gym on the local database, loaded from a real register, for looking at.
 *
 * Not a test and not a fixture: this exists so the dashboard can be opened
 * in a browser with numbers that behave like a real gym's — twelve months of
 * history, plans of different lengths, members who have lapsed and members
 * who owe money — rather than the two tidy rows a seed gives.
 *
 * Local only. It refuses to run against anything but a database on this
 * machine, because the one thing worse than no check is a check that writes
 * two hundred members into somebody's production.
 */

import { readFileSync } from 'node:fs';
import process from 'node:process';

const url = process.env.DIRECT_DATABASE_URL ?? '';
if (!/@(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(url)) {
  console.error('Refusing to run: DIRECT_DATABASE_URL does not point at this machine.');
  process.exit(1);
}

const core = await import('../packages/core/src/index.ts');
const db = await import('../packages/db/src/index.ts');

const file = process.argv[2];
if (!file) {
  console.error('Usage: local-check-seed.mjs <members.csv>');
  process.exit(1);
}

const stamp = Math.random().toString(36).slice(2, 7);
const email = `check.${stamp}@example.com`;

const gym = await core.registerGym({
  gymName: 'Spartans Fitness',
  ownerName: 'Yogeshwar Walture',
  email,
  phone: '9970668457',
  password: 'correct horse battery staple 47',
  planKey: 'PROFESSIONAL',
  acceptedTerms: true,
  ipAddress: '198.18.0.42',
});

const session = await core.createSession(db.authPrisma, {
  userId: gym.userId,
  organizationId: gym.organizationId,
  type: 'WEB',
});
const { actor } = await core.resolveSession(db.authPrisma, session.token);
const ctx = { organizationId: gym.organizationId, userId: gym.userId };

const preview = await core.stageImport(ctx, actor.permissions, {
  bytes: readFileSync(file),
  filename: 'members.csv',
});

console.log('staged:', {
  rows: preview.totalRows,
  valid: preview.validRows,
  duplicates: preview.duplicateRows,
  invalid: preview.invalidRows,
  memberships: preview.membership.rows,
  live: preview.membership.live,
  billed: preview.membership.totalAmount,
  collected: preview.membership.paidAmount,
  owed: preview.membership.dueAmount,
  plans: preview.membership.plansToCreate,
});

let guard = 0;
for (;;) {
  const result = await core.commitImport(ctx, actor.permissions, {
    importId: preview.importId,
    includeDuplicates: true,
    batchSize: 100,
  });
  console.log('commit:', result.created, 'members,', result.membershipsCreated, 'memberships');
  if (!result.hasMore || (guard += 1) > 30) break;
}

console.log('\nSESSION_TOKEN=' + session.token);
console.log('ORG=' + gym.organizationId);
console.log('EMAIL=' + email);
process.exit(0);
