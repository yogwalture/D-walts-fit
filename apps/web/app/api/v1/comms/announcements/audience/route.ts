import { NextResponse } from 'next/server';
import { audienceQuery } from '@gym/contracts';
import { countAudience } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

/** How many members an audience reaches, before anything is sent. */
export const GET = route(
  { permission: 'comms.campaign.create', source: 'query', schema: audienceQuery },
  async ({ input, actor }) => {
    const count = await countAudience(tenantOf(actor), actor.permissions, {
      audience: input.audience,
      branchId: input.branchId,
    });
    return NextResponse.json({ data: { count } });
  },
);
