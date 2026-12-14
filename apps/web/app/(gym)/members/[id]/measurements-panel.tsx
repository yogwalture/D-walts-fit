'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
// Type-only, so none of the server module reaches the browser bundle.
import type { Circumferences } from '@gym/core';

/**
 * Body measurements on a member's profile.
 *
 * The figures shown are the ones somebody measured. BMI is calculated on
 * the server from the weight and height in the same row, so it cannot
 * disagree with them.
 *
 * It is shown as a number and nothing else — no band, no colour, no word
 * like "overweight". BMI does not distinguish muscle from fat, which in a
 * gym is the distinction that matters: a lifter putting on exactly the mass
 * they are working for watches their BMI climb into a band the software
 * calls unhealthy. Handing out that verdict is a clinician's job and this
 * is not a clinician. The number is here because gyms track it; the
 * judgement is left to the people in the room.
 */

export interface MeasurementRow {
  id: string;
  assessedOn: string;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  bodyFatPercent: number | null;
  muscleMassKg: number | null;
  restingHeartRate: number | null;
  circumferences: Circumferences;
  notes: string | null;
  recordedBy: string | null;
}

export interface MeasurementChange {
  sinceDate: string | null;
  weightKg: number | null;
  bmi: number | null;
  bodyFatPercent: number | null;
  waist: number | null;
}

const FIELDS = [
  { name: 'weightKg', label: 'Weight', unit: 'kg', step: '0.1' },
  { name: 'heightCm', label: 'Height', unit: 'cm', step: '0.1' },
  { name: 'bodyFatPercent', label: 'Body fat', unit: '%', step: '0.1' },
  { name: 'muscleMassKg', label: 'Muscle mass', unit: 'kg', step: '0.1' },
  { name: 'restingHeartRate', label: 'Resting heart rate', unit: 'bpm', step: '1' },
] as const;

const GIRTHS = ['chest', 'waist', 'hips', 'arms', 'thighs', 'calves'] as const;

const shortDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** A signed change, worded so that neither direction is called good or bad. */
function Delta({ value, unit }: { value: number | null; unit: string }) {
  if (value === null || value === 0) return null;
  const up = value > 0;
  return (
    <span className="text-sm font-normal text-ink-muted">
      {' '}
      {up ? '+' : '−'}
      {Math.abs(value)}
      {unit}
    </span>
  );
}

