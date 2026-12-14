/**
 * Diet plans.
 *
 * The behaviours worth pinning down are the ones where it would be easy to
 * be clever and wrong: the trainer's target must survive contact with the
 * meals underneath it, a plan written without calorie counts must total
 * nothing rather than nought, and assigning a second plan must close the
 * first rather than leave a member on two diets at once.
 */

import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { authPrisma } from '@gym/db';
import {
  registerGym,
  createSession,
  resolveSession,
  createMember,
  createDietPlan,
  getDietPlan,
  listDietPlans,
  updateDietPlan,
  assignDietPlan,
  listMemberDietAssignments,
  AppError,
} from '@gym/core';
import { createDietPlanInput, recordMeasurementInput } from '@gym/contracts';
import { nextTestAddress } from '../support/addresses';

const db = new PrismaClient({ datasources: { db: { url: process.env.JOBS_DATABASE_URL } } });
const unique = () => Math.random().toString(36).slice(2, 8);
const PASSWORD = 'correct horse battery staple 47';

let ctx: { organizationId: string; userId: string };
let owner: Awaited<ReturnType<typeof resolveSession>>['actor']['permissions'];
const createdOrgIds: string[] = [];

async function newGym(prefix: string) {
  const gym = await registerGym({
    gymName: `${prefix} ${unique()}`,
    ownerName: 'Diet Owner',
    email: `${prefix}.${unique()}@example.com`,
    phone: '9876532222',
    password: PASSWORD,
    planKey: 'PROFESSIONAL',
    acceptedTerms: true,
    ipAddress: nextTestAddress(),
  });
  createdOrgIds.push(gym.organizationId);
  const session = await createSession(authPrisma, {
    userId: gym.userId,
    organizationId: gym.organizationId,
    type: 'WEB',
  });
  return {
    ctx: { organizationId: gym.organizationId, userId: gym.userId },
    perms: (await resolveSession(authPrisma, session.token)).actor.permissions,
  };
}

const member = async (c = ctx, p = owner) =>
  createMember(c, p, {
    firstName: `M${unique()}`,
    phone: `98${String(Math.floor(10_000_000 + Math.random() * 89_999_999))}`,
    allowDuplicate: true,
  } as any);

beforeAll(async () => {
  const gym = await newGym('Diet Gym');
  ctx = gym.ctx;
  owner = gym.perms;
});

afterAll(async () => {
  for (const id of createdOrgIds) {
    await db.organization.delete({ where: { id } }).catch(() => undefined);
  }
  await db.$disconnect();
});

describe('writing a plan', () => {
  it('stores meals and their items in the order they were written', async () => {
    const created = await createDietPlan(ctx, owner, {
      name: 'Fat loss — vegetarian',
      goal: 'Lose 4 kg',
      dailyCalories: 1800,
      meals: [
        {
          label: 'Breakfast',
          timing: '7:30 am',
          items: [
            { foodName: 'Poha', quantity: '1 bowl', calories: 250 },
            { foodName: 'Sprouts', quantity: '1 katori', calories: 100 },
          ],
        },
        { label: 'Lunch', items: [{ foodName: 'Roti', quantity: '2', calories: 200 }] },
      ],
    });

    const plan = await getDietPlan(ctx, owner, created.id);

    expect(plan.meals.map((m) => m.label)).toEqual(['Breakfast', 'Lunch']);
    expect(plan.meals[0]!.items.map((i) => i.foodName)).toEqual(['Poha', 'Sprouts']);
    // Kept as written, not converted into grams.
    expect(plan.meals[0]!.items[0]!.quantity).toBe('1 bowl');
  });

  it('never recalculates the target from the meals', async () => {
    const created = await createDietPlan(ctx, owner, {
      name: 'Target survives',
      dailyCalories: 1800,
      meals: [{ label: 'Breakfast', items: [{ foodName: 'Poha', calories: 250 }] }],
    });

    const plan = await getDietPlan(ctx, owner, created.id);

    // The trainer said 1,800. The meals list 250. Both are reported, and
    // the target is the one the trainer typed.
    expect(plan.dailyCalories).toBe(1800);
    expect(plan.totals.calories).toBe(250);
  });

  it('totals nothing, rather than nought, when no item carries a count', async () => {
    const created = await createDietPlan(ctx, owner, {
      name: 'No counts',
      meals: [{ label: 'Breakfast', items: [{ foodName: 'Whatever is at home' }] }],
    });

    const plan = await getDietPlan(ctx, owner, created.id);

    // Zero would read as "we counted and it came to nothing".
    expect(plan.totals.calories).toBeNull();
    expect(plan.totals.proteinGrams).toBeNull();
  });

  it('refuses a calorie target that is a slipped decimal point', async () => {
    await expect(
      createDietPlan(ctx, owner, { name: 'Typo', dailyCalories: 180_000 }),
    ).rejects.toThrow(AppError);
  });

  it('refuses a plan with no name', async () => {
    await expect(createDietPlan(ctx, owner, { name: '   ' })).rejects.toThrow(AppError);
  });

  it('replaces the meals on edit, and keeps the plan', async () => {
    const created = await createDietPlan(ctx, owner, {
      name: 'Will change',
      meals: [{ label: 'Breakfast', items: [{ foodName: 'Poha' }] }],
    });

    await updateDietPlan(ctx, owner, created.id, {
      meals: [{ label: 'Dinner', items: [{ foodName: 'Khichdi' }] }],
    });

    const plan = await getDietPlan(ctx, owner, created.id);
    expect(plan.meals).toHaveLength(1);
    expect(plan.meals[0]!.label).toBe('Dinner');
    expect(plan.id).toBe(created.id);
  });
});

