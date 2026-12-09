import { NextResponse } from 'next/server';
import { gymProfileInput } from '@gym/contracts';
import { getGymProfile, updateGymProfile } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route({ permission: 'org.profile.read' }, async ({ actor }) => {
  const profile = await getGymProfile(tenantOf(actor), actor.permissions);
  return NextResponse.json({ data: profile });
});

export const PATCH = route(
  { permission: 'org.profile.update', schema: gymProfileInput },
  async ({ input, actor, ipAddress }) => {
    const profile = await updateGymProfile(tenantOf(actor), actor.permissions, input, {
      ipAddress,
    });
    return NextResponse.json({ data: profile });
  },
);
