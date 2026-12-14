import { NextResponse } from 'next/server';
import { markReadInput } from '@gym/contracts';
import { AppError, listMyNotifications, markNotificationsRead } from '@gym/core';
import { route } from '@/lib/handler';
import { memberContextOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

/**
 * A member's own announcements.
 *
 * The member id comes from the session, so there is no input through which
 * to ask for somebody else's.
 */
export const GET = route({ permission: 'self.notification.read' }, async ({ actor }) => {
  const ctx = memberContextOf(actor);
  if (!ctx.memberId) throw new AppError('FORBIDDEN', 'Sign in as a member.');

  const result = await listMyNotifications({ ...ctx, memberId: ctx.memberId });
  return NextResponse.json({ data: result });
});

export const POST = route(
  { permission: 'self.notification.read', schema: markReadInput },
  async ({ input, actor }) => {
    const ctx = memberContextOf(actor);
    if (!ctx.memberId) throw new AppError('FORBIDDEN', 'Sign in as a member.');

    const result = await markNotificationsRead({ ...ctx, memberId: ctx.memberId }, input);
    return NextResponse.json({ data: result });
  },
);
