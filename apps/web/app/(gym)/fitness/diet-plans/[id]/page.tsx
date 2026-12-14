import type { Metadata } from 'next';
import { getDietPlan } from '@gym/core';
import { requireActor, holds } from '@/lib/current-session';
import { PageHeader } from '@/components/ui';
import { PlanEditor } from '../plan-editor';
import type { PlanValues } from '../plan-shape';

export const metadata: Metadata = { title: 'Diet plan' };
export const dynamic = 'force-dynamic';

const str = (value: number | null | undefined): string =>
  value === null || value === undefined ? '' : String(value);

export default async function DietPlanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { session, actor, ctx } = await requireActor('/fitness/diet-plans');
  const { id } = await params;

  const plan = await getDietPlan(ctx, actor.permissions, id);
  const canManage = holds(session, 'fitness.diet.manage');

  const values: PlanValues = {
    id: plan.id,
    name: plan.name,
    goal: plan.goal ?? '',
    description: plan.description ?? '',
    dailyCalories: str(plan.dailyCalories),
    proteinGrams: str(plan.proteinGrams),
    carbsGrams: str(plan.carbsGrams),
    fatGrams: str(plan.fatGrams),
    notes: plan.notes ?? '',
    isTemplate: plan.isTemplate,
    meals: plan.meals.map((meal) => ({
      label: meal.label,
      timing: meal.timing ?? '',
      items: meal.items.map((item) => ({
        foodName: item.foodName,
        quantity: item.quantity ?? '',
        calories: str(item.calories),
        proteinGrams: str(item.proteinGrams),
        carbsGrams: str(item.carbsGrams),
        fatGrams: str(item.fatGrams),
      })),
    })),
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={plan.name}
        subtitle={
          plan.totals.calories === null
            ? plan.goal ?? 'No calorie counts on this plan'
            : `${plan.totals.calories.toLocaleString('en-IN')} kcal across ${plan.meals.length} ${
                plan.meals.length === 1 ? 'meal' : 'meals'
              }`
        }
      />

      {canManage ? (
        <PlanEditor initial={values} />
      ) : (
        <div className="card p-5">
          <p className="text-base text-ink-muted">
            Your role allows viewing this plan but not changing it.
          </p>
          <dl className="mt-4 space-y-4">
            {plan.meals.map((meal) => (
              <div key={meal.id}>
                <dt className="text-base font-semibold text-ink">
                  {meal.label}
                  {meal.timing && <span className="ml-2 text-sm text-ink-muted">{meal.timing}</span>}
                </dt>
                <dd className="mt-1">
                  <ul className="space-y-0.5">
                    {meal.items.map((item) => (
                      <li key={item.id} className="text-base text-ink-muted">
                        {item.foodName}
                        {item.quantity && <span className="text-ink-subtle"> — {item.quantity}</span>}
                        {item.calories !== null && (
                          <span className="text-ink-subtle"> · {item.calories} kcal</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
