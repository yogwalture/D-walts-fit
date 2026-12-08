'use client';

import { useState } from 'react';
import { SessionPlayer, type SessionDay } from './session';

/**
 * The button that turns a plan into a session.
 *
 * The plan below it is for reading; this is for doing. It opens on the day
 * the plan says is next, which is almost always the one somebody wants when
 * they are already standing in the gym.
 */
export function StartSession({ day }: { day: SessionDay }) {
  const [open, setOpen] = useState(false);

  if (day.items.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-primary min-h-14 w-full text-base"
      >
        Start {day.label}
        <span className="font-normal opacity-80">
          · {day.items.length} {day.items.length === 1 ? 'exercise' : 'exercises'}
        </span>
      </button>

      {open && <SessionPlayer day={day} onClose={() => setOpen(false)} />}
    </>
  );
}
