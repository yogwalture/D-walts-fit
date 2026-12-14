import { NextResponse } from 'next/server';
import { recordReferralInput, referralListQuery } from '@gym/contracts';
import { listReferrals, recordReferral, getReferralSummary } from '@gym/core';
import { route, paged } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route(
  { permission: 'crm.referral.read', source: 'query', schema: referralListQuery },
  async ({ input, actor }) => {
    const tenant = tenantOf(actor);
    const [list, summary] = await Promise.all([
      listReferrals(tenant, actor.permissions, {
        page: input.page,
        pageSize: input.pageSize,
        status: input.status,
        referrerMemberId: input.referrerMemberId,
      }),
      getReferralSummary(tenant, actor.permissions, {
        referrerMemberId: input.referrerMemberId,
      }),
    ]);
    return NextResponse.json(
      { ...paged(list.rows, list.total, input.page, input.pageSize), summary },
      { status: 200 },
    );
  },
);

export const POST = route(
  { permission: 'crm.referral.create', schema: recordReferralInput },
  async ({ input, actor, ipAddress }) => {
    const referral = await recordReferral(tenantOf(actor), actor.permissions, input, { ipAddress });
    return NextResponse.json({ data: referral }, { status: 201 });
  },
);
