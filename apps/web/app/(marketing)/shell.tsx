import Link from 'next/link';

/**
 * The frame every public page shares.
 *
 * The front page and the pricing page had already grown two copies of the
 * same header and footer, and the footer is where the legal links live —
 * so a third and fourth copy is how one page ends up still linking to a
 * page that was removed.
 */
export function PublicShell({
  appName,
  headerAction,
  children,
}: {
  appName: string;
  /** What sits top-right. The front page varies it by whether you are signed in. */
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 lg:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-control bg-accent text-sm font-semibold text-accent-ink">
              {appName.charAt(0)}
            </span>
            <span className="text-base font-semibold text-ink">{appName}</span>
          </Link>
          {headerAction ?? (
            <Link href="/register-gym" className="btn-primary min-h-10">
              Start free trial
            </Link>
          )}
        </div>
      </header>

      {children}

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-ink-muted lg:px-6">
          <p>
            © {new Date().getFullYear()} {appName}
          </p>
          {/*
            Padded to a thumb rather than left at the 20px a line of text
            gives you. The rest of the product fails its own browser check
            below 44px; these links sit at the bottom of a phone screen,
            which is the hardest place on it to hit accurately.
          */}
          <nav className="-mx-2 flex flex-wrap">
            {[
              ['/pricing', 'Pricing'],
              ['/privacy-policy', 'Privacy'],
              ['/terms', 'Terms'],
              ['/contact', 'Contact'],
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href!}
                className="flex min-h-11 items-center px-2 hover:text-ink"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** Shared wrapper for the text-heavy legal pages. */
export function Prose({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 lg:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
      {intro && <p className="mt-3 text-lg text-ink-muted">{intro}</p>}
      <div className="mt-8 space-y-8">{children}</div>
    </main>
  );
}

export function Section({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold tracking-tight text-ink">{heading}</h2>
      <div className="mt-2 space-y-3 text-base leading-relaxed text-ink-muted">{children}</div>
    </section>
  );
}
