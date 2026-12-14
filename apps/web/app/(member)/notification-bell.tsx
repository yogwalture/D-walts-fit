import Link from 'next/link';

/**
 * The unread marker in the member's header.
 *
 * Not a sixth tab in the bottom bar. That bar is a four-column grid, and
 * the last time it carried five destinations the fifth wrapped onto a
 * second row and made the bar two storeys tall on every phone.
 */
export function NotificationBell({ unread }: { unread: number }) {
  return (
    <Link
      href="/my/notifications"
      className="relative flex h-11 w-11 items-center justify-center rounded-control text-ink-muted hover:bg-canvas"
      aria-label={
        unread === 0
          ? 'Announcements'
          : `Announcements, ${unread} unread`
      }
    >
      <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M18 8.5a6 6 0 1 0-12 0c0 5-2 6.5-2 6.5h16s-2-1.5-2-6.5Z" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10.3 19a2 2 0 0 0 3.4 0" strokeLinecap="round" />
      </svg>
      {unread > 0 && (
        <span className="absolute right-1.5 top-1.5 min-w-[1.1rem] rounded-full bg-accent px-1 text-center text-[0.7rem] font-semibold leading-[1.1rem] text-accent-ink">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );
}
