import type { Metadata } from 'next';
import { withTenant } from '@gym/db';
import { requireActor, holds } from '@/lib/current-session';
import { PageHeader } from '@/components/ui';
import { QrIssuer } from './qr-client';

export const metadata: Metadata = { title: 'Check-in code' };
export const dynamic = 'force-dynamic';

/**
 * The printable check-in code for a branch.
 *
 * The scanning side of this has worked since the attendance module shipped;
 * what was missing was any way for a gym to get a code onto a wall without
 * somebody calling support. Issuing, printing and re-issuing are the whole
 * screen.
 */
export default async function BranchQrPage() {
  const { session, ctx } = await requireActor('/attendance/qr');

  // The API enforces this too. Gating here as well keeps the branch names
  // off the screen of somebody who could never issue a code with them.
  const canIssue = holds(session, 'attendance.checkin.create');

  const branches = await withTenant(ctx, (tx) =>
    tx.branch.findMany({
      where: { deletedAt: null, isActive: true },
      select: { id: true, name: true },
      orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
      take: 100,
    }),
  );

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <PageHeader
          title="Check-in code"
          subtitle="Print it, put it by the door, and members scan it on the way in."
        />
      </div>

      {!canIssue ? (
        <p className="card p-5 text-base text-ink-muted">
          Your role does not allow issuing check-in codes.
        </p>
      ) : branches.length === 0 ? (
        <p className="card p-5 text-base text-ink-muted">
          This gym has no active branch to issue a code for.
        </p>
      ) : (
        <QrIssuer branches={branches} />
      )}
    </div>
  );
}
