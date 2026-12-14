'use client';

import { useEffect, useState } from 'react';
import { THEME_MODES, type ThemeMode } from '@/lib/theme';

const KEY = 'gym-theme-mode';

/**
 * Light, dark, or whatever the phone is set to.
 *
 * Stored in the browser rather than against the account on purpose. Two
 * receptionists share one desk and disagree about this; one of them works
 * nights. It is a property of the person and the screen in front of them,
 * not of the gym, and syncing it to the server would mean one of them
 * losing the argument every time the other signs in.
 *
 * `system` is the default and is a live subscription, not a one-off read:
 * a phone that flips to dark at sunset should take the app with it without
 * a reload.
 */
export function applyMode(mode: ThemeMode): void {
  const dark =
    mode === 'dark' ||
    (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}

export function readMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // Private browsing refuses localStorage. The default is still correct.
  }
  return 'system';
}

const LABEL: Record<ThemeMode, string> = {
  system: 'Match my phone',
  light: 'Light',
  dark: 'Dark',
};

export function ThemeModePicker() {
  // Server and client must agree on the first paint or React complains, so
  // the real value is read after mount rather than during render.
  const [mode, setMode] = useState<ThemeMode>('system');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setMode(readMode());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    applyMode(mode);
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      // Nothing to do: the choice still applies for this visit.
    }
  }, [mode, ready]);

  // Following the system means following it as it changes, not as it was
  // when the page loaded.
  useEffect(() => {
    if (mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyMode('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Appearance">
      {THEME_MODES.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={ready && mode === value}
          onClick={() => setMode(value)}
          className={
            ready && mode === value
              ? 'min-h-11 rounded-control bg-accent px-3.5 text-sm font-medium text-accent-ink'
              : 'min-h-11 rounded-control border border-line px-3.5 text-sm font-medium text-ink-muted hover:bg-canvas'
          }
        >
          {LABEL[value]}
        </button>
      ))}
    </div>
  );
}

/**
 * Applies the saved mode before the first paint.
 *
 * Without this the page renders light, then switches to dark once React has
 * hydrated -- a white flash on every navigation for anybody using dark
 * mode, which is worst in the dark, which is when they are using it. It has
 * to be a blocking inline script in the head for that reason; nothing else
 * runs early enough.
 */
export function ThemeScript({ nonce }: { nonce?: string }) {
  const js = `(function(){try{var m=localStorage.getItem('${KEY}')||'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark')}catch(e){}})()`;
  // The nonce is not optional in practice. This app sends
  // `script-src 'self' 'nonce-...' 'strict-dynamic'` with no
  // 'unsafe-inline', so an inline script without it is refused by the
  // browser and never runs -- which would show up only as a white flash on
  // somebody else's phone, in the dark, where nobody would think to look.
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: js }} />;
}
