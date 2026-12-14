'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { THEME_PRESETS, presetFor } from '@/lib/theme';
import { ThemeModePicker } from '@/components/theme-mode';

/**
 * How the gym looks.
 *
 * Two controls that are deliberately not the same control. The colour
 * belongs to the gym -- it is their brand, every member of staff sees it,
 * and it is saved against the organisation. Light or dark belongs to the
 * person sitting at the screen, so it is saved in their browser and nobody
 * else is affected when they change it.
 *
 * Six colours rather than a free picker. A picker lets an owner choose a
 * yellow that no text can sit on; each of these was checked so that the
 * writing on a button stays readable in both light and dark.
 */
export function BrandingCard({
  gymName,
  accentColor,
  logoUpdatedAt,
  canEdit,
}: {
  gymName: string;
  accentColor: string;
  logoUpdatedAt: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [chosen, setChosen] = useState(accentColor.toUpperCase());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [logoAt, setLogoAt] = useState(logoUpdatedAt);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const current = presetFor(chosen);

  async function upload(file: File) {
    setLogoError(null);
    setLogoBusy(true);

    // Read as base64 without the data: prefix the reader adds.
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('That file could not be read.'));
      reader.onload = () => {
        const result = String(reader.result ?? '');
        resolve(result.slice(result.indexOf(',') + 1));
      };
      reader.readAsDataURL(file);
    }).catch(() => null);

    if (!data) {
      setLogoBusy(false);
      setLogoError('That file could not be read.');
      return;
    }

    const response = await fetch('/api/v1/org/logo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data }),
    });
    const payload = await response.json().catch(() => null);
    setLogoBusy(false);

    if (!response.ok) {
      setLogoError(payload?.error?.message ?? 'That logo was not saved.');
      return;
    }
    setLogoAt(payload?.data?.updatedAt ?? new Date().toISOString());
    startTransition(() => router.refresh());
  }

  async function removeLogo() {
    setLogoError(null);
    setLogoBusy(true);
    const response = await fetch('/api/v1/org/logo', { method: 'DELETE' });
    setLogoBusy(false);
    if (!response.ok) {
      setLogoError('That logo was not removed.');
      return;
    }
    setLogoAt(null);
    startTransition(() => router.refresh());
  }

  async function pick(light: string) {
    if (!canEdit || saving) return;
    const previous = chosen;
    setChosen(light.toUpperCase());
    setError(null);
    setSaved(false);
    setSaving(true);

    const response = await fetch('/api/v1/org/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      // The endpoint treats an absent field as "leave alone", so sending
      // only these two cannot disturb the address or the GSTIN.
      body: JSON.stringify({ name: gymName, accentColor: light }),
    });
    setSaving(false);

    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      setChosen(previous);
      setError(payload?.error?.message ?? 'That colour was not saved.');
      return;
    }

    setSaved(true);
    startTransition(() => router.refresh());
  }

  return (
    <section className="card space-y-5 p-5">
      <div>
        <h2 className="text-base font-semibold text-ink">Appearance</h2>
        <p className="mt-0.5 text-base text-ink-muted">
          The colour is your gym&rsquo;s and everyone on your team sees it. Light or dark is
          yours alone.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-base text-rose-700">
          {error}
        </p>
      )}

      <div>
        <p className="text-sm font-medium text-ink">Your logo</p>
        <p className="mt-0.5 text-sm text-ink-muted">
          Shown in the sidebar in place of the initial. PNG, JPEG or WebP, up to 512&nbsp;KB.
        </p>

        {logoError && (
          <p role="alert" className="mt-2 text-sm text-rose-700">
            {logoError}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-card border border-line bg-canvas">
            {logoAt ? (
              // The timestamp busts the cache, so a replaced logo appears at
              // once rather than after somebody clears their browser.
              <img
                src={`/api/v1/org/logo?v=${encodeURIComponent(logoAt)}`}
                alt={`${gymName} logo`}
                className="h-full w-full object-contain"
              />
            ) : (
              <span className="text-lg font-semibold text-ink-subtle">
                {gymName.charAt(0) || 'G'}
              </span>
            )}
          </span>

          {canEdit && (
            <>
              <label className="btn-ghost min-h-11 cursor-pointer">
                {logoBusy ? 'Working…' : logoAt ? 'Replace' : 'Upload a logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  disabled={logoBusy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    // Cleared so picking the same file twice still fires.
                    event.target.value = '';
                    if (file) void upload(file);
                  }}
                />
              </label>
              {logoAt && (
                <button
                  type="button"
                  className="btn-ghost min-h-11 text-rose-700"
                  disabled={logoBusy}
                  onClick={() => void removeLogo()}
                >
                  Remove
                </button>
              )}
            </>
          )}
        </div>

        <p className="mt-2 text-sm text-ink-subtle">
          SVG files are not accepted: they can carry code, and this one would be served from
          your own address.
        </p>
      </div>

      <div className="border-t border-line pt-4">
        <p className="text-sm font-medium text-ink">Your colour</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {THEME_PRESETS.map((preset) => {
            const active = preset.light.toUpperCase() === chosen;
            return (
              <button
                key={preset.key}
                type="button"
                disabled={!canEdit || saving}
                aria-pressed={active}
                onClick={() => pick(preset.light)}
                className={`flex min-h-[3.25rem] items-center gap-3 rounded-card border px-3.5 py-2.5 text-left transition-colors disabled:opacity-60 ${
                  active
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface hover:bg-canvas'
                }`}
              >
                <span
                  aria-hidden
                  className="h-7 w-7 shrink-0 rounded-full ring-1 ring-inset ring-black/10"
                  style={{ backgroundColor: preset.light }}
                />
                <span className="min-w-0">
                  <span className="block truncate text-base font-medium text-ink">
                    {preset.name}
                  </span>
                  <span className="block truncate text-sm text-ink-muted">
                    {preset.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {!canEdit && (
          <p className="mt-2 text-sm text-ink-subtle">
            Only an owner or manager can change the gym&rsquo;s colour.
          </p>
        )}
        {saved && canEdit && (
          <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
            Saved{current ? ` — ${current.name}` : ''}. Everyone on your team sees this.
          </p>
        )}
      </div>

      <div className="border-t border-line pt-4">
        <p className="text-sm font-medium text-ink">Light or dark</p>
        <p className="mt-0.5 text-sm text-ink-muted">
          Saved on this device, for you. It does not change what anybody else sees.
        </p>
        <div className="mt-2">
          <ThemeModePicker />
        </div>
      </div>
    </section>
  );
}
