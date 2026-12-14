import type { Metadata } from 'next';
import Link from 'next/link';
import { listDietPlans } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { Card, DataTable, EmptyState, PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Diet plans' };
export const dynamic = 'force-dynamic';

/**
 * The diet plans a gym has written.
 *
 * A plan is a template until it is assigned, so this list is the library a
 * trainer picks from rather than a list of what individual members are
 * eating — that lives on the member.
 */
export default async function DietPlansPage() {
  const { session, actor, ctx } = await requireActor('/fitness/diet-plans');
  const plans = await listDietPlans(ctx, actor.permissions);
  const canManage = holds(session, 'fitness.diet.manage');

  return (
    <div className="space-y-4">
      <PageHeader
        title="Diet plans"
        subtitle="Write a plan once, give it to as many members as you like."
        action={
          canManage ? (
            <Link href="/fitness/diet-plans/new" className="btn-primary">
              New plan
            </Link>
          ) : null
        }
      />

      <Card title={`${plans.length} ${plans.length === 1 ? 'plan' : 'plans'}`} padded={false}>
        <DataTable
          rows={plans}
          empty={
            <EmptyState
              title="No diet plans yet"
              description="Write one and it can be assigned to any member, as many times as you need."
            />
          }
          columns={[
            {
              key: 'name',
              header: 'Plan',
              cell: (row) => (
                <Link href={`/fitness/diet-plans/${row.id}`} className="font-medium text-ink hover:text-accent">
                  {row.name}
                </Link>
              ),
            },
            { key: 'goal', header: 'Goal', cell: (row) => row.goal ?? <span className="text-ink-subtle">—</span> },
            {
              key: 'calories',
              header: 'Target',
              cell: (row) =>
                row.dailyCalories === null ? (
                  <span className="text-ink-subtle">—</span>
                ) : (
                  <span className="tabular-nums">{row.dailyCalories.toLocaleString('en-IN')} kcal</span>
                ),
            },
            { key: 'meals', header: 'Meals', cell: (row) => <span className="tabular-nums">{row.mealCount}</span> },
            {
              key: 'assigned',
              header: 'On',
              cell: (row) => (
                <span className="tabular-nums">
                  {row.assignedCount} {row.assignedCount === 1 ? 'member' : 'members'}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