export function MeasurementsPanel({
  memberId,
  memberName,
  rows,
  change,
  canRecord,
}: {
  memberId: string;
  memberName: string;
  rows: MeasurementRow[];
  change: MeasurementChange;
  canRecord: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const latest = rows[0];

  const set = (name: string, value: string) =>
    setValues((previous) => ({ ...previous, [name]: value }));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    const circumferences: Record<string, string> = {};
    for (const girth of GIRTHS) {
      const raw = values[girth];
      if (raw) circumferences[girth] = raw;
    }

    const response = await fetch('/api/v1/fitness/measurements', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        memberId,
        weightKg: values.weightKg || undefined,
        heightCm: values.heightCm || undefined,
        bodyFatPercent: values.bodyFatPercent || undefined,
        muscleMassKg: values.muscleMassKg || undefined,
        restingHeartRate: values.restingHeartRate || undefined,
        circumferences: Object.keys(circumferences).length > 0 ? circumferences : undefined,
        notes: notes.trim() || undefined,
      }),
    });

    const payload = await response.json().catch(() => null);
    setSubmitting(false);

    if (!response.ok) {
      // Put each complaint next to the box it is about. A banner saying
      // "check the highlighted fields" with nothing highlighted is how a
      // form stops being fixable.
      const details: Array<{ field?: string; issue?: string }> = payload?.error?.details ?? [];
      const byField: Record<string, string> = {};
      for (const detail of details) {
        if (detail.field && detail.issue) {
          byField[detail.field.replace('circumferences.', '')] = detail.issue;
        }
      }
      setFieldErrors(byField);
      setError(payload?.error?.message ?? 'That measurement was not saved.');
      return;
    }

    setValues({});
    setNotes('');
    setOpen(false);
    startTransition(() => router.refresh());
  }

  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Measurements</h2>
          <p className="mt-0.5 text-base text-ink-muted">
            {rows.length === 0
              ? `Nothing recorded for ${memberName} yet.`
              : `Last taken ${shortDate(latest!.assessedOn)}.`}
          </p>
        </div>
        {canRecord && !open && (
          <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
            Record
          </button>
        )}
      </div>

      {rows.length > 0 && (
        <dl className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
          {[
            { label: 'Weight', value: latest!.weightKg, unit: 'kg', delta: change.weightKg },
            { label: 'BMI', value: latest!.bmi, unit: '', delta: change.bmi },
            {
              label: 'Body fat',
              value: latest!.bodyFatPercent,
              unit: '%',
              delta: change.bodyFatPercent,
            },
            {
              label: 'Waist',
              value: latest!.circumferences.waist ?? null,
              unit: 'cm',
              delta: change.waist,
            },
          ].map((figure) => (
            <div key={figure.label} className="bg-surface p-4">
              <dt className="text-sm font-medium text-ink-muted">{figure.label}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums text-ink">
                {figure.value === null ? (
                  <span className="font-light text-ink-subtle">—</span>
                ) : (
                  <>
                    {figure.value}
                    {figure.unit}
                    <Delta value={figure.delta} unit={figure.unit} />
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {change.sinceDate && (
        <p className="border-t border-line px-5 py-2 text-sm text-ink-subtle">
          Change since {shortDate(change.sinceDate)}, the first reading on record.
        </p>
      )}

      {open && (
        <form onSubmit={onSubmit} className="border-t border-line p-5">
          {error && (
            <p role="alert" className="mb-4 text-base text-rose-700">
              {error}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            {FIELDS.map((field) => (
              <label key={field.name} className="block">
                <span className="text-sm font-medium text-ink-muted">
                  {field.label} <span className="text-ink-subtle">({field.unit})</span>
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step={field.step}
                  className="input mt-1"
                  value={values[field.name] ?? ''}
                  aria-invalid={Boolean(fieldErrors[field.name])}
                  onChange={(event) => set(field.name, event.target.value)}
                />
                {fieldErrors[field.name] && (
                  <span className="mt-1 block text-sm text-rose-700">
                    {fieldErrors[field.name]}
                  </span>
                )}
              </label>
            ))}
          </div>

          <p className="mt-5 text-sm font-medium text-ink-muted">Circumferences (cm)</p>
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            {GIRTHS.map((girth) => (
              <label key={girth} className="block">
                <span className="text-sm capitalize text-ink-muted">{girth}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  className="input mt-1"
                  value={values[girth] ?? ''}
                  aria-invalid={Boolean(fieldErrors[girth])}
                  onChange={(event) => set(girth, event.target.value)}
                />
                {fieldErrors[girth] && (
                  <span className="mt-1 block text-sm text-rose-700">{fieldErrors[girth]}</span>
                )}
              </label>
            ))}
          </div>

          <label className="mt-5 block">
            <span className="text-sm font-medium text-ink-muted">Notes</span>
            <textarea
              className="input mt-1"
              rows={2}
              value={notes}
              maxLength={2000}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>

          <p className="mt-3 text-sm text-ink-subtle">
            Leave anything you did not measure empty. Height carries forward from the last
            reading, so BMI keeps working when you only use the scales.
          </p>

          <div className="mt-5 flex gap-3">
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save measurement'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {rows.length > 1 && (
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full text-base">
            <thead>
              <tr className="border-b border-line text-left text-sm text-ink-muted">
                <th scope="col" className="px-5 py-2 font-medium">Date</th>
                <th scope="col" className="px-5 py-2 font-medium">Weight</th>
                <th scope="col" className="px-5 py-2 font-medium">BMI</th>
                <th scope="col" className="px-5 py-2 font-medium">Body fat</th>
                <th scope="col" className="px-5 py-2 font-medium">Waist</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-2.5 whitespace-nowrap">{shortDate(row.assessedOn)}</td>
                  <td className="px-5 py-2.5 tabular-nums">
                    {row.weightKg === null ? '—' : `${row.weightKg} kg`}
                  </td>
                  <td className="px-5 py-2.5 tabular-nums">{row.bmi ?? '—'}</td>
                  <td className="px-5 py-2.5 tabular-nums">
                    {row.bodyFatPercent === null ? '—' : `${row.bodyFatPercent}%`}
                  </td>
                  <td className="px-5 py-2.5 tabular-nums">
                    {row.circumferences.waist === undefined
                      ? '—'
                      : `${row.circumferences.waist} cm`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
