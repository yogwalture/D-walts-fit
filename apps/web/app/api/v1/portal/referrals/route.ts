import { NextResponse } from 'next/server';
import { referFriendInput } from '@gym/contracts';
import { AppError, myReferrals, referFriendAsMember } from '@gym/core';
import { route } from '@/lib/handler';
import { memberContextOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

/**
 * A member's own referrals.
 *
 * The referring member comes from the session, so there is no input through
 * which to credit a referral to somebody else, or to read theirs.
 */
export const GET = route({ permission: 'self.referral.read' }, async ({ actor }) => {
  const ctx = memberContextOf(actor);
  if (!ctx.memberId) throw new AppError('FORBIDDEN', 'Sign in as a member.');

  const result = await myReferrals(ctx, actor.permissions);
  return NextResponse.json({ data: result });
});

export const POST = route(
  { permission: 'self.referral.create', schema: referFriendInput },
  async ({ input, actor, ipAddress }) => {
    const ctx = memberContextOf(actor);
    if (!ctx.memberId) throw new AppError('FORBIDDEN', 'Sign in as a member.');

    const result = await referFriendAsMember(ctx, actor.permissions, input, { ipAddress });
    return NextResponse.json({ data: result }, { status: 201 });
  },
);
