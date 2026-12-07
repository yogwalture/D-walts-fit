'use client';

import { useEffect, useState } from 'react';

/**
 * Getting the member app onto a phone.
 *
 * There is no app store listing and there does not need to be: this is a
 * progressive web app, and every modern phone can put it on the home
 * screen from the browser. What phones will NOT do is agree on how.
 *
 * Android fires `beforeinstallprompt`, which we catch and keep so the
 * button can do the whole job in one tap. iPhone fires nothing and has no
 * API at all — Safari's Share menu is the only route — so on iPhone the
 * honest thing is to say that, clearly, rather than show a button that
 * cannot work.
 */

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type Platform = 'android' | 'ios' | 'desktop' | 'installed';

export function InstallApp() {
  const [deferred, setDeferred] = useState<InstallPrompt | null>(null);
  const [platform, setPlatform] = useState<Platform>('desktop');
  const [done, setDone] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      // Safari's own flag, which predates the standard and is still the
      // only way to know on an iPhone.
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (standalone) {
      setPlatform('installed');
      return;
    }

    const ua = window.navigator.userAgent;
    const iOS = /iPad|iPhone|iPod/.test(ua) ||
      // iPad on iOS 13+ reports itself as a Mac, and the touch points are
      // the only thing that gives it away.
      (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);

    setPlatform(iOS ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop');

    const keep = (event: Event) => {
      event.preventDefault();
      setDeferred(event as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', keep);

    const installed = () => setDone(true);
    window.addEventListener('appinstalled', installed);

    return () => {
      window.removeEventListener('beforeinstallprompt', keep);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    // A prompt can only be used once. Dropping it either way keeps the
    // button from doing nothing on a second press.
    setDeferred(null);
    if (outcome === 'accepted') setDone(true);
  }

  return (
    <section
      aria-labelledby="install-heading"
      className="border-t border-line bg-surface"
      id="get-the-app"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-[1fr_auto] lg:items-center lg:px-6">
        <div className="max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-accent">
            For your members
          </p>
          <h2
            id="install-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
          >
            Put the member app on their phone
          </h2>
          <p className="mt-3 text-lg text-ink-muted">
            Membership card, class booking, workout plan and online renewal — installed from
            the browser, no app store, nothing to download and no updates to chase.
          </p>

          <div className="mt-6">
            {done || platform === 'installed' ? (
              <p className="inline-flex items-center gap-2 rounded-control bg-accent-soft px-4 py-2.5 text-base font-medium text-accent">
                <span aria-hidden>✓</span> Installed on this device
              </p>
            ) : deferred ? (
              <button type="button" className="btn-primary" onClick={install}>
                Install the app
              </button>
            ) : (
              <a href="/my" className="btn-primary">
                Open the member app
              </a>
            )}

            <p className="mt-3 text-sm text-ink-subtle">
              Members sign in with their phone number and a code. No password to remember.
            </p>
          </div>
        </div>

        <div className="w-full rounded-card border border-line bg-canvas p-6 lg:w-80">
          <h3 className="text-base font-semibold text-ink">How to install</h3>

          <Steps
            heading="On iPhone"
            open={platform === 'ios'}
            steps={[
              'Open this page in Safari',
              'Tap the Share button',
              'Choose Add to Home Screen',
            ]}
          />
          <Steps
            heading="On Android"
            open={platform === 'android' || platform === 'desktop'}
            steps={['Open this page in Chrome', 'Tap the ⋮ menu', 'Choose Install app']}
          />

          <p className="mt-5 border-t border-line pt-4 text-sm text-ink-muted">
            Works offline for the pages already seen, so it still opens in a basement gym.
          </p>
        </div>
      </div>
    </section>
  );
}

function Steps({
  heading,
  steps,
  open,
}: {
  heading: string;
  steps: string[];
  open: boolean;
}) {
  return (
    <details open={open} className="group mt-4 border-t border-line pt-4 first-of-type:border-0">
      <summary className="flex cursor-pointer list-none items-center justify-between text-base font-medium text-ink">
        {heading}
        <span
          aria-hidden
          className="text-ink-subtle transition-transform group-open:rotate-90"
        >
          ›
        </span>
      </summary>
      <ol className="mt-3 space-y-2">
        {steps.map((step, index) => (
          <li key={step} className="flex gap-2.5 text-sm text-ink-muted">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-ink-muted">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </details>
  );
}
