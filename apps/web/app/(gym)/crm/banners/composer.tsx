'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Writing a banner.
 *
 * The preview is the actual banner markup, not an impression of it, so what
 * the owner approves is what a member sees. It is the same component the
 * member portal renders — imported, not copied — because a preview that
 * drifts from the real thing is worse than none.
 */

import { BannerPanel } from '@/components/banner-panel';

const AUDIENCES = [
  { value: 'all', label: 'Everyone' },
  { value: 'active', label: 'Active members' },
  { value: 'expiring', label: 'Expiring this week' },
  { value: 'lapsed', label: 'Lapsed this week' },
  { value: 'expired', label: 'Expired' },
  { value: 'unpaid', label: 'Owes money' },
  { value: 'demo', label: 'On a trial' },
] as const;

/** Somewhere a member can actually be sent. Not a free-text URL. */
const DESTINATIONS = [
  { value: '', label: 'No button' },
  { value: '/my/payments', label: 'Their payments' },
  { value: '/my/classes', label: 'Class timetable' },
  { value: '/my/workout', label: 'Their workout' },
  { value: '/my', label: 'Their home screen' },
] as const;

const todayIso = () => new Date().toISOString().slice(0, 10);
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export function BannerComposer() {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [audience, setAudience] = useState<string>('expiring');
  const [startsOn, setStartsOn] = useState(todayIso());
  const [endsOn, setEndsOn] = useState(inDays(14));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    setSaving(true);

    const response = await fetch('/api/v1/crm/banners', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        body: body.trim() || undefined,
        ctaLabel: ctaUrl ? ctaLabel.trim() || undefined : undefined,
        ctaUrl: ctaUrl || undefined,
        audience,
        startsOn,
        endsOn,
      }),
    });

    const payload = await response.json().catch(() => null);
    setSaving(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'The banner was not saved.');
      return;
    }

    setTitle('');
    setBody('');
    setCtaLabel('');
    setCtaUrl('');
    startTransition(() => router.refresh());
  }

  const ready = title.trim().length > 0 && startsOn <= endsOn;

  return (
    <form
      className="card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !saving) void save();
      }}
    >
      <h2 className="text-base font-semibold text-ink">New banner</h2>
      <p className="mt-0.5 text-sm text-ink-muted">
        Shows on the home screen of the members you choose, between the two dates, then takes
        itself down.
      </p>

      {error && (
        <p role="alert" className="mt-4 text-base text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      <label className="mt-4 block">
        <span className="text-sm font-medium text-ink-muted">Headline</span>
        <input
          className="input mt-1"
          value={title}
          maxLength={80}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Renew before the 31st and get two weeks free"
        />
      </label>

      <label className="mt-4 block">
        <span className="text-sm font-medium text-ink-muted">Detail (optional)</span>
        <textarea
          className="input mt-1"
          rows={2}
          maxLength={240}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Applies to monthly and quarterly plans. Ask at the desk."
        />
      </label>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-ink-muted">Who sees it</span>
          <select
            className="input mt-1"
            value={audience}
            onChange={(event) => setAudience(event.target.value)}
          >
            {AUDIENCES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-medium text-ink-muted">Button goes to</span>
          <select
            className="input mt-1"
            value={ctaUrl}
            onChange={(event) => {
              setCtaUrl(event.target.value);
              if (!event.target.value) setCtaLabel('');
              else if (!ctaLabel) setCtaLabel('Have a look');
            }}
          >
            {DESTINATIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {ctaUrl && (
        <label className="mt-4 block">
          <span className="text-sm font-medium text-ink-muted">Button text</span>
          <input
            className="input mt-1"
            value={ctaLabel}
            maxLength={32}
            onChange={(event) => setCtaLabel(event.target.value)}
          />
        </label>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-ink-muted">Starts</span>
          <input
            type="date"
            className="input mt-1"
            value={startsOn}
            onChange={(event) => setStartsOn(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink-muted">Ends</span>
          <input
            type="date"
            className="input mt-1"
            value={endsOn}
            min={startsOn}
            onChange={(event) => setEndsOn(event.target.value)}
          />
        </label>
      </div>

      {title.trim() && (
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium text-ink-muted">
            This is what the member sees
          </p>
          <BannerPanel
            banner={{
              id: 'preview',
              title: title.trim(),
              body: body.trim() || null,
              ctaLabel: ctaUrl ? ctaLabel.trim() || 'Have a look' : null,
              ctaUrl: ctaUrl || null,
            }}
            preview
          />
        </div>
      )}

      <div className="mt-5 flex items-center gap-3">
        <button type="submit" className="btn-primary" disabled={!ready || saving}>
          {saving ? 'Saving…' : 'Save banner'}
        </button>
        {!ready && title.trim().length === 0 && (
          <span className="text-sm text-ink-muted">A headline is the one thing it needs.</span>
        )}
      </div>
    </form>
  );
}
