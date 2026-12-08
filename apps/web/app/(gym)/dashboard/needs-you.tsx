import Link from 'next/link';

/**
 * What needs doing this afternoon.
 *
 * Rows, not tiles. Each one is a count, the thing it counts, and a link
 * straight to the list it counted — never to a page where the filter has
 * to be set again by hand. Items with nothing in them are left out
 * entirely: a row of zeros is a list of problems this gym does not have,
 * and it buries the one it does.
 */

export interface Item {
  key: string;
  count: string;
  title: string;
  detail: string;
  href: string;
  tone: 'urgent' | 'money' | 'quiet' | 'calm';
}

const DOT: Record<Item['tone'], string> = {
  urgent: 'bg-amber-500',
  money: 'bg-rose-500',
  quiet: 'bg-sky-500',
  calm: 'bg-slate-400',
};

export function NeedsYou({ items }: { items: Item[] }) {
  if (items.length === 0) {
    return (
      <section className="rounded-card border border-line bg-surface px-5 py-8 text-center">
        <p className="text-base font-medium text-ink">Nothing needs chasing.</p>
        <p className="mt-1 text-sm text-ink-muted">
          No renewals due, nothing owed, nobody gone quiet.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="needs-heading" className="rounded-card border border-line bg-surface">
      <h2
        id="needs-heading"
        className="border-b border-line px-5 py-3.5 text-lg font-semibold tracking-tight text-ink"
      >
        Needs you today
      </h2>

      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className="group flex min-h-16 items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas active:bg-canvas"
            >
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT[item.tone]}`} />

              <span className="min-w-0 flex-1">
                <span className="block text-base text-ink">
                  <span className="text-lg font-semibold tabular-nums">{item.count}</span>{' '}
                  {item.title}
                </span>
                <span className="block text-sm text-ink-muted">{item.detail}</span>
              </span>

              <span
                aria-hidden
                className="shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
              >
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
