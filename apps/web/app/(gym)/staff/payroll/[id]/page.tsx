import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPayrollRun, AppError } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { Badge, Card, PageHeader, StatTile, rupees, shortDate } from '@/components/ui';
import { PayrollLines, RunActions } from './controls';

export const metadata: Metadata = { title: 'Payroll run' };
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
 * One month's payroll.
 *
 * Editable while it is a draft and frozen afterwards, because a figure that
 * can change after approval is not a record of a decision.
 */
export default async function PayrollRunPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { session, actor, ctx } = await requireActor(`/staff/payroll/${id}`);

  let data;
  try {
    data = await getPayrollRun(ctx, actor.permissions, id);
  } catch (error) {
    if (error instanceof AppError && error.code === 'NOT_FOUND') notFound();
    throw error;
  }

  const { run, items } = data;
  const canManage = holds(session, 'staff.payroll.manage');
  const editable = canManage && run.status === 'DRAFT';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={run.label}
        subtitle={
          run.status === 'PAID'
            ? `Paid ${shortDate(run.paidAt)} · recorded in expenses`
            : run.status === 'APPROVED'
              ? `Approved ${shortDate(run.approvedAt)} · the figures are frozen`
              : 'Draft · the figures are still editable'
        }
        action={<Badge tone={TONES[run.status] ?? 'neutral'}>{SAID[run.status] ?? run.status}</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <StatTile label="People" value={run.headcount} />
        <StatTile label="Gross" value={rupees(run.grossTotal)} />
        <StatTile label="Deductions" value={rupees(run.deductionTotal)} />
        <StatTile label="Payable" value={rupees(run.netTotal)} tone="good" />
      </div>

      {canManage && <RunActions runId={run.id} status={run.status} netTotal={run.netTotal} />}

      <Card
        title="Who is being paid"
        description={
          editable
            ? 'Change a figure and it saves as you leave the box. The totals above follow.'
            : 'These figures were fixed when the run was approved.'
        }
        padded={false}
      >
        <PayrollLines runId={run.id} items={items} editable={editable} />
      </Card>

      <p className="text-sm text-ink-subtle">
        Days are counted from the{' '}
        <Link href="/staff/rota" className="text-accent hover:underline">
          staff register
        </Link>
        . A month with nothing marked pays everybody in full.
      </p>
    </div>
  );
}
