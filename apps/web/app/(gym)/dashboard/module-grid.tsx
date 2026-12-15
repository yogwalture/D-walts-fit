import Link from 'next/link';
import { NavIcon } from '@/components/nav-icons';

/**
 * Every working area of the gym, as tiles that carry a number.
 *
 * The sidebar already lists these, so a grid that only repeated the labels
 * would be decoration. What earns its place here is the count: an owner
 * standing at the desk should be able to look once and know which four of
 * twenty areas want them today, without opening any of them.
 *
 * So the number is the point, and the colour is a signal rather than a
 * style. A tile whose count means work to do -- eleven people owing money,
 * three products below reorder level -- prints it in the gym's accent.
 * The same tile at zero prints it muted, because no dues is good news and
 * ought to look like nothing. Tiles with no number at all are plain.
 *
 * Icons are the same geometry the sidebar uses, drawn for this app.
 */

export interface ModuleTile {
  href: string;
  icon: string;
  label: string;
  /** The number on the tile. Omitted for an area where no count means much. */
  count?: number;
  /** What the number counts, in two or three words. */
  hint?: string;
  /**
   * True when a count above zero means somebody has something to do. Those
   * are the tiles allowed to use the accent; everything else stays quiet,
   * so the colour keeps meaning one thing.
   */
  attention?: boolean;
}

export interface ModuleSection {
  heading: string;
  tiles: ModuleTile[];
}

const compact = (value: number): string =>
  value >= 100_000
    ? `${(value / 100_000).toFixed(1)}L`
    : value >= 1000
      ? `${(value / 1000).toFixed(1)}k`
      : String(value);

function Tile({ tile }: { tile: ModuleTile }) {
  const wants = tile.attention === true && (tile.count ?? 0) > 0;

  return (
    <li>
      <Link
        href={tile.href}
        className="group flex h-full flex-col justify-between gap-3 rounded-card border border-line bg-surface p-3.5 transition-all hover:-translate-y-0.5 hover:border-accent hover:shadow-card focus-visible:border-accent active:translate-y-0 active:bg-canvas sm:p-4"
      >
        <span className="flex items-start justify-between gap-2">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-control transition-colors ${
              wants ? 'bg-accent text-accent-ink' : 'bg-accent-soft text-accent'
            }`}
          >
            <NavIcon name={tile.icon} />
          </span>

          {tile.count !== undefined && (
            <span
              className={`text-xl font-semibold tabular-nums leading-none sm:text-2xl ${
                wants ? 'text-accent' : 'text-ink-subtle'
              }`}
            >
              {compact(tile.count)}
            </span>
          )}
        </span>

        <span className="block min-w-0">
          <span className="block truncate text-sm font-semibold text-ink sm:text-base">
            {tile.label}
          </span>
          {tile.hint && (
            <span className="mt-0.5 block truncate text-xs text-ink-muted sm:text-sm">
              {tile.hint}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

export function ModuleGrid({ sections }: { sections: ModuleSection[] }) {
  const shown = sections.filter((section) => section.tiles.length > 0);
  if (shown.length === 0) return null;

  return (
    <div className="space-y-6">
      {shown.map((section) => (
        <section key={section.heading}>
          <h3 className="mb-2 text-sm font-medium text-ink-muted">
            {section.heading}
          </h3>
          {/*
            Two across on a phone, never one. A single column turns twenty
            tiles into a screen and a half of scrolling, which is how a
            launchpad stops being one. Five across on a large screen rather
            than four, because three of these four sections hold exactly
            five tiles and at four columns the fifth sat alone on a row of
            its own, which reads as a mistake.
          */}
          <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {section.tiles.map((tile) => (
              <Tile key={tile.href} tile={tile} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
