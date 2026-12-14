import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { requirePermission, scopeOf, type ResolvedPermissions } from '../rbac/engine';
import { today } from '../shared/dates';

/**
 * Diet plans.
 *
 * Shaped like workout plans, because a gym uses them the same way: a
 * trainer writes "Fat loss — vegetarian" once and gives it to forty
 * people, and editing it changes what all forty are eating next week.
 * Somebody who needs something different gets their own plan rather than a
 * silent fork of the shared one.
 *
 * Two things are deliberately not clever.
 *
 * The daily targets on a plan are the trainer's, and are never recalculated
 * from the meals underneath. A trainer sets a target and then builds meals
 * towards it; on a real plan the two do not match to the calorie, and
 * software that quietly rewrote one to equal the other would be arguing
 * with the person who wrote the plan.
 *
 * Quantities are stored as text. A gym in Chhatrapati Sambhajinagar writes
 * "2 rotis", "1 katori dal", "1 bowl curd". Forcing that into grams would
 * lose the instruction the member can actually follow, and inventing the
 * gram weight of a katori is inventing data.
 */

export interface DietContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

export interface DietItemInput {
  foodName: string;
  quantity?: string;
  calories?: number;
  proteinGrams?: number;
  carbsGrams?: number;
  fatGrams?: number;
  notes?: string;
}

export interface DietMealInput {
  label: string;
  timing?: string;
  notes?: string;
  items?: DietItemInput[];
}

export interface CreateDietPlanInput {
  name: string;
  description?: string;
  goal?: string;
  dailyCalories?: number;
  proteinGrams?: number;
  carbsGrams?: number;
  fatGrams?: number;
  notes?: string;
  isTemplate?: boolean;
  meals?: DietMealInput[];
}

const NO_SUCH_ID = '00000000-0000-0000-0000-000000000000';

const num = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/**
 * Bounds that catch a typo without telling a trainer their plan is wrong.
 *
 * Wide on purpose. A 900 kcal plan is aggressive and a 5,000 kcal plan is a
 * bulking athlete, and both are somebody's professional judgement about a
 * person this software has never met. What these reject is a slipped
 * decimal point and a number typed into the wrong box.
 */
function checkPlanNumbers(input: {
  dailyCalories?: number;
  proteinGrams?: number;
  carbsGrams?: number;
  fatGrams?: number;
}): void {
  const checks: Array<[number | undefined, string, number, number, string]> = [
    [input.dailyCalories, 'dailyCalories', 100, 20_000, 'Daily calories'],
    [input.proteinGrams, 'proteinGrams', 1, 1_000, 'Protein'],
    [input.carbsGrams, 'carbsGrams', 1, 2_000, 'Carbohydrate'],
    [input.fatGrams, 'fatGrams', 1, 1_000, 'Fat'],
  ];

  for (const [value, field, min, max, label] of checks) {
    if (value === undefined) continue;
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new AppError('VALIDATION_FAILED', `${label} looks wrong — check the number.`, [
        { field, issue: `Expected between ${min} and ${max}` },
      ]);
    }
  }
}

function buildMeals(organizationId: string, meals: DietMealInput[] | undefined) {
  if (!meals || meals.length === 0) return undefined;

  if (meals.length > 12) {
    throw new AppError('VALIDATION_FAILED', 'A plan can have at most 12 meals.', [
      { field: 'meals', issue: 'Too many' },
    ]);
  }

  return {
    create: meals.map((meal, mealIndex) => {
      const label = meal.label?.trim();
      if (!label) {
        throw new AppError('VALIDATION_FAILED', 'Every meal needs a name.', [
          { field: `meals.${mealIndex}.label`, issue: 'Required' },
        ]);
      }

      const items = (meal.items ?? []).filter((item) => item.foodName?.trim());
      if (items.length > 40) {
        throw new AppError('VALIDATION_FAILED', 'A meal can have at most 40 items.', [
          { field: `meals.${mealIndex}.items`, issue: 'Too many' },
        ]);
      }

      return {
        organizationId,
        mealIndex,
        label,
        timing: meal.timing?.trim() || null,
        notes: meal.notes?.trim() || null,
        items: {
          create: items.map((item, position) => ({
            organizationId,
            position,
            foodName: item.foodName.trim(),
            quantity: item.quantity?.trim() || null,
            calories: item.calories ?? null,
            proteinGrams: item.proteinGrams ?? null,
            carbsGrams: item.carbsGrams ?? null,
            fatGrams: item.fatGrams ?? null,
            notes: item.notes?.trim() || null,
          })),
        },
      };
    }),
  };
}

