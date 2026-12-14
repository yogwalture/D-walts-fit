'use client';

import { useState } from 'react';

/**
 * The branch check-in code.
 *
 * A gym prints this, sticks it by the door, and members scan it on the way
 * in. The code is a rotating token: issuing a new one revokes the old, which
 * is the entire reason it can be rotated — a code photographed and passed
 * around a WhatsApp group is useless the moment reception issues a fresh
 * one.
 *
 * Only the hash of the token is stored, so a code that has already been
 * issued cannot be shown again. That is deliberate and it shapes this
 * screen: there is no "view the current code", because a database that
 * could show it to you could show it to anyone who reached the database.
 * You print it when you issue it, and if you lose the printout you issue
 * another.
 */

export function QrIssuer({
  branches,
}: {
  branches: Array<{ id: string; name: string }>;
}) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [svg, setSvg] = useState<string | null>(null);
  const [issuedFor, setIssuedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const branchName = branches.find((b) => b.id === branchId)?.name ?? '';

  async function issue() {
    setError(null);
    setWorking(true);

    const response = await fetch('/api/v1/attendance/qr', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ branchId }),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      setWorking(false);
      setError(payload?.error?.message ?? 'The code was not issued. The old one still works.');
      return;
    }

    try {
      // Loaded only when somebody actually issues a code, so the library
      // is not in the bundle of every other screen.
      const QRCode = (await import('qrcode')).default;
      const drawn = await QRCode.toString(payload.data.payload, {
        type: 'svg',
        margin: 1,
        // High correction, because this gets printed, taped to a wall by a
        // door, and read in whatever light the gym has.
        errorCorrectionLevel: 'H',
        width: 320,
      });
      setSvg(drawn);
      setIssuedFor(branchName);
    } catch {
      setError('The code was issued but could not be drawn. Issue it again.');
    }

    setWorking(false);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card p-5 print:hidden">
        <h2 className="text-base font-semibold text-ink">Issue a code</h2>

        {branches.length > 1 && (
          <label className="mt-4 block">
            <span className="text-sm font-medium text-ink-muted">Branch</span>
            <select
              className="input mt-1"
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
            >
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="mt-4 rounded-card border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950">
          <p className="text-sm text-amber-900 dark:text-amber-200">
            Issuing a new code <strong>stops the old one working</strong>. Anything already
            printed and on the wall will need replacing.
          </p>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-base text-rose-700">
            {error}
          </p>
        )}

        <button
          type="button"
          className="btn-primary mt-5"
          onClick={issue}
          disabled={!branchId || working}
        >
          {working ? 'Issuing…' : svg ? 'Issue a new code' : 'Issue code'}
        </button>

        <p className="mt-4 text-sm text-ink-subtle">
          Only a hash of the code is stored, so it cannot be shown again once you leave this
          page. Print it now, or issue another when you need one.
        </p>
      </div>

      <div className="card p-5">
        <h2 className="text-base font-semibold text-ink print:hidden">
          {svg ? `${issuedFor} — check-in code` : 'Nothing issued yet'}
        </h2>

        {svg ? (
          <>
            <figure className="mt-4 text-center">
              <div
                className="mx-auto w-full max-w-[320px] [&>svg]:h-auto [&>svg]:w-full"
                // The SVG is produced in this browser by the QR library from
                // the payload the API returned. Nothing user-written reaches
                // it, so there is no markup here that somebody else wrote.
                dangerouslySetInnerHTML={{ __html: svg }}
              />
              <figcaption className="mt-3 text-base font-medium text-ink">{issuedFor}</figcaption>
              <p className="text-sm text-ink-muted">Scan to check in</p>
            </figure>

            <button
              type="button"
              className="btn-ghost mt-5 w-full print:hidden"
              onClick={() => window.print()}
            >
              Print
            </button>
          </>
        ) : (
          <p className="mt-4 text-base text-ink-muted">
            Issue a code and it appears here, ready to print.
          </p>
        )}
      </div>
    </div>
  );
}
