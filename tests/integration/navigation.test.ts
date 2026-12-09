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
const MEMBER_LAYOUT = readFileSync(join(APP, '(member)/layout.tsx'), 'utf8');
const MEMBER_NAV = readFileSync(join(APP, '(member)/nav.tsx'), 'utf8');
const MARKETING =
  readFileSync(join(APP, '(marketing)/page.tsx'), 'utf8') +
  // The footer lives in the shell every public page shares. Reading only
  // the front page would stop covering those links the moment they moved.
  readFileSync(join(APP, '(marketing)/shell.tsx'), 'utf8');
const PERMISSIONS = readFileSync(
  join(process.cwd(), 'packages/db/prisma/seed-data/permissions.ts'),
  'utf8',
);

/** Every `href: '/...'` in the layout, sidebar and bottom bar alike. */
const hrefs = (source: string): string[] =>
  [...source.matchAll(/href:\s*'(\/[^']*)'/g)].map((match) => match[1]!);

/**
 * Every `href="/..."` written as a JSX attribute.
 *
 * The helper above only finds `href: '/...'`, the object-property form the
 * sidebar is built from. The front page writes its links as attributes on
 * Link elements, so none of them were ever checked — which is how it came
 * to advertise four pages that returned 404 to every visitor who clicked
 * them, including the one headed "See pricing".
 */
const jsxHrefs = (source: string): string[] =>
  [...source.matchAll(/href="(\/[^"]*)"/g)].map((match) => match[1]!);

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

  it('offers a public page for everything the front page links to', () => {
    // Includes the footer. A privacy or terms link that 404s is the kind
    // of thing a buyer notices and a payment provider asks about.
    const missing = jsxHrefs(MARKETING).filter((href) => !routeExists(href));
    expect(missing, `the front page links to nothing: ${missing.join(', ')}`).toEqual([]);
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


describe('the member bottom bar', () => {
  /**
   * It listed five tabs and laid them out in four columns, so Payments
   * wrapped onto a second row and the bar was two storeys tall on every
   * phone that ever opened it. Nothing failed; it just looked wrong, which
   * is the kind of bug a test suite never notices.
   */
  it('lays out exactly as many tabs as it lists', () => {
    const tabs = [...MEMBER_LAYOUT.matchAll(/href:\s*'\/my[^']*'/g)].length;
    expect(tabs).toBeGreaterThan(0);

    // A fixed column count that disagrees with the tab count is the bug.
    const fixed = MEMBER_NAV.match(/grid-cols-(\d+)/);
    if (fixed) {
      expect(Number(fixed[1]), `${tabs} tabs in ${fixed[1]} columns`).toBe(tabs);
    } else {
      // Flex with flex-1 children cannot disagree with itself.
      expect(MEMBER_NAV).toContain('flex-1');
    }
  });

  it('marks the page you are on', () => {
    expect(MEMBER_NAV).toContain('aria-current');
  });

  it('clears the iPhone home indicator', () => {
    expect(MEMBER_NAV).toContain('safe-area-inset-bottom');
  });

  it('gives every tab an icon that exists', () => {
    const used = [...MEMBER_LAYOUT.matchAll(/icon:\s*'([^']+)'/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(0);
    const defined = [...MEMBER_NAV.matchAll(/^\s{2}(\w+):\s*'M/gm)].map((m) => m[1]!);
    const missing = used.filter((name) => !defined.includes(name));
    expect(missing, `no path for: ${missing.join(', ')}`).toEqual([]);
  });

  it('keeps every tab a comfortable size', () => {
    expect(MEMBER_NAV).toContain('min-h-14');
  });
});

describe('a tap always does something visible', () => {
  /**
   * Every page is rendered on the server against a database in Singapore.
   * Without a loading state a tap left the old page on screen for the best
   * part of a second with no acknowledgement at all, which reads as broken
   * rather than slow. These are the files that answer the tap.
   */
  /**
   * A boundary that is new on every navigation.
   *
   * A Suspense boundary already on screen keeps its old contents while
   * React works inside a transition, and a navigation is a transition. So
   * a single boundary in a layout leaves the previous page sitting there
   * for the whole wait — the frozen tap this is meant to prevent.
   *
   * A template is rebuilt from scratch on each navigation, so the boundary
   * inside it is always new. That is one file per route group instead of
   * one per page, and it cannot be forgotten when a page is added.
   */
  it('wraps every route group in a boundary that remounts on navigation', () => {
    for (const group of ['(gym)', '(member)']) {
      const path = join(APP, group, 'template.tsx');
      expect(existsSync(path), `${group} has no template.tsx`).toBe(true);

      const template = readFileSync(path, 'utf8');
      expect(template).toContain('Suspense');
      // Keyed by pathname, so the boundary is new even where the template
      // instance is reused.
      expect(template).toContain('key={pathname}');
      expect(template).toContain('fallback');
    }
  });

  it('still has a loading state for the first load of each group', () => {
    // template.tsx covers navigation; loading.tsx covers arriving cold.
    for (const group of ['(gym)', '(member)']) {
      expect(existsSync(join(APP, group, 'loading.tsx')), `${group} has no loading.tsx`).toBe(true);
    }
  });

  it('marks the tab that was tapped, before the page arrives', () => {
    // useLinkStatus only reports while that link's navigation is in flight.
    expect(MOBILE).toContain('TapPending');
    expect(MEMBER_NAV).toContain('TapPending');
  });
});
