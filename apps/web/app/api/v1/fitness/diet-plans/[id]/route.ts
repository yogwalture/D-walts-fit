import { NextResponse } from 'next/server';
import { updateDietPlanInput } from '@gym/contracts';
import { getDietPlan, updateDietPlan } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route({ permission: 'fitness.diet.read' }, async ({ actor, params }) => {
  const plan = await getDietPlan(tenantOf(actor), actor.permissions, params.id!);
  return NextResponse.json({ data: plan });
});

export const PATCH = route(
  { permission: 'fitness.diet.manage', schema: updateDietPlanInput },
  async ({ input, actor, params, ipAddress }) => {
    const plan = await updateDietPlan(
      tenantOf(actor),
      actor.permissions,
      params.id!,
      input,
      { ipAddress },
    );
    return NextResponse.json({ data: plan });
  },
);
