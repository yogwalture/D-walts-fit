import { HeaderSkeleton, RowsSkeleton } from '@/components/skeleton';

/**
 * What the staff app shows between a tap and the server answering.
 *
 * One file at the top of the route group covers every page under it, so a
 * screen added later is never silently back to a frozen tap. Pages whose
 * shape is nothing like a list carry their own.
 */
export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse space-y-8" aria-hidden>
      <HeaderSkeleton />
      <RowsSkeleton />
    </div>
  );
}
