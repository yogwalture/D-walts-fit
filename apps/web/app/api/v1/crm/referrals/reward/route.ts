import { NextResponse } from 'next/server';
import { grantReferralRewardInput } from '@gym/contracts';
import { grantReferralReward } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const POST = route(
  { permission: 'crm.referral.reward', schema: grantReferralRewardInput },
  async ({ input, actor, ipAddress }) => {
    const result = await grantReferralReward(tenantOf(actor), actor.permissions, input, {
      ipAddress,
    });
    return NextResponse.json({ data: result });
  },
);
