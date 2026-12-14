import { NextResponse } from 'next/server';
import { createDietPlanInput } from '@gym/contracts';
import { createDietPlan, listDietPlans } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route({ permission: 'fitness.diet.read' }, async ({ actor }) => {
  const rows = await listDietPlans(tenantOf(actor), actor.permissions);
  return NextResponse.json({ data: rows });
});

export const POST = route(
  { permission: 'fitness.diet.manage', schema: createDietPlanInput },
  async ({ input, actor, ipAddress }) => {
    const plan = await createDietPlan(tenantOf(actor), actor.permissions, input, { ipAddress });
    return NextResponse.json({ data: plan }, { status: 201 });
  },
);
