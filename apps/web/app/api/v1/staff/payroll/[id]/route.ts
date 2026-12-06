import { NextResponse } from 'next/server';
import { z } from 'zod';
import { payrollItemInput } from '@gym/contracts';
import {
  approvePayrollRun,
  cancelPayrollRun,
  getPayrollRun,
  markPayrollPaid,
  updatePayrollItem,
} from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route({ permission: 'staff.payroll.read' }, async ({ params, actor }) => {
  const result = await getPayrollRun(tenantOf(actor), actor.permissions, params.id!);
  return NextResponse.json({ data: result });
});

/**
 * One endpoint, three verbs, because they are three states of one run and
 * the alternative is three routes that each have to re-check the same thing.
 */
const action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve') }),
  z.object({
    action: z.literal('pay'),
    paidOn: z.string().optional(),
    method: z.string().optional(),
  }),
  payrollItemInput.extend({ action: z.literal('line') }),
]);

export const PATCH = route(
  { permission: 'staff.payroll.manage', schema: action },
  async ({ input, actor, params, ipAddress }) => {
    if (input.action === 'approve') {
      const result = await approvePayrollRun(tenantOf(actor), actor.permissions, params.id!, {
        ipAddress,
      });
      return NextResponse.json({ data: result });
    }

    if (input.action === 'pay') {
      const result = await markPayrollPaid(
        tenantOf(actor),
        actor.permissions,
        { runId: params.id!, paidOn: input.paidOn, method: input.method },
        { ipAddress },
      );
      return NextResponse.json({ data: result });
    }

    const result = await updatePayrollItem(
      tenantOf(actor),
      actor.permissions,
      {
        itemId: input.itemId,
        baseSalary: input.baseSalary,
        commission: input.commission,
        bonus: input.bonus,
        deductions: input.deductions,
        daysPresent: input.daysPresent,
        notes: input.notes,
      },
      { ipAddress },
    );
    return NextResponse.json({ data: result });
  },
);

export const DELETE = route(
  { permission: 'staff.payroll.manage' },
  async ({ actor, params, ipAddress }) => {
    const result = await cancelPayrollRun(tenantOf(actor), actor.permissions, params.id!, {
      ipAddress,
    });
    return NextResponse.json({ data: result });
  },
);
