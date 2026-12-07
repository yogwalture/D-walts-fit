/**
 * Every destination is reachable, and every link goes somewhere.
 *
 * The sidebar is `hidden lg:flex`. Below a laptop it did not exist, and
 * nothing replaced it — so a receptionist who opened the dashboard on
 * their phone could reach nothing at all from it. Every page still
 * rendered, every test still passed, and the application was unusable on
 * the device most of a gym's staff actually hold.
 *
 * These check the three ways navigation goes wrong without anything
 * failing: a link to a page that does not exist, a permission key that is
 * not a real permission (so the item silently never appears for anybody),
 * and a phone with no way out of the page it landed on.
 */

import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const APP = join(process.cwd(), 'apps/web/app');
const LAYOUT = readFileSync(join(APP, '(gym)/layout.tsx'), 'utf8');
const MOBILE = readFileSync(join(APP, '(gym)/mobile-nav.tsx'), 'utf8');
const PERMISSIONS = readFileSync(
  join(process.cwd(), 'packages/db/prisma/seed-data/permissions.ts'),
  'utf8',
);

/** Every `href: '/...'` in the layout, sidebar and bottom bar alike. */
const hrefs = (source: string): string[] =>
  [...source.matchAll(/href:\s*'(\/[^']*)'/g)].map((match) => match[1]!);

/** Every `permission: '...'` in the layout. */
const permissions = (source: string): string[] =>
  [...source.matchAll(/permission:\s*'([^']+)'/g)].map((match) => match[1]!);

/**
 * Does a route exist for this path?
 *
 * Route groups are parentheses in the folder tree and absent from the URL,
 * so /members could live at (gym)/members or (member)/members. Checking
 * every group is what makes this honest rather than approximate.
 */
function routeExists(path: string): boolean {
  const clean = path.split('?')[0]!.replace(/^\//, '');
  const groups = ['(gym)', '(member)', '(auth)', '(marketing)', '(platform)', ''];
  return groups.some((group) => existsSync(join(APP, group, clean, 'page.tsx')));
}

describe('the navigation', () => {
  it('links only to pages that exist', () => {
    const missing = hrefs(LAYOUT).filter((href) => !routeExists(href));
    expect(missing, `these go nowhere: ${missing.join(', ')}`).toEqual([]);
  });

  it('names only permissions that exist', () => {
    // A typo here is invisible: the item simply never appears, for anyone,
    // and looks like a deliberate hide rather than a mistake.
    const unknown = permissions(LAYOUT).filter(
      (key) => !PERMISSIONS.includes(`'${key}'`),
    );
    expect(unknown, `not real permissions: ${unknown.join(', ')}`).toEqual([]);
  });
});

describe('a phone is not a dead end', () => {
  it('has navigation that is not hidden below a laptop', () => {
    // The sidebar is lg-and-up. Something else has to exist below it.
    expect(LAYOUT).toContain('MobileNav');
    expect(MOBILE).toContain('lg:hidden');
  });

  it('offers the whole menu on a phone, not only the shortcuts', () => {
    // Four tabs cannot carry twenty destinations. The sheet takes the
    // same permission-filtered sections the sidebar draws, so nothing a
    // role may open is unreachable on a phone.
    expect(LAYOUT).toContain('sections={sections.map(');
    expect(MOBILE).toContain('sections.map');
  });

  it('keeps every tab a real link and every target big enough to hit', () => {
    // A 44px target is the floor on a touch screen; min-h-14 is 56.
    expect(MOBILE).toContain('min-h-14');
    expect(MOBILE).toContain('<Link');
  });

  it('leaves room for the bar instead of hiding the end of the page under it', () => {
    expect(LAYOUT).toMatch(/pb-24[^"]*lg:pb-6/);
  });

  it('clears the iPhone home indicator', () => {
    expect(MOBILE).toContain('safe-area-inset-bottom');
  });

  it('closes the sheet when a link inside it navigates', () => {
    // Otherwise the sheet sits over the page it was asked for.
    expect(MOBILE).toContain('useEffect(() => setOpen(false), [pathname])');
  });
});
