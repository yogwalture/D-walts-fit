'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { TapPending } from '@/components/tap-feedback';

/**
 * The member's bottom bar.
 *
 * It had five destinations in a four-column grid, so Payments dropped onto
 * a second row and the bar was two storeys tall on every phone. It also
 * had no icons, nothing marking the page you were on, and no allowance for
 * the iPhone home indicator, which sat across the labels.
 *
 * Icons are inline SVG rather than a font or an icon package: five glyphs
 * do not justify a dependency that has to be downloaded before the bar can
 * be drawn, and this bar is the first thing a member sees.
 */

const ICONS: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5M5.5 9.5V20a1 1 0 0 0 1 1h3v-6h5v6h3a1 1 0 0 0 1-1V9.5',
  workout: 'M6.5 8v8M17.5 8v8M3.5 10v4M20.5 10v4M6.5 12h11',
  classes: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M9 3v4M15 3v4',
  visits: 'M4 12.5 9 17.5 20 6.5',
  payments: 'M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5zM3 10.5h18',
};

export interface Tab {
  href: string;
  label: string;
  icon: string;
}

export function MemberNav({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname();

  // /my must match exactly or it would claim every page under it.
  const active = (href: string) =>
    href === '/my' ? pathname === href : pathname.startsWith(href);

  return (
    <nav
      id="member-nav"
      aria-label="Member"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur-sm"
      // Clears the iPhone home indicator, and nothing on a phone without one.
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto flex max-w-lg items-stretch">
        {tabs.map((tab) => {
          const on = active(tab.href);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={on ? 'page' : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors active:bg-canvas ${
                  on ? 'text-accent' : 'text-ink-muted'
                }`}
              >
                <TapPending>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={on ? 2.2 : 1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-6 w-6 shrink-0"
                    aria-hidden
                  >
                    <path d={ICONS[tab.icon] ?? ICONS.home!} />
                  </svg>
                  <span className="leading-none">{tab.label}</span>
                </TapPending>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
