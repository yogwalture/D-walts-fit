/**
 * The shape a diet plan takes in the editor, and an empty one to start from.
 *
 * Deliberately NOT inside plan-editor.tsx. That file is a client component,
 * and Next.js will not let a server component call a function exported from
 * one — the new-plan page did exactly that and died with "Attempted to call
 * blankPlan() from the server". Types and plain helpers live here, where
 * both sides can import them.
 *
 * Every field is a string because every one of them comes out of a form
 * input. An empty string means "not counted", and is dropped before the
 * request rather than sent as a zero.
 */

export interface Item {
  foodName: string;
  quantity: string;
  calories: string;
  proteinGrams: string;
  carbsGrams: string;
  fatGrams: string;
}

export interface Meal {
  label: string;
  timing: string;
  items: Item[];
}

export interface PlanValues {
  id?: string;
  name: string;
  goal: string;
  description: string;
  dailyCalories: string;
  proteinGrams: string;
  carbsGrams: string;
  fatGrams: string;
  notes: string;
  isTemplate: boolean;
  meals: Meal[];
}

export const emptyItem = (): Item => ({
  foodName: '',
  quantity: '',
  calories: '',
  proteinGrams: '',
  carbsGrams: '',
  fatGrams: '',
});

/** The sittings an Indian gym writes a plan around, as a starting point. */
const DEFAULT_MEALS = ['Breakfast', 'Mid-morning', 'Lunch', 'Evening', 'Dinner'];

export const blankPlan = (): PlanValues => ({
  name: '',
  goal: '',
  description: '',
  dailyCalories: '',
  proteinGrams: '',
  carbsGrams: '',
  fatGrams: '',
  notes: '',
  isTemplate: true,
  meals: DEFAULT_MEALS.map((label) => ({ label, timing: '', items: [emptyItem()] })),
});
