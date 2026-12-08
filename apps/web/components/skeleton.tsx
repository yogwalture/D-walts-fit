/**
 * The shape of a page, drawn before the page arrives.
 *
 * Every page in this product is rendered on the server against a database
 * in Singapore, which from India costs the better part of a second. Until
 * now a tap did nothing visible for that whole second: the old page just
 * sat there, and a phone that does not react to a tap reads as broken
 * rather than slow.
 *
 * These are what Next shows the instant a navigation starts. They do not
 * make anything faster — the same query still runs — but they answer the
 * only question the person has at that moment, which is whether their tap
 * landed. The shapes deliberately match the real layout, so the content
 * arrives into the space it was already occupying instead of shoving a
 * placeholder out of the way.
 */

/** One grey bar. Width is a Tailwind class so callers can vary the rhythm. */
export function Line({ className = 'w-full' }: { className?: string }) {
  return <div className={`h-4 rounded bg-surface-muted ${className}`} />;
}

/**
 * The page heading block.
 *
 * Always present, always the same two lines, so the top of the screen is
 * settled before anything else resolves.
 */
export function HeaderSkeleton() {
  return (
    <div className="space-y-2.5">
      <div className="h-8 w-48 rounded bg-surface-muted" />
      <Line className="w-64" />
    </div>
  );
}

/** A list of rows — members, payments, visits, almost every screen here. */
export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-line rounded-card border border-line bg-surface">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-5 py-4">
          <div className="h-9 w-9 shrink-0 rounded-full bg-surface-muted" />
          <div className="min-w-0 flex-1 space-y-2">
            <Line className="w-2/5" />
            <Line className="h-3 w-1/4" />
          </div>
          <Line className="h-3 w-14 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** The four-across figures on the dashboard, two-across on a phone. */
export function FiguresSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-8 gap-y-7 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="space-y-2.5 border-b border-line pb-4">
          <div className="h-9 w-24 rounded bg-surface-muted" />
          <Line className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

/** A card with a few lines in it. */
export function CardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-3 rounded-card border border-line bg-surface p-5">
      <Line className="w-1/3" />
      {Array.from({ length: lines }).map((_, index) => (
        <Line key={index} className={index === lines - 1 ? 'w-2/3' : 'w-full'} />
      ))}
    </div>
  );
}

/**
 * The whole page, for a section with no skeleton of its own.
 *
 * A generic shape is still far better than a frozen screen, and it means a
 * new page added later is never silently back to no feedback at all.
 */
export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse space-y-8" aria-hidden>
      <HeaderSkeleton />
      <RowsSkeleton />
    </div>
  );
}
