'use client';

import Link from 'next/link';
import { NavIcon } from '@/components/nav-icons';

/**
 * The four numbers a gym owner opens their phone to see.
 *
 * On a laptop the dashboard's bands work: four figures across, read in one
 * go, and the whole screen is visible at once. On a phone that same layout
 * put a two-line greeting, a date picker and four shortcut cards above the
 * fold, so the first screen of the gym's own software showed nothing at all
 * about the gym. The numbers began at the third screen and the charts at
 * the sixth.
 *
 * This is the phone's answer to "how is my gym", in the order an owner
 * actually asks it: how many are live, how many are about to lapse, what is
 * owed, who came in today. Each one is a tap to the screen that does
 * something about it — a number you cannot act on is a poster, not a tool.
 *
 * Phone only (`lg:hidden`). The laptop layout already answers this above
 * the fold and does not need it repeated.
 */

export interface HeroStat {
  label: string;
  value: string;
  href: string;
  icon: string;
  /** Draws attention when the number is one that needs doing something. */
  urgent?: boolean;
}

export function PhoneHero({ stats }: { stats: HeroStat[] }) {
  if (stats.length === 0) return null;

  return (
    <section aria-label="Your gym right now" className="order-2 lg:hidden">
      <div className="grid grid-cols-2 gap-2.5">
        {stats.map((stat, index) => (
          <Link
            key={stat.label}
            href={stat.href}
            style={{ animationDelay: `${index * 45}ms` }}
            className={`rise lift flex flex-col justify-between rounded-card border bg-surface px-3.5 py-3 ${
              stat.urgent ? 'border-accent/35' : 'border-line'
            }`}
          >
            <span className="flex items-center gap-1.5 text-sm leading-tight text-ink-muted">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center ${
                  stat.urgent ? 'text-accent' : 'text-ink-subtle'
                }`}
                aria-hidden
              >
                <NavIcon name={stat.icon} />
              </span>
              <span className="truncate">{stat.label}</span>
            </span>
            {/* Tabular figures so the four do not jiggle as they update,
                and a size that can be read at arm's length on a counter. */}
            <span
              className={`mt-1.5 text-2xl font-semibold tabular-nums leading-none tracking-tight ${
                stat.urgent ? 'text-accent' : 'text-ink'
              }`}
            >
              {stat.value}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
