import { NextResponse } from 'next/server';
import { createBannerInput } from '@gym/contracts';
import { createBanner, listBanners } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route({ permission: 'crm.banner.read' }, async ({ actor }) => {
  const rows = await listBanners(tenantOf(actor), actor.permissions);
  return NextResponse.json({ data: rows });
});

export const POST = route(
  { permission: 'crm.banner.manage', schema: createBannerInput },
  async ({ input, actor, ipAddress }) => {
    const result = await createBanner(tenantOf(actor), actor.permissions, input, { ipAddress });
    return NextResponse.json({ data: result }, { status: 201 });
  },
);
