import { NextResponse } from 'next/server';
import { replaceMemberListInput } from '@gym/contracts';
import { previewMemberListReplacement, replaceMemberList } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

/**
 * What archiving the list would do, before anything is archived.
 *
 * Behind the same permission as the action itself. A role that cannot empty
 * the list has no business being told how much the gym is owed.
 */
export const GET = route({ permission: 'members.member.purge' }, async ({ actor }) => {
  const preview = await previewMemberListReplacement(tenantOf(actor), actor.permissions);
  return NextResponse.json({ data: preview });
});

export const POST = route(
  { permission: 'members.member.purge', schema: replaceMemberListInput },
  async ({ input, actor, ipAddress }) => {
    const result = await replaceMemberList(tenantOf(actor), actor.permissions, input, {
      ipAddress,
    });
    return NextResponse.json({ data: result });
  },
);
