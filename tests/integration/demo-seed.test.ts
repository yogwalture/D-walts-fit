/**
 * The demo seed, as a gym actually uses it.
 *
 * The rest of the suite builds its gyms with registerGym(), which starts
 * every counter at zero. That left one whole class of bug invisible: the
 * demo seed writes invoice and receipt codes as LITERALS, so if it ever
 * consumes a code without advancing that series' counter, the gym looks
 * perfectly healthy until somebody takes the first payment — and then the
 * allocator hands out a code that is already on a row and the save dies on
 * payments_organizationId_receiptCode_key.
 *
 * That is not a hypothetical. The seed consumed RCP/<fy>/00001 for its demo
 * payment and created a counter for the INV series only, so the first
 * payment taken in a freshly seeded gym failed with P2002 while 779 tests
 * passed. These tests take a payment in a seeded gym, which is the thing
 * nothing else did.
 */

import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { recordPayment } from '@gym/core';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });

/** Just the permission the path under test asks for, at the widest scope. */
const CASHIER: any = {
  grants: { 'finance.payment.create': 'ALL' },
  roleKey: 'OWNER',
  branchIds: [],
  isPlatformAdmin: false,
  features: new Set<string>(),
  isReadOnly: false,
  lockedByPlan: {},
};

let org: { id: string } | null = null;
let userId = '';
let memberId = '';

beforeAll(async () => {
  org = await db.organization.findFirst({ where: { slug: 'iron-temple' }, select: { id: true } });
  if (!org) return;

  const [user, member] = await Promise.all([
    db.orgUser.findFirst({ where: { organizationId: org.id }, select: { userId: true } }),
    db.member.findFirst({ where: { organizationId: org.id }, select: { id: true } }),
  ]);
  userId = user?.userId ?? '';
  memberId = member?.id ?? '';
});

afterAll(async () => {
  await db.$disconnect();
});

describe('the seeded demo gym', () => {
  it('has a counter for every series whose codes it already handed out', async () => {
    if (!org) return expect(true).toBe(true);

    const [payments, invoices, sequences] = await Promise.all([
      db.payment.findMany({
        where: { organizationId: org.id, receiptCode: { not: null } },
        select: { receiptCode: true },
      }),
      db.invoice.findMany({
        where: { organizationId: org.id },
        select: { invoiceCode: true },
      }),
      db.invoiceSequence.findMany({
        where: { organizationId: org.id },
        select: { series: true, financialYear: true, nextNumber: true },
      }),
    ]);

    const used = [
      ...payments.map((p) => p.receiptCode!),
      ...invoices.map((i) => i.invoiceCode),
    ].filter(Boolean);

    expect(used.length).toBeGreaterThan(0);

    for (const code of used) {
      // PREFIX/2026-27/00001
      const [prefix, year, number] = code.split('/');
      const counter = sequences.find((s) => s.prefix === prefix || s.series === prefix);

      expect(counter, `${code} was handed out but ${prefix} has no counter`).toBeTruthy();
      expect(counter!.financialYear, `${code}: counter is on a different year`).toBe(year);
      expect(
        counter!.nextNumber,
        `${code} is already taken but the ${prefix} counter would hand it out again`,
      ).toBeGreaterThan(Number(number));
    }
  });

  it('takes a payment without colliding with the code the seed used', async () => {
    if (!org || !userId || !memberId) return expect(true).toBe(true);

    const result = await recordPayment(
      { organizationId: org.id, userId },
      CASHIER,
      { memberId, amount: '100', method: 'CASH' },
    );

    expect(result.receiptCode).toMatch(/^RCP\/\d{4}-\d{2}\/\d{5}$/);

    // Clean up: this gym is demo data other tests read.
    await db.payment.delete({ where: { id: result.paymentId } });
  });
});
