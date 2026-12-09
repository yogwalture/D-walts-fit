import { NextResponse } from 'next/server';
import { z } from 'zod';
import { branchInput, branchUpdateInput } from '@gym/contracts';
import { createBranch, listBranches, updateBranch } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route({ permission: 'org.branch.read' }, async ({ actor }) => {
  const rows = await listBranches(tenantOf(actor), actor.permissions);
  return NextResponse.json({ data: rows });
});

/** The plan's branch limit is enforced in the service, not here. */
export const POST = route(
  { permission: 'org.branch.create', schema: branchInput },
  async ({ input, actor, ipAddress }) => {
    const branch = await createBranch(
      tenantOf(actor),
      actor.permissions,
      {
        name: input.name,
        code: input.code,
        city: input.city,
        addressLine1: input.addressLine1,
        phone: input.phone,
        timezone: input.timezone,
        openingTime: input.openingTime,
        closingTime: input.closingTime,
      },
      { ipAddress },
    );
    return NextResponse.json({ data: branch }, { status: 201 });
  },
);

/**
 * Editing one.
 *
 * `updateBranch` has existed in the service, with its guards against
 * closing the primary branch or one that still has members training at
 * it, since branches were built. Nothing ever called it, so an address
 * typed wrong at registration could not be corrected — by anybody.
 */
export const PATCH = route(
  {
    permission: 'org.branch.update',
    schema: branchUpdateInput.extend({ id: z.string().uuid() }),
  },
  async ({ input, actor, ipAddress }) => {
    const { id, ...changes } = input;
    await updateBranch(tenantOf(actor), actor.permissions, id, changes, { ipAddress });
    return NextResponse.json({ data: { id } });
  },
);
