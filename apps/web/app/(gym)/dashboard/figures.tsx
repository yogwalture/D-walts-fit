'use client';

import Link from 'next/link';
import { TapDim } from '@/components/tap-feedback';
import { NavIcon } from '@/components/nav-icons';

/**
 * The headline figures.
 *
 * Every one of them is a link now. They were plain text — eight numbers a
 * gym owner could read and not act on. Somebody who sees "3 expiring" taps
 * it, because the number is the question and the list is the answer; when
 * nothing happens they learn the dashboard is a poster rather than a way
 * in, and stop trying.
 *
 * Each goes to the screen that owns that number, carrying the chosen date
 * range with it where the destination understands one, so the list you
 * land on covers the period you were looking at.
 *
 * Weight is deliberate. `size="lead"` is for the two or three figures a
 * gym actually runs on; the rest are quieter. Eight figures at identical
 * weight is the same as no hierarchy at all, which is what this was.
 */

export interface Figure {
  label: string;
  value: string;
  /** Where tapping it goes. Every one resolves to a real screen. */
  href: string;
  /** Percentage change against the period before, or null when there is none. */
  change: number | null;
  /** What the change is measured against, e.g. "the previous 30 days". */
  against: string;
  /** False for the figures a gym wants going down: expenses, money owed. */
  higherIsBetter?: boolean;
  /** Shown instead of a comparison, where a comparison makes no sense. */
  note?: string;
  tone?: 'default' | 'good' | 'warn';
  size?: 'lead' | 'normal';
  /** The nav icon that belongs to this figure's screen. */
  icon?: string;
  /**
   * What span the number covers — "Today", "Live", "All time", "1-7 days".
   *
   * A chip rather than a sentence. The period was only ever in the note
   * underneath, so four tiles reading 0, 0, 0, 0 gave no clue which was
   * today's and which was for the year, and the eye had to read a line of
   * small grey text per tile to find out. The span is the first thing you
   * need and the shortest thing to say, so it goes at the top in colour.
   */
  scope?: string;
}

export function Figures({
  figures,
  busy,
  columns = 4,
}: {
  figures: Figure[];
  busy: boolean;
  columns?: 2 | 3 | 4;
}) {
  /*
   * Two across on a phone, always.
   *
   * These read `sm:grid-cols-2` and `sm:grid-cols-3`, which set no base
   * column count -- so below 640px every section fell back to one tile per
   * row. On a 390px phone that is one figure per screenful of scrolling:
   * an owner checking the till before opening up had to scroll past six
   * full-width cards to reach it, and most never did. The figures were
   * there and nobody saw them.
   *
   * Two is the floor rather than three because these tiles carry money,
   * and a third of a phone's width cannot hold "₹1,52,000" at a size worth
   * reading. Three and four arrive when the screen can pay for them.
   */
  const grid =
    columns === 2
      ? 'grid-cols-2'
      : columns === 3
        ? 'grid-cols-2 sm:grid-cols-3'
        : 'grid-cols-2 lg:grid-cols-4';

  return (
    <dl
      className={`grid gap-3 transition-opacity duration-200 ${grid} ${
        busy ? 'opacity-40' : 'opacity-100'
      }`}
      aria-busy={busy}
    >
      {figures.map((figure) => (
        <FigureTile key={figure.label} figure={figure} />
      ))}
    </dl>
  );
}

/**
 * How big the number can be without running off the card.
 *
 * A fixed size works until the figure is money: "₹1,52,000" is eleven
 * characters, and at 2.5rem in a half-width card on a 390px phone it was
 * rendering as "₹1,52,00(" with the last digit cut off. A dashboard that
 * truncates a money figure is worse than one that shows it smaller --
 * nobody can tell a clipped ₹1,52,000 from ₹1,52,0001. So length picks
 * the size, and the longest figures step down rather than overflow.
 */
