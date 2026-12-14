import { NextResponse } from 'next/server';
import { markReferralJoinedInput } from '@gym/contracts';
import { markReferralJoined } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const POST = route(
  { permission: 'crm.referral.create', schema: markReferralJoinedInput },
  async ({ input, actor, ipAddress }) => {
    const result = await markReferralJoined(tenantOf(actor), actor.permissions, input, {
      ipAddress,
    });
    return NextResponse.json({ data: result });
  },
);
