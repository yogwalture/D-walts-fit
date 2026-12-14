import type { Metadata } from 'next';
import { listSentAnnouncements } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { Card, DataTable, EmptyState, PageHeader } from '@/components/ui';
import { ComposeAnnouncement } from './compose';

export const metadata: Metadata = { title: 'Announcements' };
export const dynamic = 'force-dynamic';

/**
 * In-app announcements to members, and what has already gone out.
 *
 * The history shows how many have read each one, which is the only honest
 * measure of whether an announcement worked. "Sent to 400" says nothing.
 */
export default async function AnnouncementsPage() {
  const { session, actor, ctx } = await requireActor('/communication/announcements');

  const canSend = holds(session, 'comms.campaign.create');
  const sent = holds(session, 'comms.history.read')
    ? await listSentAnnouncements(ctx, actor.permissions)
    : [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Announcements"
        subtitle="A note inside your members' app. No gateway, no credits, no approval to wait for."
      />

      {canSend ? (
        <ComposeAnnouncement />
      ) : (
        <p className="card p-5 text-base text-ink-muted">
          Your role does not allow sending announcements.
        </p>
      )}

      <Card title="Already sent" padded={false}>
        <DataTable
          rows={sent}
          empty={
            <EmptyState
              title="Nothing sent yet"
              description="Announcements you send appear here, with how many members have read them."
            />
          }
          columns={[
            {
              key: 'title',
              header: 'Announcement',
              cell: (row) => (
                <div>
                  <p className="font-medium text-ink">{row.title}</p>
                  {row.body && (
                    <p className="mt-0.5 line-clamp-1 text-sm text-ink-muted">{row.body}</p>
                  )}
                </div>
              ),
            },
            {
              key: 'sentAt',
              header: 'Sent',
              cell: (row) => (
                <span className="whitespace-nowrap text-ink-muted">
                  {new Date(row.sentAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              ),
            },
            {
              key: 'read',
              header: 'Read',
              cell: (row) => (
                <span className="tabular-nums">
                  {row.read} of {row.recipients}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