function valueSize(value: string, lead: boolean): string {
  /*
   * The thresholds come from measurement, not from taste.
   *
   * A tile is half the width of a 390px phone, which leaves 139px inside
   * the padding. In this font at tabular-nums, a digit occupies about
   * 0.56x the font size, so the widest that fits is 139 / (0.56 x n).
   * "₹20,000" is seven characters: at 2.5rem it wants 156px and lost its
   * last digit, which is how a till reading of ₹20,000 appeared on screen
   * as ₹20,00.
   *
   * Each step below is the largest size whose worst case still lands
   * inside 139px, with the sm: size free to be bigger because the card is.
   */
  const n = value.length;
  if (lead) {
    if (n > 10) return 'text-[1.25rem] sm:text-[2rem]';
    if (n > 8) return 'text-[1.5rem] sm:text-[2.25rem]';
    if (n > 6) return 'text-[1.875rem] sm:text-[2.5rem]';
    return 'text-[2.5rem] sm:text-[3rem]';
  }
  if (n > 10) return 'text-[1.125rem] sm:text-[1.5rem]';
  if (n > 8) return 'text-[1.25rem] sm:text-[1.75rem]';
  if (n > 6) return 'text-[1.5rem] sm:text-[1.75rem]';
  return 'text-[1.75rem] sm:text-[2rem]';
}

function FigureTile({ figure }: { figure: Figure }) {
  const lead = figure.size === 'lead';

  // An em dash means there is no figure yet. Set in the same heavy type as
  // a real number it reads as a black bar, which is worse than saying
  // nothing — so it stays light and grey.
  const blank = figure.value === '—';

  return (
    <div className="lift group relative rounded-card border border-line bg-surface hover:border-ink-subtle hover:shadow-raised">
      <Link
        href={figure.href}
        className="flex min-h-[7rem] flex-col p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <TapDim stack>
          {(figure.icon || figure.scope) && (
            <div className="mb-2 flex items-center justify-between gap-2">
              {figure.icon ? (
                <span
                  aria-hidden
                  className={`flex h-7 w-7 items-center justify-center rounded-control ${
                    figure.tone === 'good'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : figure.tone === 'warn'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-surface-muted text-ink-muted'
                  }`}
                >
                  <NavIcon name={figure.icon} />
                </span>
              ) : (
                <span />
              )}
              {figure.scope && (
                <span
                  className={`max-w-[8rem] truncate rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                    figure.tone === 'good'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : figure.tone === 'warn'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-surface-muted text-ink-muted'
                  }`}
                >
                  {figure.scope}
                </span>
              )}
            </div>
          )}

          <dt className="flex items-center justify-between gap-2 text-sm font-medium text-ink-muted">
            {figure.label}
            <svg
              aria-hidden
              viewBox="0 0 20 20"
              className="h-4 w-4 shrink-0 fill-ink-subtle opacity-0 transition-opacity group-hover:opacity-100"
            >
              <path d="M7.5 4.5 13 10l-5.5 5.5-1.4-1.4L10.2 10 6.1 5.9Z" />
            </svg>
          </dt>

          <dd
            className={`mt-2 leading-none tracking-tight tabular-nums ${valueSize(
              figure.value,
              lead,
            )} ${
              blank
                ? 'font-light text-ink-subtle'
                : `font-semibold ${
                    figure.tone === 'good'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : figure.tone === 'warn'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-ink'
                  }`
            }`}
          >
            {figure.value}
          </dd>

          <p className="mt-2 text-xs leading-snug">
            {figure.note ? (
              <span className="text-ink-subtle">{figure.note}</span>
            ) : (
              <Change
                percent={figure.change}
                against={figure.against}
                higherIsBetter={figure.higherIsBetter ?? true}
              />
            )}
          </p>
        </TapDim>
      </Link>
    </div>
  );
}

function Change({
  percent,
  against,
  higherIsBetter,
}: {
  percent: number | null;
  against: string;
  higherIsBetter: boolean;
}) {
  if (percent === null) {
    // The labels read "the month before", "the week before". Dropped
    // straight after "No" that produced "No the month before to compare".
    return <span className="text-ink-subtle">Nothing from {against} to compare</span>;
  }
  if (percent === 0) {
    return <span className="text-ink-subtle">Level with {against}</span>;
  }

  const up = percent > 0;
  const good = up === higherIsBetter;

  // Past a point the exact figure stops being information. A gym that took
  // ₹1,500 last month and ₹1,52,000 this month is up 10,033%, which is true
  // and unreadable; "up 100x" is the thing a person actually takes away.
  const size = Math.abs(percent);
  const shown =
    size >= 1000 ? `${Math.round(size / 100)}x` : `${size}%`;

  return (
    <span
      className={
        good
          ? 'font-medium text-emerald-700 dark:text-emerald-400'
          : 'font-medium text-rose-700 dark:text-rose-400'
      }
    >
      <span aria-hidden>{up ? '↑' : '↓'}</span> {shown}{' '}
      <span className="font-normal text-ink-subtle">vs {against}</span>
    </span>
  );
}
