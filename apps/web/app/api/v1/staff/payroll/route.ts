import { NextResponse } from 'next/server';
import { openPayrollInput, payrollListQuery } from '@gym/contracts';
import { listPayrollRuns, openPayrollRun } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route(
  { permission: 'staff.payroll.read', source: 'query', schema: payrollListQuery },
  async ({ input, actor }) => {
    const rows = await listPayrollRuns(tenantOf(actor), actor.permissions, { year: input.year });
    return NextResponse.json({ data: rows });
  },
);

export const POST = route(
  { permission: 'staff.payroll.manage', schema: openPayrollInput },
  async ({ input, actor, ipAddress }) => {
    const result = await openPayrollRun(
      tenantOf(actor),
      actor.permissions,
      { periodMonth: input.periodMonth, periodYear: input.periodYear },
      { ipAddress },
    );
    // 200 rather than 201 when the month was already open: nothing was
    // created, and a manager opening the page twice has not made a run.
    return NextResponse.json({ data: result }, { status: result.created ? 201 : 200 });
  },
);