export async function createDietPlan(
  ctx: DietContext,
  permissions: ResolvedPermissions,
  input: CreateDietPlanInput,
  meta: { ipAddress?: string } = {},
): Promise<{ id: string; name: string }> {
  requirePermission(permissions, 'fitness.diet.manage');

  const name = input.name?.trim();
  if (!name) {
    throw new AppError('VALIDATION_FAILED', 'Give the plan a name.', [
      { field: 'name', issue: 'Required' },
    ]);
  }
  checkPlanNumbers(input);

  return withTenant(ctx, async (tx) => {
    const orgUser = await tx.orgUser.findFirst({
      where: { userId: ctx.userId },
      select: { id: true },
    });

    const plan = await tx.dietPlan.create({
      data: {
        organizationId: ctx.organizationId,
        name,
        description: input.description?.trim() || null,
        goal: input.goal?.trim() || null,
        dailyCalories: input.dailyCalories ?? null,
        proteinGrams: input.proteinGrams ?? null,
        carbsGrams: input.carbsGrams ?? null,
        fatGrams: input.fatGrams ?? null,
        notes: input.notes?.trim() || null,
        isTemplate: input.isTemplate ?? false,
        createdByOrgUserId: orgUser?.id ?? null,
        meals: buildMeals(ctx.organizationId, input.meals),
      },
      select: { id: true, name: true },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'fitness.diet.created',
      entityType: 'DietPlan',
      entityId: plan.id,
      summary: `Diet plan ${plan.name}`,
      ipAddress: meta.ipAddress,
    });

    return plan;
  });
}

export interface DietPlanRow {
  id: string;
  name: string;
  goal: string | null;
  dailyCalories: number | null;
  mealCount: number;
  assignedCount: number;
  isTemplate: boolean;
  isActive: boolean;
}

export async function listDietPlans(
  ctx: DietContext,
  permissions: ResolvedPermissions,
  options: { includeInactive?: boolean } = {},
): Promise<DietPlanRow[]> {
  requirePermission(permissions, 'fitness.diet.read');

  return withTenant(ctx, async (tx) => {
    const rows = await tx.dietPlan.findMany({
      where: {
        deletedAt: null,
        ...(options.includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ isTemplate: 'desc' }, { name: 'asc' }],
      take: 200,
      select: {
        id: true,
        name: true,
        goal: true,
        dailyCalories: true,
        isTemplate: true,
        isActive: true,
        _count: { select: { meals: true, assignments: true } },
      },
    });

    return rows.map((row: any) => ({
      id: row.id,
      name: row.name,
      goal: row.goal,
      dailyCalories: row.dailyCalories,
      mealCount: row._count.meals,
      assignedCount: row._count.assignments,
      isTemplate: row.isTemplate,
      isActive: row.isActive,
    }));
  });
}

export interface DietPlanDetail {
  id: string;
  name: string;
  description: string | null;
  goal: string | null;
  dailyCalories: number | null;
  proteinGrams: number | null;
  carbsGrams: number | null;
  fatGrams: number | null;
  notes: string | null;
  isTemplate: boolean;
  isActive: boolean;
  meals: Array<{
    id: string;
    label: string;
    timing: string | null;
    notes: string | null;
    items: Array<{
      id: string;
      foodName: string;
      quantity: string | null;
      calories: number | null;
      proteinGrams: number | null;
      carbsGrams: number | null;
      fatGrams: number | null;
      notes: string | null;
    }>;
  }>;
  /**
   * What the meals actually add up to.
   *
   * Reported beside the trainer's target rather than instead of it, so a
   * plan that targets 1,800 and lists 1,400 shows both and the trainer can
   * decide which is wrong. Null where no item carried a figure, because a
   * plan written without calorie counts should total nothing rather than
   * zero.
   */
  totals: {
    calories: number | null;
    proteinGrams: number | null;
    carbsGrams: number | null;
    fatGrams: number | null;
  };
}

