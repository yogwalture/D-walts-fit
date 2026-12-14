import type { Metadata } from 'next';
import { listMyNotifications } from '@gym/core';
import { requireActor } from '@/lib/current-session';
import { memberContextOf } from '@/lib/tenant';
import { Card, EmptyState } from '@/components/ui';
import { MarkRead } from './mark-read';

export const metadata: Metadata = { title: 'Announcements' };
export const dynamic = 'force-dynamic';

const when = (value: string): string => {
  const at = new Date(value);
  const days = Math.floor((Date.now() - at.getTime()) / 86_400_000);
  if (days === 0) {
    return at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  }
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * What the gym has told this member.
 *
 * Unread ones carry a marker rather than a different background colour:
 * on a phone in a bright gym, a slightly lighter card is not a signal
 * anybody sees.
 */
export default async function MemberNotificationsPage() {
  const { actor } = await requireActor('/my/notifications');
  const ctx = memberContextOf(actor);

  if (!ctx.memberId) {
    return <p className="card p-5 text-base text-ink-muted">Sign in as a member to see this.</p>;
  }

  const { rows, unread } = await listMyNotifications({ ...ctx, memberId: ctx.memberId });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink">Announcements</h1>
        {unread > 0 && <MarkRead unread={unread} />}
      </div>

      {rows.length === 0 ? (
        <Card padded={false}>
          <EmptyState
            title="Nothing yet"
            description="When your gym posts an announcement, it appears here."
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li
              key={row.id}
              className="card flex gap-3 p-4"
              aria-label={row.read ? undefined : 'Unread'}
            >
              <span
                aria-hidden
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                  row.read ? 'bg-transparent' : 'bg-accent'
                }`}
              />
              <div className="min-w-0">
                <p className={`text-base ${row.read ? 'text-ink' : 'font-semibold text-ink'}`}>
                  {row.title}
                </p>
                {row.body && <p className="mt-1 text-base text-ink-muted">{row.body}</p>}
                <p className="mt-1 text-sm text-ink-subtle">{when(row.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
