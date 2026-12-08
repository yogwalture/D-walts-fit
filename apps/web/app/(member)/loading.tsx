import { CardSkeleton } from '@/components/skeleton';

/**
 * The member app, mid-tap.
 *
 * Narrower than the staff app because every member screen is a single
 * column of cards on a phone, and a full-width skeleton would reflow the
 * moment the real thing arrived.
 */
export default function Loading() {
  return (
    <div className="mx-auto max-w-lg animate-pulse space-y-4" aria-hidden>
      <div className="space-y-2">
        <div className="h-7 w-32 rounded bg-surface-muted" />
        <div className="h-4 w-44 rounded bg-surface-muted" />
      </div>
      <CardSkeleton lines={2} />
      <CardSkeleton lines={3} />
    </div>
  );
}
