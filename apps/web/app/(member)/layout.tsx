import { redirect } from 'next/navigation';
import { getSession } from '@/lib/current-session';
import { SignOutButton } from '@/components/sign-out-button';
import { MemberNav, type Tab } from './nav';
import { NotificationBell } from './notification-bell';
import { unreadNotificationCount } from '@gym/core';
import { requireActor } from '@/lib/current-session';
import { memberContextOf } from '@/lib/tenant';

/**
 * The member's shell.
 *
 * Built for a phone held one-handed in a changing room: the navigation sits
 * at the bottom where a thumb reaches, and there are five destinations
 * because a member has five questions — what am I doing today, when does my
 * membership end, what classes are on, have I been, what do I owe.
 *
 * Five, and the bar is five columns wide. It used to say five here and
 * four in the grid, so Payments wrapped onto a second row and the bar was
 * two storeys tall on every phone that ever opened it.
 */
const TABS: Tab[] = [
  { href: '/my', label: 'Home', icon: 'home' },
  { href: '/my/workout', label: 'Workout', icon: 'workout' },
  { href: '/my/classes', label: 'Classes', icon: 'classes' },
  { href: '/my/visits', label: 'Visits', icon: 'visits' },
  { href: '/my/payments', label: 'Payments', icon: 'payments' },
];

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  if (!session) redirect('/member-login');

  // Staff who wander in are sent to the portal they belong in rather than
  // shown an empty member page.
  if (!session.member) redirect('/dashboard');

  const gymName = session.organization?.branding.displayName ?? session.organization?.name ?? '';

  /*
   * The unread badge.
   *
   * requireActor stays OUTSIDE the error handling. It can call Next's
   * redirect(), which works by throwing an error the framework has to see
   * — swallowing that would leave a signed-out member staring at a portal
   * that never navigates. By this line the session checks above have
   * already run, so it will not redirect; keeping it outside is so that it
   * still works if those checks ever move.
   *
   * Only the count itself is best-effort: a badge is not worth failing the
   * whole portal over, so a count that cannot be read shows as none.
   */
  const { actor } = await requireActor('/my');
  const memberCtx = memberContextOf(actor);

  const unread = memberCtx.memberId
    ? await unreadNotificationCount({ ...memberCtx, memberId: memberCtx.memberId }).catch(
        () => 0,
      )
    : 0;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-accent text-sm font-semibold text-accent-ink">
            {gymName.charAt(0) || 'G'}
          </div>
          <span className="truncate text-base font-semibold text-ink">{gymName}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <NotificationBell unread={unread} />
          <SignOutButton />
        </div>
      </header>

      <main className="min-w-0 flex-1 p-4 pb-24">{children}</main>

      <MemberNav tabs={TABS} />
    </div>
  );
}
