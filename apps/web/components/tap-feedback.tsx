'use client';

import { useLinkStatus } from 'next/link';

/**
 * Proof that a tap landed, drawn while the server is still thinking.
 *
 * Next tells a link when its own navigation is in flight. Rendered inside
 * a <Link>, this turns that into something visible within a frame or two
 * of the finger coming off the glass — which matters most exactly where
 * this product is slowest, on a phone waiting on a database in Singapore.
 *
 * It marks the destination rather than the whole screen. A spinner in the
 * middle of the page says "something is happening"; a tab that lights up
 * says "your tap landed, on this". The second is the one people believe,
 * and it stops the double-tapping that makes a slow app feel broken.
 */
export function TapPending({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();

  return (
    <>
      {children}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-x-3 bottom-1 h-0.5 origin-left rounded-full bg-accent transition-transform duration-200 ${
          pending ? 'scale-x-100' : 'scale-x-0'
        }`}
      />
      {/* Announced once, for anyone who cannot see the bar move. */}
      <span className="sr-only" role="status">
        {pending ? 'Loading' : ''}
      </span>
    </>
  );
}

/**
 * The same signal for a link that is not a tab — a row in a list, a menu
 * item. Here it dims rather than underlines, because those sit in a stack
 * where a moving bar would be read as a divider.
 */
export function TapDim({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus();

  return (
    <span className={`flex w-full items-center gap-2 transition-opacity ${pending ? 'opacity-50' : ''}`}>
      {children}
    </span>
  );
}
