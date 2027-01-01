import type { Metadata } from 'next';
import Link from 'next/link';
import { previewMemberListReplacement } from '@gym/core';
import { requireActor } from '@/lib/current-session';
import { Card, PageHeader, StatTile, rupees } from '@/components/ui';
import { ReplaceForm } from './replace-form';

export const metadata: Metadata = { title: 'Replace the member list' };
export const dynamic = 'force-dynamic';

/**
 * Replacing the member list.
 *
 * Its own screen in Settings rather than a button on the member list,
 * because it is not a member-list operation — it is a thing you do once,
 * when the gym is moving onto the platform or a bad import has to be undone.
 *
 * The page leads with what survives, not with what goes. The fear an owner
 * brings to this screen is "will I lose my payment history", and the answer
 * is no; saying so first is what lets them read the rest.
 */
export default async function ReplaceMemberListPage() {
  const { actor, ctx } = await requireActor('/settings/member-list');
  const preview = await previewMemberListReplacement(ctx, actor.permissions);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title="Replace the member list"
        subtitle="Archive everyone currently on the list, so a new file imports cleanly."
      />

      <Card
        title="What stays"
        description="Archiving is not deleting. None of this is touched."
      >
        <div className="grid grid-cols-3 gap-3 px-5 py-4">
          <StatTile label="Invoices" value={preview.invoicesKept.toLocaleString('en-IN')} hint="Kept in full" />
          <StatTile label="Payments" value={preview.paymentsKept.toLocaleString('en-IN')} hint="Kept in full" />
          <StatTile
            label="Check-ins"
            value={preview.attendanceKept.toLocaleString('en-IN')}
            hint="Kept in full"
          />
        </div>
        <p className="border-t border-line px-5 py-3.5 text-sm text-ink-muted">
          Your collection totals, GST figures and reports read from these, so they stay correct.
          Archived members keep their link to their own payments, and can be restored if this
          turns out to be a mistake.
        </p>
      </Card>

      <Card
        title="What is archived"
        description="These members come off the list. They are hidden, not removed."
      >
        <div className="grid grid-cols-3 gap-3 px-5 py-4">
          <StatTile
            label="Members"
            value={preview.members.toLocaleString('en-IN')}
            hint="Come off the list"
            tone={preview.members > 0 ? 'warn' : 'default'}
          />
          <StatTile
            label="Live memberships"
            value={preview.withLiveMembership.toLocaleString('en-IN')}
            hint="Cancelled"
            tone={preview.withLiveMembership > 0 ? 'warn' : 'default'}
          />
          <StatTile
            label="Still owed"
            value={rupees(preview.outstandingTotal)}
            hint="Archiving does not collect it"
            tone={Number(preview.outstandingTotal) > 0 ? 'warn' : 'default'}
          />
        </div>
        {preview.withLiveMembership > 0 && (
          <p className="border-t border-line px-5 py-3.5 text-sm text-ink-muted">
            {preview.withLiveMembership.toLocaleString('en-IN')}{' '}
            {preview.withLiveMembership === 1 ? 'person has a membership' : 'people have memberships'}{' '}
            that have not run out. Those memberships are cancelled. If these are the same people
            who will be in the new file, import it first and check it against{' '}
            <Link href="/members" className="underline">
              the current list
            </Link>{' '}
            before you archive anything.
          </p>
        )}
      </Card>

      <ReplaceForm preview={preview} />

      <p className="px-1 text-sm text-ink-subtle">
        Every replacement is written to the{' '}
        <Link href="/settings/audit" className="underline">
          activity log
        </Link>{' '}
        with who did it and how many members it covered.
      </p>
    </div>
  );
}
