'use client';

import Link from 'next/link';
import { useState } from 'react';

/**
 * What this gym is currently promoting, on the screen staff live on.
 *
 * The banners already reach members in the member app. Staff could only see
 * them by opening the banners screen, which is how a receptionist ends up
 * being asked about an offer they have never read. Putting the live ones
 * here costs no extra query — the dashboard already knows them — and means
 * whoever picks up the phone knows what the gym has promised.
 *
 * Deliberately not a carousel. A rotating banner moves the thing somebody
 * is reading; at most three are live at once and three fit side by side.
 *
 * The close button hides the strip for the session only. It is not stored:
 * a gym owner who dismissed a banner on Monday should still see it on
 * Tuesday, because it is still running and members are still seeing it.
 */

export interface DashboardBanner {
  id: string;
  title: string;
  body: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
}

export function BannerStrip({ banners }: { banners: DashboardBanner[] }) {
  const [hidden, setHidden] = useState(false);

  if (banners.length === 0 || hidden) return null;

  return (
    <section aria-label="Offers running now" className="order-3 lg:order-2">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-subtle">
          Running now
        </h2>
        <button
          type="button"
          onClick={() => setHidden(true)}
          className="text-sm font-medium text-ink-subtle hover:text-ink"
        >
          Hide
        </button>
      </div>

      <div
        className={`grid gap-3 ${
          banners.length >= 3 ? 'sm:grid-cols-3' : banners.length === 2 ? 'sm:grid-cols-2' : ''
        }`}
      >
        {banners.map((banner) => (
          <article
            key={banner.id}
            className="relative overflow-hidden rounded-card border border-accent/25 bg-accent-soft px-4 py-3.5"
          >
            {/* A quiet wash of the gym's own accent, so the strip reads as
                theirs without the text having to sit on a strong colour. */}
            <span
              aria-hidden
              className="pointer-events-none absolute -right-6 -top-10 h-24 w-24 rounded-full bg-accent/10"
            />
            <h3 className="relative text-base font-semibold text-ink">{banner.title}</h3>
            {banner.body && (
              <p className="relative mt-0.5 line-clamp-2 text-sm text-ink-muted">{banner.body}</p>
            )}
            {banner.ctaLabel && banner.ctaUrl && (
              <Link
                href={banner.ctaUrl}
                className="relative mt-2 inline-flex text-sm font-medium text-accent hover:underline"
              >
                {banner.ctaLabel}
              </Link>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