export async function getDietPlan(
  ctx: DietContext,
  permissions: ResolvedPermissions,
  id: string,
): Promise<DietPlanDetail> {
  requirePermission(permissions, 'fitness.diet.read');

  return withTenant(ctx, async (tx) => {
    const plan = await tx.dietPlan.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        goal: true,
        dailyCalories: true,
        proteinGrams: true,
        carbsGrams: true,
        fatGrams: true,
        notes: true,
        isTemplate: true,
        isActive: true,
        meals: {
          orderBy: { mealIndex: 'asc' },
          select: {
            id: true,
            label: true,
            timing: true,
            notes: true,
            items: {
              orderBy: { position: 'asc' },
              select: {
                id: true,
                foodName: true,
                quantity: true,
                calories: true,
                proteinGrams: true,
                carbsGrams: true,
                fatGrams: true,
                notes: true,
              },
            },
          },
        },
      },
    });

    if (!plan) throw new AppError('NOT_FOUND', 'That diet plan was not found.');

    // Summed only over the items that carry a figure, and left null when
    // none of them do.
    let calories: number | null = null;
    let protein: number | null = null;
    let carbs: number | null = null;
    let fat: number | null = null;

    for (const meal of plan.meals as any[]) {
      for (const item of meal.items) {
        if (item.calories !== null) calories = (calories ?? 0) + item.calories;
        const p = num(item.proteinGrams);
        const c = num(item.carbsGrams);
        const f = num(item.fatGrams);
        if (p !== null) protein = (protein ?? 0) + p;
        if (c !== null) carbs = (carbs ?? 0) + c;
        if (f !== null) fat = (fat ?? 0) + f;
      }
    }

    const round = (value: number | null) =>
      value === null ? null : Math.round(value * 10) / 10;

    return {
      id: plan.id,
      name: plan.name,
      description: plan.description,
      goal: plan.goal,
      dailyCalories: plan.dailyCalories,
      proteinGrams: num(plan.proteinGrams),
      carbsGrams: num(plan.carbsGrams),
      fatGrams: num(plan.fatGrams),
      notes: plan.notes,
      isTemplate: plan.isTemplate,
      isActive: plan.isActive,
      meals: (plan.meals as any[]).map((meal) => ({
        id: meal.id,
        label: meal.label,
        timing: meal.timing,
        notes: meal.notes,
        items: meal.items.map((item: any) => ({
          id: item.id,
          foodName: item.foodName,
          quantity: item.quantity,
          calories: item.calories,
          proteinGrams: num(item.proteinGrams),
          carbsGrams: num(item.carbsGrams),
          fatGrams: num(item.fatGrams),
          notes: item.notes,
        })),
      })),
      totals: {
        calories,
        proteinGrams: round(protein),
        carbsGrams: round(carbs),
        fatGrams: round(fat),
      },
    };
  });
}

/**
 * Replaces a plan's meals wholesale.
 *
 * The editor sends the whole plan back, so the meals are deleted and
 * rewritten rather than diffed. Assignments survive, because they point at
 * the plan and not at its meals — which is what makes editing a shared
 * plan change what everybody on it is eating, as intended.
 */
export async function updateDietPlan(
  ctx: DietContext,
  permissions: ResolvedPermissions,
  id: string,
  input: Partial<CreateDietPlanInput> & { isActive?: boolean },
  meta: { ipAddress?: string } = {},
): Promise<{ id: string }> {
  requirePermission(permissions, 'fitness.diet.manage');
  checkPlanNumbers(input);

  return withTenant(ctx, async (tx) => {
    const existing = await tx.dietPlan.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!existing) throw new AppError('NOT_FOUND', 'That diet plan was not found.');

    const given = <T>(value: T | undefined, fallback: T): T =>
      value === undefined ? fallback : value;

    if (input.meals) {
      await tx.dietPlanMeal.deleteMany({ where: { dietPlanId: id } });
    }

    await tx.dietPlan.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.goal !== undefined ? { goal: input.goal.trim() || null } : {}),
        ...(input.dailyCalories !== undefined ? { dailyCalories: input.dailyCalories } : {}),
        ...(input.proteinGrams !== undefined ? { proteinGrams: input.proteinGrams } : {}),
        ...(input.carbsGrams !== undefined ? { carbsGrams: input.carbsGrams } : {}),
        ...(input.fatGrams !== undefined ? { fatGrams: input.fatGrams } : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
        ...(input.isTemplate !== undefined ? { isTemplate: input.isTemplate } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.meals ? { meals: buildMeals(ctx.organizationId, input.meals) } : {}),
      },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'fitness.diet.updated',
      entityType: 'DietPlan',
      entityId: id,
      summary: `Diet plan ${given(input.name?.trim(), existing.name)}`,
      ipAddress: meta.ipAddress,
    });

    return { id };
  });
}

