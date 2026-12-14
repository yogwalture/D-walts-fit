import { z } from 'zod';
import { isoDate, uuid } from './common';

/**
 * Diet plans.
 *
 * Numbers arrive from a form as strings, and an empty box means "not
 * counted" rather than zero — a plan written without calorie counts should
 * total nothing, not a column of noughts that then averages into a target.
 */

const optionalNumber = (min: number, max: number, label: string) =>
  z.preprocess(
    // undefined has to be listed explicitly. Without it an omitted field
    // reaches Number(undefined), which is NaN, and the schema rejects it as
    // "must be a number" — so leaving an optional box empty made the whole
    // form unsavable. The unit tests missed it because they called the
    // service directly and never went through this schema.
    (value) =>
      value === '' || value === null || value === undefined ? undefined : Number(value),
    z
      .number({ invalid_type_error: `${label} must be a number` })
      .min(min, `${label} looks too low — check the number`)
      .max(max, `${label} looks too high — check the number`)
      .optional(),
  );

export const dietItemInput = z.object({
  foodName: z.string().trim().min(1, 'Name the food').max(160),
  // Free text, because "2 rotis" and "1 katori dal" are the instruction a
  // member can follow and grams are not.
  quantity: z.string().trim().max(80).optional(),
  calories: optionalNumber(0, 5_000, 'Calories'),
  proteinGrams: optionalNumber(0, 500, 'Protein'),
  carbsGrams: optionalNumber(0, 1_000, 'Carbohydrate'),
  fatGrams: optionalNumber(0, 500, 'Fat'),
  notes: z.string().trim().max(500).optional(),
});

export const dietMealInput = z.object({
  label: z.string().trim().min(1, 'Name the meal').max(80),
  timing: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
  items: z.array(dietItemInput).max(40).optional(),
});

export const createDietPlanInput = z.object({
  name: z.string().trim().min(1, 'Give the plan a name').max(160),
  description: z.string().trim().max(2000).optional(),
  goal: z.string().trim().max(160).optional(),
  dailyCalories: optionalNumber(100, 20_000, 'Daily calories'),
  proteinGrams: optionalNumber(1, 1_000, 'Protein'),
  carbsGrams: optionalNumber(1, 2_000, 'Carbohydrate'),
  fatGrams: optionalNumber(1, 1_000, 'Fat'),
  notes: z.string().trim().max(2000).optional(),
  isTemplate: z.boolean().optional(),
  meals: z.array(dietMealInput).max(12).optional(),
});

export const updateDietPlanInput = createDietPlanInput.partial().extend({
  isActive: z.boolean().optional(),
});

export const assignDietPlanInput = z.object({
  memberId: uuid,
  dietPlanId: uuid,
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  notes: z.string().trim().max(500).optional(),
});

export type CreateDietPlanBody = z.infer<typeof createDietPlanInput>;
