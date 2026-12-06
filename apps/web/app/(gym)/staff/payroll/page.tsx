import type { Metadata } from 'next';
import Link from 'next/link';
import { listPayrollRuns, payrollLabel } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import {
  Badge,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  StatTile,
  rupees,
  shortDate,
} from '@/components/ui';
import { OpenMonthPanel } from './open-month-panel';

export const metadata: Metadata = { title: 'Payroll' };
export const dynamic = 'force-dynamic';

const TONES: Record<string, 'active' | 'expiring' | 'expired' | 'frozen' | 'neutral'> = {
  DRAFT: 'expiring',
  APPROVED: 'frozen',
  PAID: 'active',
  CANCELLED: 'neutral',
};

const SAID: Record<string, string> = {
  DRAFT: 'Draft',
  APPROVED: 'Approved',
  PAID: 'Paid',
  CANCELLED: 'Cancelled',
};

/**
 * Payroll, a month at a time.
 *
 * The tables have been in the schema since Phase 1 with nothing writing to
 * them. This is the screen that makes the payroll line on the Professional
 * plan true.
 */
export default async function PayrollPage() {
  const { session, actor, ctx } = await requireActor('/staff/payroll');
  const runs = await listPayrollRuns(ctx, actor.permissions);
  const canManage = holds(session, 'staff.payroll.manage');

  const unpaid = runs.filter((run) => run.status !== 'PAID' && run.status !== 'CANCELLED');
  const owed = unpaid.reduce((sum, run) => sum + Number(run.netTotal), 0);
  const thisYear = new Date().getUTCFullYear();
  const paidThisYear = runs
    .filter((run) => run.status === 'PAID' && run.periodYear === thisYear)
    .reduce((sum, run) => sum + Number(run.netTotal), 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Payroll"
        subtitle="One run a month. Nothing here moves money — it records what was decided and what was handed over."
      />

      {canManage && <OpenMonthPanel />}

      {runs.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile
            label="Waiting to be paid"
            value={rupees(owed.toFixed(2))}
            tone={owed > 0 ? 'warn' : 'default'}
            hint={unpaid.length === 1 ? '1 run open' : `${unpaid.length} runs open`}
          />
          <StatTile label={`Paid in ${thisYear}`} value={rupees(paidThisYear.toFixed(2))} />
          <StatTile label="Runs on record" value={runs.length} />
        </div>
      )}

      <Card padded={false}>
        <DataTable
          rows={runs}
          rowHref={(run) => `/staff/payroll/${run.id}`}
          columns={[
            {
              key: 'period',
              header: 'Month',
              cell: (run) => payrollLabel(run.periodMonth, run.periodYear),
            },
            {
              key: 'status',
              header: 'Status',
              cell: (run) => (
                <Badge tone={TONES[run.status] ?? 'neutral'}>
                  {SAID[run.status] ?? run.status}
                </Badge>
              ),
            },
            {
              key: 'headcount',
              header: 'People',
              align: 'right',
              cell: (run) => run.headcount,
              hideOnMobile: true,
            },
            {
              key: 'gross',
              header: 'Gross',
              align: 'right',
              cell: (run) => rupees(run.grossTotal),
              hideOnMobile: true,
            },
            {
              key: 'net',
              header: 'Payable',
              align: 'right',
              cell: (run) => <span className="font-medium">{rupees(run.netTotal)}</span>,
            },
            {
              key: 'paid',
              header: 'Paid',
              align: 'right',
              cell: (run) => shortDate(run.paidAt),
              hideOnMobile: true,
            },
          ]}
          empty={
            <EmptyState
              title="No payroll runs yet"
              description={
                canManage
                  ? 'Open a month above. Everybody with a salary on their staff record is added to it, and the figures stay editable until you approve the run.'
                  : 'Nothing has been run yet.'
              }
            />
          }
        />
      </Card>

      <p className="text-sm text-ink-subtle">
        Salaries are only reduced by an absence somebody actually recorded. A month with no
        staff attendance marked pays everybody in full —{' '}
        <Link href="/staff/rota" className="text-accent hover:underline">
          mark the register
        </Link>{' '}
        if you want the pro-rating to mean something.
      </p>
    </div>
  );
}
