import Link from 'next/link';

/**
 * A promotional banner, as the member sees it.
 *
 * One component, rendered both on the member's home screen and inside the
 * composer's preview, so what an owner approves is what goes out. A preview
 * built separately drifts, and the first person to notice is a member.
 *
 * Drawn from the gym's own accent tokens rather than fixed colours, so it
 * follows whatever palette the gym picked and keeps its contrast in both
 * light and dark: the text on the tinted panel is ordinary body ink, and
 * only the button sits on the accent itself, where accent-ink is the colour
 * checked to read against it.
 */
export interface BannerView {
  id: string;
  title: string;
  body: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
}

export function BannerPanel({
  banner,
  preview = false,
}: {
  banner: BannerView;
  /** In the composer the button must not navigate out of the form. */
  preview?: boolean;
}) {
  return (
    <section
      className="overflow-hidden rounded-card border border-accent/25 bg-accent-soft"
      aria-label={preview ? 'Banner preview' : 'Offer'}
    >
      {/* A plain rule in the accent, not an image: this app has no object
          store, and a coloured edge reads as deliberate rather than missing. */}
      <div className="h-1 w-full bg-accent" aria-hidden="true" />

      <div className="px-4 py-3.5">
        <h3 className="text-base font-semibold text-ink">{banner.title}</h3>
        {banner.body && <p className="mt-1 text-sm text-ink-muted">{banner.body}</p>}

        {banner.ctaLabel && banner.ctaUrl && (
          <div className="mt-3">
            {preview ? (
              <span className="btn-primary pointer-events-none inline-flex opacity-90">
                {banner.ctaLabel}
              </span>
            ) : (
              <Link href={banner.ctaUrl} className="btn-primary inline-flex">
                {banner.ctaLabel}
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
