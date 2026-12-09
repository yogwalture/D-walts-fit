'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { GymProfile } from '@gym/core';
import { Card } from '@/components/ui';

/**
 * One form over three tables.
 *
 * A gym owner should not have to know that the name lives on the
 * organization, the GSTIN on its settings and the address on the branch.
 * They fill in one screen and the service sorts it out.
 */
export function GymProfileForm({
  profile,
  canEdit,
}: {
  profile: GymProfile;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  /**
   * Which field was wrong and why.
   *
   * The API answers a bad GSTIN with "Please correct the highlighted
   * fields" and a list naming the field and the reason. Showing only the
   * sentence leaves somebody staring at eleven inputs with nothing
   * highlighted and no idea which one it means.
   */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    setFieldErrors({});
    setSaved(false);

    const body = Object.fromEntries(
      [
        'name',
        'legalName',
        'gstin',
        'panNumber',
        'contactPhone',
        'contactEmail',
        'addressLine1',
        'addressLine2',
        'city',
        'state',
        'postalCode',
      ].map((field) => [field, String(form.get(field) ?? '').trim()]),
    );

    const response = await fetch('/api/v1/org/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    const payload = await response.json().catch(() => null);
    setBusy(false);

    if (!response.ok) {
      const details: Array<{ field?: string; issue?: string }> = payload?.error?.details ?? [];
      const byField: Record<string, string> = {};
      for (const detail of details) {
        if (detail.field && detail.issue) byField[detail.field] = detail.issue;
      }
      setFieldErrors(byField);
      setError(
        details.length > 0
          ? null
          : (payload?.error?.message ?? 'That did not save. Please try again.'),
      );

      // Put the first bad field in front of them rather than making them
      // hunt for it on a phone.
      const first = details[0]?.field;
      if (first) document.getElementById(`gym-${first}`)?.focus();
      return;
    }

    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {!profile.invoiceReady && (
        <p className="rounded-card border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <span className="font-medium">Invoices are incomplete. </span>
          A tax invoice needs your GSTIN, your address and the state it is in — the state is what
          decides whether tax is split CGST and SGST or charged as IGST.
        </p>
      )}

      <Card>
        <h2 className="text-base font-semibold text-ink">Name</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field
            label="Gym name"
            name="name"
            defaultValue={profile.name}
            required
            disabled={!canEdit}
            error={fieldErrors.name}
          />
          <Field
            label="Registered name"
            name="legalName"
            defaultValue={profile.legalName ?? ''}
            hint="Only if it differs from the name above"
            disabled={!canEdit}
          
            error={fieldErrors.legalName}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-ink">Address</h2>
        <p className="mt-0.5 text-sm text-ink-muted">Printed on invoices and shown to members.</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field
              label="Address"
              name="addressLine1"
              defaultValue={profile.addressLine1 ?? ''}
              disabled={!canEdit}
            
            error={fieldErrors.addressLine1}
          />
          </div>
          <div className="sm:col-span-2">
            <Field
              label="Area or landmark"
              name="addressLine2"
              defaultValue={profile.addressLine2 ?? ''}
              disabled={!canEdit}
            
            error={fieldErrors.addressLine2}
          />
          </div>
          <Field label="City" name="city" defaultValue={profile.city ?? ''} disabled={!canEdit} 
            error={fieldErrors.city}
          />
          <Field
            label="State"
            name="state"
            defaultValue={profile.state ?? ''}
            hint="Decides how GST is split"
            disabled={!canEdit}
          
            error={fieldErrors.state}
          />
          <Field
            label="PIN code"
            name="postalCode"
            defaultValue={profile.postalCode ?? ''}
            inputMode="numeric"
            disabled={!canEdit}
          
            error={fieldErrors.postalCode}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-ink">Contact</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field
            label="Phone"
            name="contactPhone"
            defaultValue={profile.contactPhone ?? ''}
            inputMode="tel"
            disabled={!canEdit}
          
            error={fieldErrors.contactPhone}
          />
          <Field
            label="Email"
            name="contactEmail"
            type="email"
            defaultValue={profile.contactEmail ?? ''}
            disabled={!canEdit}
          
            error={fieldErrors.contactEmail}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-ink">Tax</h2>
        <p className="mt-0.5 text-sm text-ink-muted">
          Leave blank if you are not registered. Nothing here is guessed — what you enter is what
          prints.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field
            label="GSTIN"
            name="gstin"
            defaultValue={profile.gstin ?? ''}
            hint="15 characters, like 27ABCDE1234F1Z5"
            disabled={!canEdit}
          
            error={fieldErrors.gstin}
          />
          <Field
            label="PAN"
            name="panNumber"
            defaultValue={profile.panNumber ?? ''}
            hint="10 characters, like ABCDE1234F"
            disabled={!canEdit}
          
            error={fieldErrors.panNumber}
          />
        </div>
      </Card>

      {error && <p className="text-sm text-danger">{error}</p>}
      {saved && !error && <p className="text-sm text-accent">Saved.</p>}

      {canEdit && (
        <button type="submit" disabled={busy} className="btn-primary min-h-11">
          {busy ? 'Saving…' : 'Save details'}
        </button>
      )}
    </form>
  );
}

function Field({
  label,
  name,
  hint,
  error,
  ...props
}: {
  label: string;
  name: string;
  hint?: string;
  error?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `gym-${name}`;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`input mt-1 min-h-11 ${error ? 'border-danger' : ''}`}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-danger">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-ink-subtle">{hint}</p>
      )}
    </div>
  );
}
