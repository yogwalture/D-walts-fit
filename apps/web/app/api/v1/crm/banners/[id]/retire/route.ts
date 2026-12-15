import { NextResponse } from 'next/server';
import { retireBanner } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const POST = route(
  { permission: 'crm.banner.manage' },
  async ({ actor, ipAddress, params }) => {
    const id = String(params?.id ?? '');
    const result = await retireBanner(tenantOf(actor), actor.permissions, id, { ipAddress });
    return NextResponse.json({ data: result });
  },
);