describe('assigning a plan', () => {
  it('closes the previous plan rather than running two at once', async () => {
    const who = await member();
    const first = await createDietPlan(ctx, owner, { name: `First ${unique()}` });
    const second = await createDietPlan(ctx, owner, { name: `Second ${unique()}` });

    await assignDietPlan(ctx, owner, { memberId: who.id, dietPlanId: first.id });
    await assignDietPlan(ctx, owner, { memberId: who.id, dietPlanId: second.id });

    const rows = await listMemberDietAssignments(ctx, owner, { memberId: who.id });
    const active = rows.filter((r) => r.status === 'ACTIVE');

    expect(active).toHaveLength(1);
    expect(active[0]!.planName).toBe(second.name);
    // The old one is kept, so "what were they on in March" still answers.
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.planName === first.name)!.endDate).not.toBeNull();
  });

  it('counts how many members a plan is on', async () => {
    const plan = await createDietPlan(ctx, owner, { name: `Counted ${unique()}` });
    const a = await member();
    const b = await member();

    await assignDietPlan(ctx, owner, { memberId: a.id, dietPlanId: plan.id });
    await assignDietPlan(ctx, owner, { memberId: b.id, dietPlanId: plan.id });

    const listed = await listDietPlans(ctx, owner);
    expect(listed.find((p) => p.id === plan.id)!.assignedCount).toBe(2);
  });

  it('refuses a member who does not exist', async () => {
    const plan = await createDietPlan(ctx, owner, { name: `Nobody ${unique()}` });
    await expect(
      assignDietPlan(ctx, owner, {
        memberId: '00000000-0000-0000-0000-000000000000',
        dietPlanId: plan.id,
      }),
    ).rejects.toThrow(AppError);
  });
});

describe('tenant isolation', () => {
  it('does not show one gym another gym’s plans', async () => {
    const mine = await createDietPlan(ctx, owner, { name: `Mine ${unique()}` });
    const other = await newGym('Other Diet Gym');

    const theirs = await listDietPlans(other.ctx, other.perms);
    expect(theirs.find((p) => p.id === mine.id)).toBeUndefined();

    // And it is not reachable by id either, which is the part that matters.
    await expect(getDietPlan(other.ctx, other.perms, mine.id)).rejects.toThrow(AppError);
  });
});

/**
 * The schemas, exercised directly.
 *
 * Everything above calls the service, which is the layer below validation —
 * so a schema that rejects perfectly good input passes every one of those
 * tests and still breaks the form. It did: leaving an optional number box
 * empty sent undefined, the preprocess handed undefined to Number(), and
 * the resulting NaN came back as "Protein must be a number" on a field the
 * trainer had deliberately left blank.
 */
describe('the input schemas', () => {
  it('accepts a diet plan with every optional number left out', () => {
    const parsed = createDietPlanInput.safeParse({
      name: 'Fat loss — vegetarian',
      meals: [{ label: 'Breakfast', items: [{ foodName: 'Poha' }] }],
    });

    expect(parsed.success).toBe(true);
  });

  it('accepts empty strings from a form as "not counted"', () => {
    const parsed = createDietPlanInput.safeParse({
      name: 'From a form',
      dailyCalories: '1800',
      proteinGrams: '',
      meals: [{ label: 'Breakfast', items: [{ foodName: 'Poha', calories: '', quantity: '' }] }],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.dailyCalories).toBe(1800);
      expect(parsed.data.proteinGrams).toBeUndefined();
    }
  });

  it('still rejects a number that is actually words', () => {
    const parsed = createDietPlanInput.safeParse({ name: 'Nonsense', dailyCalories: 'loads' });
    expect(parsed.success).toBe(false);
  });

  it('accepts a measurement with only a weight', () => {
    const parsed = recordMeasurementInput.safeParse({
      memberId: '00000000-0000-0000-0000-000000000001',
      weightKg: '80',
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects a measurement with nothing in it', () => {
    // A row with a date and no readings later reads as "we measured them
    // and found nothing".
    const parsed = recordMeasurementInput.safeParse({
      memberId: '00000000-0000-0000-0000-000000000001',
    });

    expect(parsed.success).toBe(false);
  });
});
