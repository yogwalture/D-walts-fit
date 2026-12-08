'use client';

import { useState } from 'react';

/**
 * The coaching panel: the clip, then what to do, then what not to.
 *
 * Used in two places — the library card a trainer browses and the guided
 * session a member works through — because a member mid-set wants the same
 * three things a trainer wants, in the same order.
 *
 * The ordering is deliberate. The video answers "what does this look like",
 * the do's answer "what am I aiming for", and the don'ts come last because
 * a list of mistakes read before the movement makes people tentative. On a
 * phone, mid-workout, people read the first two lines of anything, so the
 * most important cue is always first in each list.
 */

export interface Coaching {
  dos: string[];
  donts: string[];
  /** The clip that ships with the product, the same for every gym. */
  coachVideoUrl: string | null;
  /** This gym's own footage of its own machine. */
  gymClip: { id: string; url: string; title: string | null } | null;
}

/** Extensions a browser will play inline in a <video> element. */
const PLAYABLE = /\.(mp4|webm|ogv|ogg|m4v|mov)(\?|#|$)/i;

/**
 * A clip, played inline where the browser can and linked where it cannot.
 *
 * A gym can paste any link here, including a page on a video site rather
 * than a file. Dropping such a link into a <video> tag produces a black
 * rectangle that never plays, which reads as a broken product, so anything
 * that is not plainly a video file is offered as a link instead.
 */
function Clip({ url, label }: { url: string; label: string }) {
  const [failed, setFailed] = useState(false);
  const playable = PLAYABLE.test(url) && !failed;

  if (!playable) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer noopener"
        className="flex min-h-11 items-center gap-2 rounded-control bg-surface-muted px-3 text-sm font-medium text-accent"
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 fill-current">
          <path d="M8 5v10l8-5-8-5Z" />
        </svg>
        {failed ? 'Open video (it would not play here)' : `Open ${label.toLowerCase()}`}
      </a>
    );
  }

  return (
    <figure className="space-y-1.5">
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        className="w-full rounded-control bg-black"
        aria-label={label}
      />
      <figcaption className="text-xs text-ink-subtle">{label}</figcaption>
    </figure>
  );
}

export function ExerciseCoaching({ coaching }: { coaching: Coaching }) {
  const { dos, donts, coachVideoUrl, gymClip } = coaching;

  if (!dos.length && !donts.length && !coachVideoUrl && !gymClip) return null;

  return (
    <div className="space-y-3.5">
      {/*
        A gym's own clip comes first when it exists. A member standing in
        front of this gym's actual machine is better served by footage of
        that machine than by a generic demonstration of a different one.
      */}
      {gymClip && <Clip url={gymClip.url} label={gymClip.title || 'Our machine'} />}
      {coachVideoUrl && <Clip url={coachVideoUrl} label="Demonstration" />}

      {dos.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Do</h4>
          <ul className="mt-1.5 space-y-1.5">
            {dos.map((line) => (
              <li key={line} className="flex gap-2 text-sm leading-relaxed text-ink">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="mt-0.5 h-4 w-4 shrink-0 fill-emerald-600 dark:fill-emerald-500"
                >
                  <path d="M8.1 14.3 4.3 10.5l1.4-1.4 2.4 2.4 5.9-5.9 1.4 1.4-7.3 7.3Z" />
                </svg>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {donts.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-rose-700 dark:text-rose-400">Don&rsquo;t</h4>
          <ul className="mt-1.5 space-y-1.5">
            {donts.map((line) => (
              <li key={line} className="flex gap-2 text-sm leading-relaxed text-ink">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  className="mt-0.5 h-4 w-4 shrink-0 fill-rose-600 dark:fill-rose-500"
                >
                  <path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm1 11H9v-2h2v2Zm0-3.5H9V5h2v4.5Z" />
                </svg>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
