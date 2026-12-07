'use client';

/**
 * The headline figures.
 *
 * No cards. A figure in a box reads as one of several boxes; a figure with
 * air around it and a thin rule under it reads as a figure. The number is
 * the loudest thing on the row, its name is quiet underneath, and the
 * comparison is quieter still — which is the order a person reads them in.
 */

export interface Figure {
  label: string;
  value: string;
  /** Percentage change against the period before, or null when there is none. */
  change: number | null;
  /** What the change is measured against, e.g. "the previous 30 days". */
  against: string;
  /** False for the figures a gym wants going down: expenses, money owed. */
  higherIsBetter?: boolean;
  /** Shown instead of a comparison, where a comparison makes no sense. */
  note?: string;
  tone?: 'default' | 'good' | 'warn';
}

export function Figures({ figures, busy }: { figures: Figure[]; busy: boolean }) {
  return (
    <dl
      className={`grid grid-cols-2 gap-x-8 gap-y-7 transition-opacity duration-200 lg:grid-cols-4 ${
        busy ? 'opacity-40' : 'opacity-100'
      }`}
      aria-busy={busy}
    >
      {figures.map((figure) => (
        <div key={figure.label} className="border-b border-line pb-4">
          <dd
            className={
              // An em dash means there is no figure yet. Set in the same
              // forty-point bold as a real number it reads as a heavy black
              // bar, which is somehow worse than saying nothing.
              figure.value === '\u2014'
                ? 'text-[2rem] font-light leading-none text-ink-subtle sm:text-[2.5rem]'
                : `text-[2rem] font-semibold leading-none tracking-tight tabular-nums sm:text-[2.5rem] ${
                    figure.tone === 'good'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : figure.tone === 'warn'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-ink'
                  }`
            }
          >
            {figure.value}
          </dd>
          <dt className="mt-2 text-base font-medium text-ink-muted">{figure.label}</dt>
          <p className="mt-1 text-sm">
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
        </div>
      ))}
    </dl>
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
    return <span className="text-ink-subtle">Nothing in {against} to compare</span>;
  }
  if (percent === 0) {
    return <span className="text-ink-subtle">Level with {against}</span>;
  }

  const up = percent > 0;
  const good = up === higherIsBetter;

  return (
    <span
      className={
        good
          ? 'font-medium text-emerald-700 dark:text-emerald-400'
          : 'font-medium text-rose-700 dark:text-rose-400'
      }
    >
      <span aria-hidden>{up ? '↑' : '↓'}</span> {Math.abs(percent)}%{' '}
      <span className="font-normal text-ink-subtle">vs {against}</span>
    </span>
  );
}
