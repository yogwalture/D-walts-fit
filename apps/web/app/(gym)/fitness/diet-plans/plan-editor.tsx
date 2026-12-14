'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
// Imported, never re-exported. Re-exporting a plain helper from a client
// module is what let a server page call blankPlan() and crash the route.
import { emptyItem, type Meal, type Item, type PlanValues } from './plan-shape';

/**
 * Writing a diet plan.
 *
 * The whole plan is sent on save and the meals are rewritten, so what is on
 * screen is what gets stored — no half-saved state where two of four meals
 * made it.
 *
 * The running total sits beside the trainer's target rather than replacing
 * it. A plan that targets 1,800 and lists 1,400 shows both, because which
 * of the two is wrong is a judgement the person writing it makes, not one
 * the software should make by quietly rewriting the target.
 */

const toNumber = (value: string): number | undefined => {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export function PlanEditor({ initial }: { initial: PlanValues }) {
  const router = useRouter();
  const [plan, setPlan] = useState<PlanValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const editing = Boolean(initial.id);

  const set = <K extends keyof PlanValues>(key: K, value: PlanValues[K]) =>
    setPlan((p) => ({ ...p, [key]: value }));

  const setMeal = (index: number, patch: Partial<Meal>) =>
    setPlan((p) => ({
      ...p,
      meals: p.meals.map((meal, i) => (i === index ? { ...meal, ...patch } : meal)),
    }));

  const setItem = (mealIndex: number, itemIndex: number, patch: Partial<Item>) =>
    setPlan((p) => ({
      ...p,
      meals: p.meals.map((meal, i) =>
        i === mealIndex
          ? {
              ...meal,
              items: meal.items.map((item, j) =>
                j === itemIndex ? { ...item, ...patch } : item,
              ),
            }
          : meal,
      ),
    }));

  // Counted only over the boxes somebody filled in, so a plan written
  // without calorie counts shows nothing rather than a row of noughts.
  let total: number | null = null;
  for (const meal of plan.meals) {
    for (const item of meal.items) {
      const value = toNumber(item.calories);
      if (value !== undefined) total = (total ?? 0) + value;
    }
  }
  const target = toNumber(plan.dailyCalories);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);

    const body = {
      name: plan.name.trim(),
      goal: plan.goal.trim() || undefined,
      description: plan.description.trim() || undefined,
      dailyCalories: plan.dailyCalories || undefined,
      proteinGrams: plan.proteinGrams || undefined,
      carbsGrams: plan.carbsGrams || undefined,
      fatGrams: plan.fatGrams || undefined,
      notes: plan.notes.trim() || undefined,
      isTemplate: plan.isTemplate,
      meals: plan.meals
        .filter((meal) => meal.label.trim())
        .map((meal) => ({
          label: meal.label.trim(),
          timing: meal.timing.trim() || undefined,
          items: meal.items
            .filter((item) => item.foodName.trim())
            .map((item) => ({
              foodName: item.foodName.trim(),
              quantity: item.quantity.trim() || undefined,
              calories: item.calories || undefined,
              proteinGrams: item.proteinGrams || undefined,
              carbsGrams: item.carbsGrams || undefined,
              fatGrams: item.fatGrams || undefined,
            })),
        })),
    };

    const response = await fetch(
      editing ? `/api/v1/fitness/diet-plans/${initial.id}` : '/api/v1/fitness/diet-plans',
      {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
    );

    const payload = await response.json().catch(() => null);
    setSaving(false);

    if (!response.ok) {
      const details: Array<{ field?: string; issue?: string }> = payload?.error?.details ?? [];
      const byField: Record<string, string> = {};
      for (const detail of details) {
        if (detail.field && detail.issue) byField[detail.field] = detail.issue;
      }
      setFieldErrors(byField);
      setError(payload?.error?.message ?? 'The plan was not saved.');
      return;
    }

    router.push(`/fitness/diet-plans/${editing ? initial.id : payload.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <p role="alert" className="card border-rose-200 p-4 text-base text-rose-700">
          {error}
        </p>
      )}

      <div className="card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="text-sm font-medium text-ink-muted">Plan name</span>
            <input
              className="input mt-1"
              value={plan.name}
              required
              maxLength={160}
              aria-invalid={Boolean(fieldErrors.name)}
              onChange={(e) => set('name', e.target.value)}
              placeholder="Fat loss — vegetarian"
            />
            {fieldErrors.name && (
              <span className="mt-1 block text-sm text-rose-700">{fieldErrors.name}</span>
            )}
          </label>

          <label className="block">
            <span className="text-sm font-medium text-ink-muted">Goal</span>
            <input
              className="input mt-1"
              value={plan.goal}
              maxLength={160}
              onChange={(e) => set('goal', e.target.value)}
              placeholder="Lose 4 kg in 12 weeks"
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium text-ink-muted">
              Daily calories <span className="text-ink-subtle">(target)</span>
            </span>
            <input
              type="number"
              inputMode="numeric"
              className="input mt-1"
              value={plan.dailyCalories}
              aria-invalid={Boolean(fieldErrors.dailyCalories)}
              onChange={(e) => set('dailyCalories', e.target.value)}
            />
            {fieldErrors.dailyCalories && (
              <span className="mt-1 block text-sm text-rose-700">
                {fieldErrors.dailyCalories}
              </span>
            )}
          </label>

          {(['proteinGrams', 'carbsGrams', 'fatGrams'] as const).map((key) => (
            <label key={key} className="block">
              <span className="text-sm font-medium text-ink-muted">
                {key === 'proteinGrams' ? 'Protein' : key === 'carbsGrams' ? 'Carbs' : 'Fat'}{' '}
                <span className="text-ink-subtle">(g)</span>
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                className="input mt-1"
                value={plan[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            </label>
          ))}

          <label className="block sm:col-span-2">
            <span className="text-sm font-medium text-ink-muted">
              Notes <span className="text-ink-subtle">— allergies, what they will not eat</span>
            </span>
            <textarea
              className="input mt-1"
              rows={2}
              value={plan.notes}
              maxLength={2000}
              onChange={(e) => set('notes', e.target.value)}
              placeholder="No onion or garlic. Lactose intolerant."
            />
          </label>
        </div>
      </div>

      {plan.meals.map((meal, mealIndex) => (
        <div key={mealIndex} className="card p-5">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block flex-1">
              <span className="text-sm font-medium text-ink-muted">Meal</span>
              <input
                className="input mt-1"
                value={meal.label}
                maxLength={80}
                onChange={(e) => setMeal(mealIndex, { label: e.target.value })}
              />
            </label>
            <label className="block flex-1">
              <span className="text-sm font-medium text-ink-muted">When</span>
              <input
                className="input mt-1"
                value={meal.timing}
                maxLength={80}
                onChange={(e) => setMeal(mealIndex, { timing: e.target.value })}
                placeholder="7:30 am, or after training"
              />
            </label>
            <button
              type="button"
              className="btn-ghost min-h-[2.75rem]"
              onClick={() =>
                setPlan((p) => ({ ...p, meals: p.meals.filter((_, i) => i !== mealIndex) }))
              }
            >
              Remove meal
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {meal.items.map((item, itemIndex) => (
              <div key={itemIndex} className="grid gap-2 sm:grid-cols-12">
                <input
                  className="input sm:col-span-4"
                  value={item.foodName}
                  maxLength={160}
                  placeholder="Food"
                  aria-label={`Food, ${meal.label || 'meal'} item ${itemIndex + 1}`}
                  onChange={(e) => setItem(mealIndex, itemIndex, { foodName: e.target.value })}
                />
                <input
                  className="input sm:col-span-3"
                  value={item.quantity}
                  maxLength={80}
                  placeholder="2 rotis, 1 katori"
                  aria-label="Quantity"
                  onChange={(e) => setItem(mealIndex, itemIndex, { quantity: e.target.value })}
                />
                <input
                  type="number"
                  inputMode="numeric"
                  className="input sm:col-span-2"
                  value={item.calories}
                  placeholder="kcal"
                  aria-label="Calories"
                  onChange={(e) => setItem(mealIndex, itemIndex, { calories: e.target.value })}
                />
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  className="input sm:col-span-2"
                  value={item.proteinGrams}
                  placeholder="protein g"
                  aria-label="Protein in grams"
                  onChange={(e) =>
                    setItem(mealIndex, itemIndex, { proteinGrams: e.target.value })
                  }
                />
                <button
                  type="button"
                  className="btn-ghost sm:col-span-1"
                  aria-label={`Remove item ${itemIndex + 1}`}
                  onClick={() =>
                    setMeal(mealIndex, {
                      items: meal.items.filter((_, j) => j !== itemIndex),
                    })
                  }
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="btn-ghost mt-3"
            onClick={() => setMeal(mealIndex, { items: [...meal.items, emptyItem()] })}
          >
            Add food
          </button>
        </div>
      ))}

      <button
        type="button"
        className="btn-ghost"
        onClick={() =>
          setPlan((p) => ({
            ...p,
            meals: [...p.meals, { label: '', timing: '', items: [emptyItem()] }],
          }))
        }
      >
        Add a meal
      </button>

      <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-base text-ink">
            Listed:{' '}
            <span className="font-semibold tabular-nums">
              {total === null ? '—' : `${total.toLocaleString('en-IN')} kcal`}
            </span>
            {target !== undefined && (
              <>
                {' '}
                against a target of{' '}
                <span className="font-semibold tabular-nums">
                  {target.toLocaleString('en-IN')} kcal
                </span>
              </>
            )}
          </p>
          {total !== null && target !== undefined && Math.abs(total - target) > 100 && (
            <p className="mt-1 text-sm text-ink-muted">
              The meals and the target differ by {Math.abs(total - target).toLocaleString('en-IN')}{' '}
              kcal. Both are kept as written.
            </p>
          )}
        </div>

        <button type="submit" className="btn-primary" disabled={saving || !plan.name.trim()}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Create plan'}
        </button>
      </div>
    </form>
  );
}
