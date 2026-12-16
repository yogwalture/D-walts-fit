import type { Metadata } from 'next';
import Link from 'next/link';
import { AppError, myReferrals } from '@gym/core';
import { requireActor } from '@/lib/current-session';
import { memberContextOf } from '@/lib/tenant';
import { Badge, Card, EmptyState } from '@/components/ui';
import { ReferForm } from './refer-form';

export const metadata: Metadata = { title: 'Refer a friend' };
export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Gym will call them',
  JOINED: 'They joined',
  REWARDED: 'Reward given',
  LOST: 'Did not join',
};

const STATUS_TONE: Record<string, 'active' | 'expiring' | 'expired' | 'neutral'> = {
  PENDING: 'expiring',
  JOINED: 'active',
  REWARDED: 'active',
  LOST: 'neutral',
};

const asDate = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Refer and earn, from the member's side.
 *
 * The whole reason referral schemes get dropped is that nobody can prove
 * what they are owed. A member says they sent their brother in March, the
 * gym has no record, and the argument ends the scheme. This page is that
 * record, kept on the member's own phone: who they sent, what happened, and
 * what the gym actually gave.
 *
 * The reward is days on their membership, so it is shown as days and not as
 * a points balance. A gym that issues points owes a debt it has to honour
 * later; days are redeemed the moment they are granted.
 */
export default async function ReferPage() {
  const { actor } = await requireActor('/my/refer');
  const ctx = memberContextOf(actor);
  if (!ctx.memberId) throw new AppError('FORBIDDEN', 'Sign in as a member.');

  const mine = await myReferrals(ctx, actor.permissions);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Refer a friend</h1>
        <p className="text-base text-ink-muted">
          {mine.daysEarned > 0
            ? `${mine.daysEarned} free ${mine.daysEarned === 1 ? 'day' : 'days'} earned so far`
            : 'Free days on your membership when somebody you send joins'}
        </p>
      </div>

      <ReferForm canReferMore={mine.canReferMore} />

      <Card title="People you have referred" padded={false}>
        {mine.rows.length === 0 ? (
          <EmptyState
            title="Nobody yet"
            description="Anybody you refer shows up here with what happened, so there is never a question about what you are owed."
          />
        ) : (
          <ul className="divide-y divide-line">
            {mine.rows.map((row) => (
              <li key={row.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{row.friendName}</p>
                  <p className="text-sm text-ink-muted">
                    {row.friendPhone} · referred {asDate(row.createdAt)}
                  </p>
                  {row.rewardDays ? (
                    <p className="mt-0.5 text-sm text-ink">
                      {row.rewardDays} free {row.rewardDays === 1 ? 'day' : 'days'} added to your
                      membership
                    </p>
                  ) : null}
                </div>
                <Badge tone={STATUS_TONE[row.status] ?? 'neutral'}>
                  {STATUS_LABEL[row.status] ?? row.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="px-1 text-sm text-ink-subtle">
        The gym decides what each referral is worth and when it is given.{' '}
        <Link href="/my" className="underline">
          Back to your gym
        </Link>
      </p>
    </div>
  );
}
