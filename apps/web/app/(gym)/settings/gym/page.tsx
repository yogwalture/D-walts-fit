import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getGymProfile } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { PageHeader } from '@/components/ui';
import { GymProfileForm } from './form';
import { BrandingCard } from './branding-card';

export const metadata: Metadata = { title: 'Gym details' };
export const dynamic = 'force-dynamic';

/**
 * The gym's own details.
 *
 * Until this existed there was no way to change the name a gym registered
 * under, and no way to enter a GSTIN — which the invoice code has been
 * reading, and finding empty, since the first tax invoice it produced.
 */
export default async function GymDetailsPage() {
  const { session, actor, ctx } = await requireActor('/settings/gym');
  if (!holds(session, 'org.profile.read')) notFound();

  const profile = await getGymProfile(ctx, actor.permissions);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Gym details"
        subtitle="Your name and address as they appear to members and on every invoice."
      />
      <GymProfileForm profile={profile} canEdit={holds(session, 'org.profile.update')} />

      <BrandingCard
        gymName={profile.name}
        accentColor={profile.accentColor}
        logoUpdatedAt={profile.logoUpdatedAt}
        canEdit={holds(session, 'org.profile.update')}
      />
    </div>
  );
}
