import { NextResponse } from 'next/server';
import { quoteMembershipInput } from '@gym/contracts';
import { quotePlan } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

/**
 * What a membership would cost, without selling it.
 *
 * The desk gets a running total while it picks a plan and types a coupon,
 * so nobody has to complete a sale to discover the price — and a code that
 * has expired says so while the member is still standing there, rather than
 * at the moment the money is taken.
 *
 * Read-only by construction: this shares the sale's discount rules but not
 * its bookkeeping, so quoting never spends a single-use coupon. Priced at
 * the same permission as the sale, because a price with a negotiated
 * discount on it is commercial information.
 */
export const POST = route(
  { permission: 'memberships.subscription.create', schema: quoteMembershipInput },
  async ({ input, actor }) => {
    const quote = await quotePlan(tenantOf(actor), {
      planId: input.planId,
      discountCode: input.discountCode,
      overridePrice: input.overridePrice,
      startDate: input.startDate,
    });
    return NextResponse.json({ data: quote }, { status: 200 });
  },
);
