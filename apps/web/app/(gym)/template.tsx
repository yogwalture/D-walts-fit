'use client';

import { Suspense } from 'react';
import { usePathname } from 'next/navigation';
import { HeaderSkeleton, RowsSkeleton } from '@/components/skeleton';

/**
 * The skeleton that appears between a tap and the server answering.
 *
 * A template is rebuilt from scratch on every navigation, which is exactly
 * what this needs: a Suspense boundary only shows its fallback when the
 * boundary itself is new. A single boundary in the layout would mount once
 * and then quietly keep the old page on screen for the whole wait, because
 * React preserves an existing boundary's contents during a transition —
 * and a navigation is a transition.
 *
 * Keyed by pathname as well, so that even where Next reuses the template
 * the boundary is still new for a new route.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <Suspense
      key={pathname}
      fallback={
        <div className="mx-auto max-w-5xl animate-pulse space-y-8" aria-hidden>
          <HeaderSkeleton />
          <RowsSkeleton />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
