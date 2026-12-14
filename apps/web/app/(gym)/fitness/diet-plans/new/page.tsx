import type { Metadata } from 'next';
import { requireActor, holds } from '@/lib/current-session';
import { PageHeader } from '@/components/ui';
import { PlanEditor } from '../plan-editor';
import { blankPlan } from '../plan-shape';

export const metadata: Metadata = { title: 'New diet plan' };
export const dynamic = 'force-dynamic';

export default async function NewDietPlanPage() {
  const { session } = await requireActor('/fitness/diet-plans/new');

  if (!holds(session, 'fitness.diet.manage')) {
    return <p className="card p-5 text-base text-ink-muted">Your role does not allow writing diet plans.</p>;
  }

  return (
    <div className="space-y-4">
      <PageHeader title="New diet plan" subtitle="Meals and foods, with whatever counts you keep." />
      <PlanEditor initial={blankPlan()} />
    </div>
  );
}
