/**
 * What it costs to find out who is asking.
 *
 * Every authenticated page and every API call begins by resolving the
 * session: who the user is, which gym they are acting in, what their role
 * allows, what their plan includes. That is unavoidable work. What was
 * avoidable was doing it in eight sequential round trips.
 *
 * The session row, then the memberships, then a tenant block that handed
 * four queries to `Promise.all` -- which reads as concurrent and is not,
 * because a transaction is pinned to one connection and the query engine
 * sends statements down it in turn. Eight trips, on every request, to a
 * database that answers from Singapore at ~350 ms. Close to three seconds
 * of waiting before a page had begun its own work.
 *
 * It is three now, and two of those happen at the same time as each other.
 * These tests hold that down, because the figure that matters is what
 * reaches the wire and nothing else in the suite would notice it changing.
 */

import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { authPrisma } from '@gym/db';
import {
  registerGym,
  createSession,
  resolveSession,
  inviteStaff,
  acceptInvitation,
  AppError,
} from '@gym/core';
import { nextTestAddress } from '../support/addresses';
import { statementsDuring } from '../support/statements';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);

let gym: Awaited<ReturnType<typeof registerGym>>;
let token: string;

const createdOrgIds: string[] = [];
const createdEmails: string[] = [];

beforeAll(async () => {
  const email = `sess.${unique()}@example.com`;
  createdEmails.push(email);

  gym = await registerGym({
    gymName: `Session Gym ${unique()}`,
    ownerName: 'Session Owner',
    email,
    phone: '9876580000',
    password: 'correct horse battery staple 47',
    planKey: 'PROFESSIONAL',
    acceptedTerms: true,
    ipAddress: nextTestAddress(),
  });
  createdOrgIds.push(gym.organizationId);

  const session = await createSession(authPrisma, {
    userId: gym.userId,
    organizationId: gym.organizationId,
    type: 'WEB',
  });
  token = session.token;
});

afterAll(async () => {
  await db.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
  await db.user.deleteMany({ where: { email: { in: createdEmails } } });
  await db.$disconnect();
});

describe('resolving a session is three round trips, not eight', () => {
  it('sends three statements of work, whatever else it does', async () => {
    const { result, statements } = await statementsDuring(() =>
      resolveSession(authPrisma, token),
    );

    expect(
      statements.length,
      `resolving a session should send three statements, not ${statements.length}:\n${statements.join('\n---\n')}`,
    ).toBe(3);

    // And it is still a resolved session, not an accidentally empty one.
    expect(result.actor.organizationId).toBe(gym.organizationId);
    expect(result.view.role?.key).toBe('GYM_OWNER');
    expect(Object.keys(result.actor.permissions.grants).length).toBeGreaterThan(20);
  });

  it('reads the role, branches, overrides, gym, member and plan in one of them', async () => {
    const { statements } = await statementsDuring(() => resolveSession(authPrisma, token));

    const combined = statements.find((sql) => sql.includes('role_permissions'));
    expect(combined, 'the tenant read should be one statement').toBeTruthy();
    for (const table of [
      'role_permissions',
      'org_user_branches',
      'user_permission_overrides',
      'organizations',
      'members',
      'tenant_subscriptions',
    ]) {
      expect(combined, `${table} should be read in the same statement`).toContain(table);
    }
  });

  it('still returns everything the page needs', async () => {
    const { view, actor } = await resolveSession(authPrisma, token);

    expect(view.organization?.name).toContain('Session Gym');
    expect(view.organization?.branding.primaryColor).toBeTruthy();
    expect(view.memberships.length).toBe(1);
    expect(view.memberships[0]!.organizationId).toBe(gym.organizationId);
    expect(actor.permissions.features.size).toBeGreaterThan(0);
    expect(actor.permissions.isReadOnly).toBe(false);
  });
});

describe('the checks that moved inside the query are still checks', () => {
  it('refuses somebody whose membership was revoked, and tells them nothing else', async () => {
    const staffEmail = `sess.staff.${unique()}@example.com`;
    createdEmails.push(staffEmail);

    const role = await db.role.findFirstOrThrow({
      where: { organizationId: null, key: 'RECEPTIONIST' },
    });
    const invitation = await inviteStaff({
      organizationId: gym.organizationId,
      email: staffEmail,
      fullName: 'Leaving Soon',
      roleId: role.id,
      branchIds: [],
      invitedByUserId: gym.userId,
    });
    await acceptInvitation({
      token: invitation.token,
      fullName: 'Leaving Soon',
      password: 'correct horse battery staple 47',
    });

    const staffUser = await db.user.findFirstOrThrow({ where: { email: staffEmail } });
    const staffSession = await createSession(authPrisma, {
      userId: staffUser.id,
      organizationId: gym.organizationId,
      type: 'WEB',
    });

    // It works while they are on the team.
    const before = await resolveSession(authPrisma, staffSession.token);
    expect(before.view.role?.key).toBe('RECEPTIONIST');

    // Then the membership is revoked, with the session still alive.
    await db.orgUser.updateMany({
      where: { userId: staffUser.id, organizationId: gym.organizationId },
      data: { status: 'SUSPENDED' },
    });

    await expect(resolveSession(authPrisma, staffSession.token)).rejects.toThrow(
      /access to this gym has been removed/i,
    );
  });

  it('refuses a suspended gym', async () => {
    await db.organization.update({
      where: { id: gym.organizationId },
      data: { status: 'SUSPENDED' },
    });

    try {
      await expect(resolveSession(authPrisma, token)).rejects.toThrow(AppError);
      await expect(resolveSession(authPrisma, token)).rejects.toThrow(/suspended/i);
    } finally {
      await db.organization.update({
        where: { id: gym.organizationId },
        data: { status: 'ACTIVE' },
      });
    }
  });
});
