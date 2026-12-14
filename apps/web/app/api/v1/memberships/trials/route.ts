import { NextResponse } from 'next/server';
import { startDemoInput } from '@gym/contracts';
import { startDemoMembership } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const POST = route(
  { permission: 'memberships.subscription.create', schema: startDemoInput },
  async ({ input, actor, ipAddress }) => {
    const trial = await startDemoMembership(
      tenantOf(actor),
      actor.permissions,
      {
        memberId: input.memberId,
        planId: input.planId,
        days: input.days,
        branchId: input.branchId,
        notes: input.notes,
      },
      { ipAddress },
    );
    return NextResponse.json({ data: trial }, { status: 201 });
  },
);
