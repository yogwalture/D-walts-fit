import type { Metadata } from 'next';
import Link from 'next/link';
import { listReferrals, getReferralSummary } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import {
  Badge,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  StatTile,
  shortDate,
} from '@/components/ui';
import { ReferralActions } from './referral-actions';

export const metadata: Metadata = { title: 'Referrals' };
export const dynamic = 'force-dynamic';

const STATUSES = ['JOINED', 'PENDING', 'REWARDED', 'LOST'] as const;

const TONES: Record<string, 'active' | 'expiring' | 'expired' | 'frozen' | 'neutral'> = {
  PENDING: 'frozen',
  JOINED: 'expiring',
  REWARDED: 'active',
  LOST: 'expired',
};

const LABELS: Record<string, string> = {
  PENDING: 'not joined yet',
  JOINED: 'reward due',
  REWARDED: 'rewarded',
  LOST: 'did not join',
};

/** A week of free training is what most gyms here actually give. */
const DEFAULT_REWARD_DAYS = 7;

/**
 * Referrals.
 *
 * The default view is the ones that have joined and not been paid, because
 * that is the only part of a referral scheme that goes wrong: a member who
 * was promised something, earned it, and had to ask twice. Everything else
 * on this page is context for that queue.
 */
export default async function ReferralsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, actor, ctx } = await requireActor('/crm/referrals');
  const params = await searchParams;

  const one = (key: string): string | undefined =>
    typeof params[key] === 'string' ? (params[key] as string) : undefined;

  const requested = one('status');
  const status = (STATUSES as readonly string[]).includes(requested ?? '')
    ? (requested as (typeof STATUSES)[number])
    : undefined;
  const page = Math.max(1, Number(one('page') ?? 1) || 1);

  const [{ rows, total }, summary] = await Promise.all([
    listReferrals(ctx, actor.permissions, { page, pageSize: 25, status }),
    getReferralSummary(ctx, actor.permissions),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / 25));
  const canReward = holds(session, 'crm.referral.reward');

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="Referrals"
        subtitle={
          summary.joined > 0
            ? `${summary.joined} ${summary.joined === 1 ? 'reward is' : 'rewards are'} due`
            : `${total.toLocaleString('en-IN')} in this view`
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <Link href="/crm/referrals?status=JOINED" className="block">
          <StatTile
            label="Rewards due"
            value={summary.joined}
            tone={summary.joined > 0 ? 'warn' : 'good'}
            hint="Joined, not yet paid"
          />
        </Link>
        <Link href="/crm/referrals?status=PENDING" className="block">
          <StatTile label="Waiting" value={summary.pending} hint="Named, not joined yet" />
        </Link>
        <Link href="/crm/referrals?status=REWARDED" className="block">
          <StatTile label="Rewarded" value={summary.rewarded} tone="good" hint="All time" />
        </Link>
        <StatTile
          label="Free days given"
          value={summary.rewardDaysGiven}
          hint="What the scheme has cost"
        />
      </div>

      <nav className="flex flex-wrap gap-1.5" aria-label="Filter referrals">
        <Link
          href="/crm/referrals"
          aria-current={!status ? 'page' : undefined}
          className={
            !status
              ? 'min-h-[2.75rem] rounded-control bg-accent px-3.5 py-2.5 text-sm font-medium text-accent-ink'
              : 'min-h-[2.75rem] rounded-control border border-line px-3.5 py-2.5 text-sm font-medium text-ink-muted hover:bg-canvas'
          }
        >
          Everything
        </Link>
        {STATUSES.map((value) => (
          <Link
            key={value}
            href={`/crm/referrals?status=${value}`}
            aria-current={status === value ? 'page' : undefined}
            className={
              status === value
                ? 'min-h-[2.75rem] rounded-control bg-accent px-3.5 py-2.5 text-sm font-medium capitalize text-accent-ink'
                : 'min-h-[2.75rem] rounded-control border border-line px-3.5 py-2.5 text-sm font-medium capitalize text-ink-muted hover:bg-canvas'
            }
          >
            {LABELS[value]}
          </Link>
        ))}
      </nav>

      <Card padded={false}>
        <DataTable
          rows={rows}
          empty={
            <EmptyState
              title={status === 'JOINED' ? 'No rewards waiting' : 'No referrals in this view'}
              description={
                status === 'JOINED'
                  ? 'Every member who sent somebody has been paid.'
                  : 'Open a member and record a referral when they name a friend — it is the cheapest way a gym grows.'
              }
            />
          }
          columns={[
            {
              key: 'friend',
              header: 'Referred',
              cell: (row) => (
                <div className="min-w-0">
                  <p className="truncate text-ink">{row.friendName}</p>
                  <a
                    href={`tel:+91${row.friendPhone}`}
                    className="text-sm tabular-nums text-ink-subtle hover:underline"
                  >
                    {row.friendPhone}
                  </a>
                </div>
              ),
            },
            {
              key: 'referrer',
              header: 'By',
              cell: (row) => (
                <Link
                  href={`/members/${row.referrer.id}`}
                  className="text-ink-muted hover:underline"
                >
                  {row.referrer.name}
                </Link>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              cell: (row) => (
                <Badge tone={TONES[row.status] ?? 'neutral'}>{LABELS[row.status]}</Badge>
              ),
            },
            {
              key: 'reward',
              header: 'Reward',
              hideOnMobile: true,
              cell: (row) =>
                row.rewardDays ? (
                  <span className="tabular-nums text-ink-muted">
                    {row.rewardDays} {row.rewardDays === 1 ? 'day' : 'days'}
                    {row.rewardedAt ? ` · ${shortDate(row.rewardedAt)}` : ''}
                  </span>
                ) : (
                  <span className="text-ink-subtle">—</span>
                ),
            },
            {
              key: 'actions',
              header: '',
              align: 'right',
              cell: (row) => (
                <ReferralActions
                  referralId={row.id}
                  status={row.status}
                  friendName={row.friendName}
                  defaultRewardDays={DEFAULT_REWARD_DAYS}
                  canReward={canReward}
                />
              ),
            },
          ]}
        />
      </Card>

      {totalPages > 1 && (
        <nav className="flex items-center justify-between" aria-label="Pagination">
          <Link
            href={`/crm/referrals?${status ? `status=${status}&` : ''}page=${page - 1}`}
            className={page > 1 ? 'btn-ghost' : 'btn-ghost pointer-events-none opacity-40'}
          >
            Previous
          </Link>
          <span className="text-sm text-ink-muted">
            Page {page} of {totalPages}
          </span>
          <Link
            href={`/crm/referrals?${status ? `status=${status}&` : ''}page=${page + 1}`}
            className={page < totalPages ? 'btn-ghost' : 'btn-ghost pointer-events-none opacity-40'}
          >
            Next
          </Link>
        </nav>
      )}
    </div>
  );
}
