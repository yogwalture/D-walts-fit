/**
 * The install manifest promises files that have to be there.
 *
 * The manifest has listed three icons since the member app was built and
 * none of the three existed. Nothing failed: the manifest served happily,
 * the service worker registered, every page rendered — and Android quietly
 * never offered to install the app, because a missing 192px icon makes a
 * web app uninstallable and Chrome says nothing about it. iPhone put a
 * screenshot of the page on the home screen instead of an icon.
 *
 * A promise in a manifest is only as good as the file behind it, and the
 * only way that goes wrong is silently. So it is checked here.
 */

import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GET as manifestRoute } from '../../apps/web/app/manifest.webmanifest/route';

const PUBLIC_DIR = join(process.cwd(), 'apps/web/public');
const APP_DIR = join(process.cwd(), 'apps/web/app');

/** A PNG's real dimensions, from the IHDR chunk rather than its filename. */
function pngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path);
  expect(buffer.subarray(1, 4).toString('ascii'), `${path} is a PNG`).toBe('PNG');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

describe('the install manifest', () => {
  it('serves as a manifest, not as plain JSON', async () => {
    const response = await manifestRoute();
    expect(response.headers.get('content-type')).toContain('application/manifest+json');
  });

  it('carries what makes an app installable at all', async () => {
    const manifest = await (await manifestRoute()).json();

    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe('/my');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThan(0);
  });

  it('promises no icon that is not on disk, at the size it claims', async () => {
    const manifest = await (await manifestRoute()).json();

    for (const icon of manifest.icons as Array<{ src: string; sizes: string }>) {
      const path = join(PUBLIC_DIR, icon.src.replace(/^\//, ''));
      expect(existsSync(path), `${icon.src} is listed in the manifest but not in public/`).toBe(
        true,
      );

      const [declared] = icon.sizes.split('x').map(Number);
      const actual = pngSize(path);
      expect(actual.width, `${icon.src} should be ${icon.sizes}`).toBe(declared);
      expect(actual.height, `${icon.src} should be square`).toBe(actual.width);
    }
  });

  it('includes the 192px icon Android requires before it will offer to install', async () => {
    const manifest = await (await manifestRoute()).json();
    const any = (manifest.icons as Array<{ sizes: string; purpose?: string }>).filter(
      (icon) => icon.purpose !== 'maskable',
    );
    expect(any.some((icon) => icon.sizes === '192x192')).toBe(true);
    expect(any.some((icon) => Number(icon.sizes.split('x')[0]) >= 512)).toBe(true);
  });

  it('offers a maskable icon, so Android does not letterbox it in a white circle', async () => {
    const manifest = await (await manifestRoute()).json();
    expect(
      (manifest.icons as Array<{ purpose?: string }>).some((i) => i.purpose === 'maskable'),
    ).toBe(true);
  });

  /**
   * iPhone reads `apple-touch-icon` from the markup and ignores the
   * manifest, so it needs its own file. It is declared by convention --
   * `app/apple-icon.png`, which Next turns into the link tag -- and NOT by
   * an `icons` block in the root layout's metadata.
   *
   * That distinction was bought the hard way. The metadata object builds
   * clean, passes every test, and serves fine from a production build on a
   * laptop; on the host this application actually runs on it threw
   * `Expected workUnitAsyncStorage to have a store` on every dynamically
   * rendered page and took sign-in down with it. The convention is the
   * same mechanism `app/icon.svg` has used since Phase 1 without trouble.
   */
  it('gives iPhone its own icon, by the convention and not by the metadata object', () => {
    const apple = join(APP_DIR, 'apple-icon.png');
    expect(existsSync(apple), 'apps/web/app/apple-icon.png should exist').toBe(true);

    const size = pngSize(apple);
    expect(size.width, 'the Apple touch icon is 180x180').toBe(180);
    expect(size.height).toBe(180);

    const layout = readFileSync(join(APP_DIR, 'layout.tsx'), 'utf8');
    expect(
      /icons\s*:/.test(layout),
      'the root layout must not declare metadata.icons -- it 500s this host',
    ).toBe(false);
  });

  it('offers the app from the bottom of the front page', () => {
    // A progressive web app that nobody is told about is a web page. The
    // front page is where a gym owner sends a member, so the install
    // section lives there, below the features.
    const front = readFileSync(join(APP_DIR, '(marketing)/page.tsx'), 'utf8');
    expect(front).toContain('InstallApp');

    const section = readFileSync(join(APP_DIR, '(marketing)/install-app.tsx'), 'utf8');
    // Android can be offered one tap; iPhone has no such API and must be
    // told to use the Share menu. Both paths have to be there.
    expect(section).toContain('beforeinstallprompt');
    expect(section).toContain('Add to Home Screen');
    expect(section).toContain('/my');
  });

  it('points every shortcut at a page the member app actually has', async () => {
    const manifest = await (await manifestRoute()).json();
    const pages = join(process.cwd(), 'apps/web/app/(member)');

    for (const shortcut of (manifest.shortcuts ?? []) as Array<{ url: string }>) {
      // /my -> (member)/my/page.tsx, /my/classes -> (member)/my/classes/page.tsx
      const route = join(pages, shortcut.url.replace(/^\//, ''), 'page.tsx');
      expect(existsSync(route), `${shortcut.url} is a shortcut to a page that does not exist`).toBe(
        true,
      );
    }
  });
});
