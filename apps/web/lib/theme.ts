/**
 * Themes.
 *
 * Two separate choices that people keep conflating.
 *
 * The PALETTE belongs to the gym. It is their brand, every member of staff
 * sees the same one, and it is stored per tenant in org_branding so one
 * gym's red never leaks into another's. Six are offered because a gym owner
 * asked to pick rather than be told, and because the alternative -- a free
 * colour picker -- lets somebody choose a yellow that no text can sit on.
 *
 * The MODE is light or dark and belongs to the person. Two receptionists on
 * the same desk disagree about it, one works nights, and neither opinion is
 * the gym's to settle. So it lives in the browser rather than the database.
 *
 * Until now neither worked. Nothing ever added the `dark` class, so the dark
 * palette in globals.css was unreachable; and the accent a gym saved was
 * read into the session and never applied, which made the white-label
 * feature a comment rather than a behaviour. Both are wired here.
 */

export interface ThemePreset {
  key: string;
  name: string;
  /** What a gym owner is actually choosing between. */
  description: string;
  light: string;
  dark: string;
}

/**
 * Every pair below was contrast-checked, not chosen by eye.
 *
 * The rule each one had to pass: the text that sits on the accent reads at
 * 4.5:1 or better, and the accent itself reads at 3:1 or better against the
 * card behind it. That is why the light greens and ambers are darker than a
 * brand deck would draw them -- the cheerful versions fail with white text
 * on top, and a button nobody can read is not a brand.
 */
export const THEME_PRESETS: ThemePreset[] = [
  {
    key: 'spartans',
    name: 'Crimson',
    description: 'Deep red on warm black. The default.',
    light: '#BF0F0B',
    dark: '#F2564E',
  },
  {
    key: 'forest',
    name: 'Forest',
    description: 'Green, the way the app looked before.',
    light: '#15803D',
    dark: '#4ADE80',
  },
  {
    key: 'ocean',
    name: 'Ocean',
    description: 'Blue. Calm, and the most familiar in software.',
    light: '#1D4ED8',
    dark: '#60A5FA',
  },
  {
    key: 'violet',
    name: 'Violet',
    description: 'Purple, for a studio that wants to look unlike a gym.',
    light: '#6D28D9',
    dark: '#A78BFA',
  },
  {
    key: 'amber',
    name: 'Amber',
    description: 'Gold and bronze. Warm without being red.',
    light: '#B45309',
    dark: '#FBBF24',
  },
  {
    key: 'slate',
    name: 'Slate',
    description: 'Near-grey. For a gym that wants no colour at all.',
    light: '#334155',
    dark: '#94A3B8',
  },
];

export const DEFAULT_PRESET = THEME_PRESETS[0] as ThemePreset;

export type ThemeMode = 'light' | 'dark' | 'system';
export const THEME_MODES: ThemeMode[] = ['system', 'light', 'dark'];

/** '#BF0F0B' -> [191, 15, 11]. Returns null for anything that is not a hex colour. */
export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: [number, number, number], b: [number, number, number]): number {
  const x = luminance(a) + 0.05;
  const y = luminance(b) + 0.05;
  return x > y ? x / y : y / x;
}

const WHITE: [number, number, number] = [255, 255, 255];
const NEAR_BLACK: [number, number, number] = [11, 8, 7];

/**
 * The text colour that sits on a given accent — computed, never assumed.
 *
 * White is the obvious choice and it is wrong often enough to matter: on
 * the lifted red this app uses in dark mode it reads at 3.38:1, which fails.
 * Rather than hard-code white and hope, each accent gets whichever of white
 * or near-black actually reads better on it. That is what lets a gym pick
 * amber without the Save button becoming unreadable.
 */
export function inkFor(accent: string): string {
  const rgb = parseHex(accent);
  if (!rgb) return '255 255 255';
  return contrast(WHITE, rgb) >= contrast(NEAR_BLACK, rgb)
    ? '255 255 255'
    : '11 8 7';
}

/** '#BF0F0B' -> '191 15 11', the space-separated form the CSS variables take. */
export function toTriplet(hex: string): string | null {
  const rgb = parseHex(hex);
  return rgb ? rgb.join(' ') : null;
}

/** The preset a saved colour came from, when it came from one. */
export function presetFor(accent: string): ThemePreset | undefined {
  const wanted = accent.trim().toUpperCase();
  return THEME_PRESETS.find(
    (p) => p.light.toUpperCase() === wanted || p.dark.toUpperCase() === wanted,
  );
}

/**
 * The style block that puts a gym's colour on its own pages.
 *
 * Written as a `<style>` rather than an inline style on the body because
 * the dark variant needs its own rule: one accent cannot serve both modes,
 * since a red dark enough to read on white is too dark to read on black.
 *
 * Returns null when the gym is on the default, so the common case ships no
 * extra bytes and the stylesheet's own values stand.
 */
export function brandCss(accent: string | null | undefined): string | null {
  if (!accent) return null;
  const preset = presetFor(accent);
  const light = preset ? preset.light : accent;
  const dark = preset ? preset.dark : accent;

  const lightTriplet = toTriplet(light);
  const darkTriplet = toTriplet(dark);
  if (!lightTriplet || !darkTriplet) return null;

  if (preset?.key === DEFAULT_PRESET.key) return null;

  return [
    `:root{--accent:${lightTriplet};--accent-ink:${inkFor(light)}}`,
    `.dark{--accent:${darkTriplet};--accent-ink:${inkFor(dark)}}`,
  ].join('');
}
