'use client';

import { Suspense } from 'react';
import { usePathname } from 'next/navigation';
import { CardSkeleton } from '@/components/skeleton';

/**
 * The member app's version of the same thing.
 *
 * Narrower, because every member screen is one column of cards on a phone.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <Suspense
      key={pathname}
      fallback={
        <div className="mx-auto max-w-lg animate-pulse space-y-4" aria-hidden>
          <div className="space-y-2">
            <div className="h-7 w-32 rounded bg-surface-muted" />
            <div className="h-4 w-44 rounded bg-surface-muted" />
          </div>
          <CardSkeleton lines={2} />
          <CardSkeleton lines={3} />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
