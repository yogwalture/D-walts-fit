'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { TapDim, TapPending } from '@/components/tap-feedback';
import { NavIcon } from '@/components/nav-icons';
import { useEffect, useState } from 'react';

/**
 * Getting around on a phone.
 *
 * The sidebar is `hidden lg:flex`, so below a laptop it did not exist at
 * all: a receptionist who opened the dashboard on their phone could reach
 * nothing from it. Every link into the rest of the application lived in a
 * panel that was not on the screen.
 *
 * A bottom bar, because that is where a thumb is. Four destinations and a
 * More sheet rather than a hamburger, because the four things reception
 * does all day should be one tap and not two. Everything the role is
 * allowed to see is in the sheet, including the items the plan has locked
 * — a gym cannot ask for a feature it has never seen.
 */

export interface MobileItem {
  href: string;
  label: string;
  icon: string;
  locked: boolean;
}

export interface MobileSection {
  heading: string | null;
  items: MobileItem[];
}

/** The icons are drawn here rather than imported: five small shapes do not
 *  justify a dependency, and these stay crisp at any size. */
const ICONS: Record<string, React.ReactNode> = {
  home: (
    <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
  ),
  members: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.6" />
      <path d="M17.5 20a6 6 0 0 0-2-4.4" />
    </>
  ),
  checkin: (
    <>
      <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
      <path d="M8 3v3M16 3v3M3.5 10h17" />
      <path d="m9 15 2 2 4-4" />
    </>
  ),
  money: (
    <>
      <rect x="2.5" y="6" width="19" height="12.5" rx="2.5" />
      <circle cx="12" cy="12.2" r="2.6" />
      <path d="M6 10v4.5M18 10v4.5" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </>
  ),
};

function Icon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-6 w-6"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

export function MobileNav({
  primary,
  sections,
  gymName,
}: {
  primary: Array<{ href: string; label: string; icon: string }>;
  sections: MobileSection[];
  gymName: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // A sheet that survives navigation is a sheet covering the page you just
  // asked for. This closes it when the route changes — and every link
  // closes it on its own tap too, because tapping the page you are already
  // on changes no route and would otherwise leave the sheet stuck open.
  useEffect(() => setOpen(false), [pathname]);

  // The page behind a full-screen sheet must not scroll with it.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [open]);

  const active = (href: string) =>
    href === '/dashboard' ? pathname === href : pathname.startsWith(href);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="All sections">
          <button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-ink/40"
            onClick={() => setOpen(false)}
          />

          <div className="absolute inset-x-0 bottom-0 top-16 animate-slide-up overflow-y-auto rounded-t-[1.25rem] bg-surface shadow-[0_-8px_40px_-12px_rgb(15_23_42/0.3)]">
            <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-5 py-4">
              <p className="truncate text-base font-semibold text-ink">{gymName}</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="-mr-2 flex min-h-11 min-w-11 items-center justify-center rounded-control px-3 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink active:bg-surface-muted"
              >
                Close
              </button>
            </div>

            <div className="space-y-6 px-5 pb-10 pt-5">
              {sections.map((section, index) => (
                <div key={section.heading ?? `section-${index}`}>
                  {section.heading && (
                    <p className="pb-2 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                      {section.heading}
                    </p>
                  )}
                  <ul className="grid grid-cols-2 gap-2">
                    {section.items.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className={`flex min-h-12 items-center justify-between gap-2 rounded-card border px-3.5 py-3 text-base font-medium transition-colors ${
                            active(item.href)
                              ? 'border-accent bg-accent-soft text-accent'
                              : 'border-line bg-surface text-ink hover:bg-canvas'
                          }`}
                        >
                          <TapDim>
                            <span className="flex min-w-0 items-center gap-2.5">
                              <NavIcon name={item.icon} />
                              <span className="truncate">{item.label}</span>
                            </span>
                          </TapDim>
                          {item.locked && (
                            <span
                              className="shrink-0 rounded-full bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-ink-subtle"
                              title="Included in a higher plan"
                            >
                              Locked
                            </span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav
        id="mobile-nav"
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-sm lg:hidden"
        // Clear of the home indicator on an iPhone, and of nothing at all
        // on a device that has none.
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="mx-auto flex max-w-lg items-stretch">
          {primary.map((item) => {
            const on = active(item.href);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={on ? 'page' : undefined}
                  className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors active:bg-canvas ${
                    on ? 'text-accent' : 'text-ink-muted'
                  }`}
                >
                  {/* Lights up the moment the tap lands, not when the
                      server finally answers. */}
                  <TapPending>
                    <Icon name={item.icon} />
                    <span className="truncate">{item.label}</span>
                  </TapPending>
                </Link>
              </li>
            );
          })}

          <li className="flex-1">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                open ? 'text-accent' : 'text-ink-muted'
              }`}
            >
              <Icon name="more" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