export async function assignDietPlan(
  ctx: DietContext,
  permissions: ResolvedPermissions,
  input: { memberId: string; dietPlanId: string; startDate?: string; endDate?: string; notes?: string },
  meta: { ipAddress?: string } = {},
): Promise<{ id: string }> {
  requirePermission(permissions, 'fitness.diet.assign');

  return withTenant(ctx, async (tx) => {
    const member = await tx.member.findFirst({
      where: { id: input.memberId, deletedAt: null },
      select: { id: true, firstName: true, assignedTrainerOrgUserId: true },
    });
    if (!member) throw new AppError('NOT_FOUND', 'That member was not found.');

    const orgUser = await tx.orgUser.findFirst({
      where: { userId: ctx.userId },
      select: { id: true },
    });

    if (scopeOf(permissions, 'fitness.diet.assign') === 'OWN') {
      if (member.assignedTrainerOrgUserId !== (orgUser?.id ?? NO_SUCH_ID)) {
        // Same answer as a member who does not exist, so a trainer cannot
        // map the member list by trying ids.
        throw new AppError('NOT_FOUND', 'That member was not found.');
      }
    }

    const plan = await tx.dietPlan.findFirst({
      where: { id: input.dietPlanId, deletedAt: null, isActive: true },
      select: { id: true, name: true },
    });
    if (!plan) throw new AppError('NOT_FOUND', 'That diet plan was not found.');

    // One live plan at a time. Two active diets for one person is not a
    // state anybody can follow, and it is almost always a replacement.
    await tx.memberDietAssignment.updateMany({
      where: { memberId: member.id, status: 'ACTIVE' },
      data: { status: 'COMPLETED', endDate: today() },
    });

    const assignment = await tx.memberDietAssignment.create({
      data: {
        organizationId: ctx.organizationId,
        memberId: member.id,
        dietPlanId: plan.id,
        assignedByOrgUserId: orgUser?.id ?? null,
        startDate: input.startDate ? new Date(input.startDate) : today(),
        endDate: input.endDate ? new Date(input.endDate) : null,
        notes: input.notes?.trim() || null,
      },
      select: { id: true },
    });

    await tx.memberTimelineEntry.create({
      data: {
        organizationId: ctx.organizationId,
        memberId: member.id,
        entryType: 'DIET_ASSIGNED',
        title: `Diet plan — ${plan.name}`,
        sourceType: 'MemberDietAssignment',
        sourceId: assignment.id,
        actorUserId: ctx.userId,
      },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'fitness.diet.assigned',
      entityType: 'MemberDietAssignment',
      entityId: assignment.id,
      summary: `${plan.name} to ${member.firstName}`,
      ipAddress: meta.ipAddress,
    });

    return assignment;
  });
}

export async function listMemberDietAssignments(
  ctx: DietContext,
  permissions: ResolvedPermissions,
  input: { memberId: string },
): Promise<
  Array<{
    id: string;
    planId: string;
    planName: string;
    status: string;
    startDate: string;
    endDate: string | null;
    dailyCalories: number | null;
  }>
> {
  requirePermission(permissions, 'fitness.diet.read');

  return withTenant(ctx, async (tx) => {
    const rows = await tx.memberDietAssignment.findMany({
      where: { memberId: input.memberId },
      orderBy: { startDate: 'desc' },
      take: 50,
      select: {
        id: true,
        status: true,
        startDate: true,
        endDate: true,
        dietPlan: { select: { id: true, name: true, dailyCalories: true } },
      },
    });

    return rows.map((row: any) => ({
      id: row.id,
      planId: row.dietPlan.id,
      planName: row.dietPlan.name,
      status: row.status,
      startDate: row.startDate.toISOString().slice(0, 10),
      endDate: row.endDate ? row.endDate.toISOString().slice(0, 10) : null,
      dailyCalories: row.dietPlan.dailyCalories,
    }));
  });
}
