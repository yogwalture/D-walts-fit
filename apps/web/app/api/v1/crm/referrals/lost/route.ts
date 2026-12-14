import { NextResponse } from 'next/server';
import { markReferralLostInput } from '@gym/contracts';
import { markReferralLost } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const POST = route(
  { permission: 'crm.referral.create', schema: markReferralLostInput },
  async ({ input, actor, ipAddress }) => {
    const result = await markReferralLost(tenantOf(actor), actor.permissions, input, { ipAddress });
    return NextResponse.json({ data: result });
  },
);
