'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';

/**
 * Writing an announcement to members.
 *
 * It says plainly, on the screen, that this appears inside the member's
 * app and is not a text message. A gym that believes it has just sent 400
 * SMS when it has not will find out at the worst possible moment — the
 * Sunday nobody turned up because nobody was told.
 *
 * The recipient count is fetched as the audience changes, before anything
 * is sent. "Send to everyone who owes money" is a different decision at
 * nine people than at nine hundred.
 */

const AUDIENCES = [
  { value: 'all', label: 'Everyone' },
  { value: 'active', label: 'Active members' },
  { value: 'expiring', label: 'Expiring this week' },
  { value: 'lapsed', label: 'Lapsed this week' },
  { value: 'expired', label: 'Expired' },
  { value: 'unpaid', label: 'Owes money' },
  { value: 'demo', label: 'On a trial' },
] as const;

export function ComposeAnnouncement() {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<string>('active');
  const [reach, setReach] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ count: number } | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Count the audience whenever it changes, so the number on the button is
  // the number that will actually be written to.
  useEffect(() => {
    const controller = new AbortController();
    setReach(null);

    fetch(`/api/v1/comms/announcements/audience?audience=${audience}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => setReach(payload?.data?.count ?? null))
      .catch(() => undefined);

    return () => controller.abort();
  }, [audience]);

  async function send() {
    setError(null);
    setSending(true);

    const response = await fetch('/api/v1/comms/announcements', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        body: body.trim() || undefined,
        audience,
      }),
    });

    const payload = await response.json().catch(() => null);
    setSending(false);
    setConfirming(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? 'The announcement was not sent.');
      return;
    }

    setSent({ count: payload.data.sent });
    setTitle('');
    setBody('');
    startTransition(() => router.refresh());
  }

  if (sent) {
    return (
      <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-base text-ink">
          {sent.count === 0 ? (
            <>Nobody matched that audience, so nothing was sent.</>
          ) : (
            <>
              Sent to{' '}
              <span className="font-semibold tabular-nums">
                {sent.count.toLocaleString('en-IN')}
              </span>{' '}
              {sent.count === 1 ? 'member' : 'members'}. They will see it next time they open
              the app.
            </>
          )}
        </p>
        <button type="button" className="btn-ghost" onClick={() => setSent(null)}>
          Write another
        </button>
      </div>
    );
  }

  return (
    <form
      className="card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        setConfirming(true);
      }}
    >
      <div className="rounded-card border border-line bg-canvas px-4 py-3">
        <p className="text-sm text-ink-muted">
          This appears inside the member&rsquo;s app. It is <strong>not</strong> an SMS or a
          WhatsApp message, and it does not use your message credits.
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-base text-rose-700">
          {error}
        </p>
      )}

      <label className="mt-4 block">
        <span className="text-sm font-medium text-ink-muted">Title</span>
        <input
          className="input mt-1"
          value={title}
          required
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Closed this Sunday for maintenance"
        />
      </label>

      <label className="mt-4 block">
        <span className="text-sm font-medium text-ink-muted">Message</span>
        <textarea
          className="input mt-1"
          rows={4}
          value={body}
          maxLength={2000}
          onChange={(event) => setBody(event.target.value)}
          placeholder="We are servicing the equipment. Back to normal hours on Monday."
        />
      </label>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-ink-muted">Who gets it</legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {AUDIENCES.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={audience === option.value}
              onClick={() => setAudience(option.value)}
              className={
                audience === option.value
                  ? 'min-h-[2.75rem] rounded-control bg-accent px-3 text-sm font-medium text-accent-ink'
                  : 'min-h-[2.75rem] rounded-control border border-line px-3 text-sm font-medium text-ink-muted hover:bg-canvas'
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <p className="mt-4 text-base text-ink-muted">
        {reach === null ? (
          'Counting…'
        ) : (
          <>
            Reaches{' '}
            <span className="font-semibold tabular-nums text-ink">
              {reach.toLocaleString('en-IN')}
            </span>{' '}
            {reach === 1 ? 'member' : 'members'}.
          </>
        )}
      </p>

      {confirming ? (
        <div className="mt-5 rounded-card border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950">
          <p className="text-base text-amber-900 dark:text-amber-200">
            Send &ldquo;{title.trim()}&rdquo; to {reach?.toLocaleString('en-IN') ?? 'these'}{' '}
            {reach === 1 ? 'member' : 'members'}? It cannot be unsent.
          </p>
          <div className="mt-3 flex gap-3">
            <button type="button" className="btn-primary" onClick={send} disabled={sending}>
              {sending ? 'Sending…' : 'Yes, send it'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="submit" className="btn-primary mt-5" disabled={!title.trim()}>
          Review and send
        </button>
      )}
    </form>
  );
}
