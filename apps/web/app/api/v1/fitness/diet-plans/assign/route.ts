import { NextResponse } from 'next/server';
import { assignDietPlanInput } from '@gym/contracts';
import { assignDietPlan } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const POST = route(
  { permission: 'fitness.diet.assign', schema: assignDietPlanInput },
  async ({ input, actor, ipAddress }) => {
    const assignment = await assignDietPlan(
      tenantOf(actor),
      actor.permissions,
      input,
      { ipAddress },
    );
    return NextResponse.json({ data: assignment }, { status: 201 });
  },
);
