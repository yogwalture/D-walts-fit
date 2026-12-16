import type { Metadata } from 'next';
import { listBanners } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { Badge, Card, DataTable, EmptyState, PageHeader, shortDate } from '@/components/ui';
import { BannerComposer } from './composer';
import { RetireButton } from './retire-button';

export const metadata: Metadata = { title: 'Banners' };
export const dynamic = 'force-dynamic';

const AUDIENCE_LABEL: Record<string, string> = {
  all: 'Everyone',
  active: 'Active members',
  expiring: 'Expiring this week',
  lapsed: 'Lapsed this week',
  expired: 'Expired',
  unpaid: 'Owes money',
  demo: 'On a trial',
};

// The badge tones the kit actually defines, not invented names: an unknown
// tone falls back to neutral silently, so a typo here would ship as four
// identical grey chips and look deliberate.
const STATE_TONE: Record<string, 'active' | 'expiring' | 'neutral'> = {
  live: 'active',
  scheduled: 'expiring',
  ended: 'neutral',
  retired: 'neutral',
};

// One word each. The status column is narrow on a laptop and narrower on a
// tablet, and "Live now" was wrapping to two lines inside a pill.
const STATE_LABEL: Record<string, string> = {
  live: 'Live',
  scheduled: 'Scheduled',
  ended: 'Finished',
  retired: 'Retired',
};

/**
 * Promotional banners.
 *
 * An offer with an end date, shown on the home screen of the members it
 * applies to. The difference from an announcement is stated on the page,
 * because a gym that sends the same announcement four times to keep an offer
 * visible teaches its members to stop reading announcements.
 */
export default async function BannersPage() {
  const { session, actor, ctx } = await requireActor('/crm/banners');

  const canManage = holds(session, 'crm.banner.manage');
  const banners = await listBanners(ctx, actor.permissions);
  const liveCount = banners.filter((banner) => banner.state === 'live').length;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="Banners"
        subtitle="An offer that sits on your members' home screen until it expires, then takes itself down."
      />

      {canManage ? (
        <BannerComposer />
      ) : (
        <p className="card p-5 text-base text-ink-muted">
          Your role can see what members are being shown, but not change it.
        </p>
      )}

      <Card
        title="Your banners"
        description={
          liveCount === 0
            ? 'Nothing is showing to members at the moment.'
            : `${liveCount} showing to members now.`
        }
        padded={false}
      >
        <DataTable
          rows={banners}
          columns={[
            {
              key: 'title',
              header: 'Banner',
              cell: (banner) => (
                <span>
                  <span className="font-medium text-ink">{banner.title}</span>
                  {banner.body && (
                    <span className="mt-0.5 block text-sm text-ink-muted">{banner.body}</span>
                  )}
                </span>
              ),
            },
            {
              key: 'audience',
              header: 'Who sees it',
              cell: (banner) => AUDIENCE_LABEL[banner.audience] ?? banner.audience,
              hideOnMobile: true,
            },
            {
              key: 'dates',
              header: 'Runs',
              cell: (banner) => (
                <span className="whitespace-nowrap">
                  {shortDate(banner.startsOn)} → {shortDate(banner.endsOn)}
                </span>
              ),
              hideOnMobile: true,
            },
            {
              key: 'state',
              header: 'Status',
              cell: (banner) => (
                <Badge tone={STATE_TONE[banner.state] ?? 'neutral'}>
                  <span className="whitespace-nowrap">
                    {STATE_LABEL[banner.state] ?? banner.state}
                  </span>
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: '',
              align: 'right',
              cell: (banner) =>
                canManage && banner.isActive ? (
                  <RetireButton id={banner.id} title={banner.title} />
                ) : null,
            },
          ]}
          empty={
            <EmptyState
              title="No banners yet"
              description="A banner is an offer with a start and an end date. Unlike an announcement, you write it once and it stops showing itself when the offer is over."
            />
          }
        />
      </Card>
    </div>
  );
}
