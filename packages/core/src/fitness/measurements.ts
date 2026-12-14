import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { requirePermission, scopeOf, type ResolvedPermissions } from '../rbac/engine';

/**
 * Body measurements.
 *
 * The table has been in the schema since the first migration and two
 * permission keys were seeded and granted — to trainers at OWN scope and
 * managers at BRANCH — and nothing was ever built on top of them. This is
 * that: record a measurement, read the history, see what changed.
 *
 * Three decisions shape it.
 *
 * BMI is calculated here and never accepted from the caller. It is a
 * function of two numbers that are already being stored, so taking it from
 * a form means storing a figure that can disagree with the weight and
 * height sitting beside it in the same row. A member asking why their BMI
 * says one thing and their weight says another is a question with no good
 * answer.
 *
 * Height carries forward. A gym measures somebody's height once and their
 * weight every month, so a form that demands height every time gets a
 * guess typed into it. If height is left out, the last recorded one is
 * reused, and BMI keeps working on the third visit.
 *
 * Nothing is derived that a person did not measure. Body fat percentage is
 * only stored when it was actually taken with calipers or a machine —
 * there are formulas that estimate it from weight and height, and they are
 * wrong by enough to matter to somebody tracking a change of two percent.
 */

export interface MeasurementContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

/** Circumferences, in centimetres. All optional — gyms measure what they measure. */
export interface Circumferences {
  chest?: number;
  waist?: number;
  hips?: number;
  arms?: number;
  thighs?: number;
  calves?: number;
}

export interface RecordMeasurementInput {
  memberId: string;
  /** Defaults to today. */
  assessedOn?: string;
  weightKg?: number;
  heightCm?: number;
  /** Only when actually measured; never estimated from weight and height. */
  bodyFatPercent?: number;
  muscleMassKg?: number;
  restingHeartRate?: number;
  circumferences?: Circumferences;
  notes?: string;
}

export interface MeasurementRow {
  id: string;
  assessedOn: string;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  bodyFatPercent: number | null;
  muscleMassKg: number | null;
  restingHeartRate: number | null;
  circumferences: Circumferences;
  notes: string | null;
  recordedBy: string | null;
}

const NO_SUCH_ID = '00000000-0000-0000-0000-000000000000';

const CIRCUMFERENCE_KEYS: Array<keyof Circumferences> = [
  'chest',
  'waist',
  'hips',
  'arms',
  'thighs',
  'calves',
];

/**
 * Bounds that catch a typo without arguing with a real body.
 *
 * Deliberately wide. The job here is to stop 700kg from a slipped decimal
 * point and 1.75 from someone typing height in metres, not to tell a gym
 * what a plausible member looks like. Every real person who walks in fits
 * inside these, including the ones at the ends.
 */
const LIMITS = {
  weightKg: { min: 15, max: 400, label: 'Weight' },
  heightCm: { min: 50, max: 260, label: 'Height' },
  bodyFatPercent: { min: 1, max: 75, label: 'Body fat' },
  muscleMassKg: { min: 5, max: 200, label: 'Muscle mass' },
  restingHeartRate: { min: 25, max: 220, label: 'Resting heart rate' },
} as const;

function checkRange(
  value: number | undefined,
  key: keyof typeof LIMITS,
  field: string,
): void {
  if (value === undefined) return;
  const limit = LIMITS[key];
  if (!Number.isFinite(value) || value < limit.min || value > limit.max) {
    throw new AppError('VALIDATION_FAILED', `${limit.label} looks wrong — check the number.`, [
      { field, issue: `Expected between ${limit.min} and ${limit.max}` },
    ]);
  }
}

/**
 * BMI to one decimal place, or null when either input is missing.
 *
 * Null rather than 0: a gym reading a column of BMIs should see a gap where
 * nobody was weighed, not a zero that sorts to the bottom and averages into
 * every summary beneath it.
 */
export function calculateBmi(weightKg: number | null, heightCm: number | null): number | null {
  if (!weightKg || !heightCm) return null;
  const metres = heightCm / 100;
  return Math.round((weightKg / (metres * metres)) * 10) / 10;
}

const num = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

function readCircumferences(value: unknown): Circumferences {
  if (!value || typeof value !== 'object') return {};
  const source = value as Record<string, unknown>;
  const out: Circumferences = {};
  for (const key of CIRCUMFERENCE_KEYS) {
    const raw = source[key];
    if (typeof raw === 'number' && Number.isFinite(raw)) out[key] = raw;
  }
  return out;
}

/** A trainer at OWN scope may only touch members assigned to them. */
async function assertMemberVisible(
  tx: any,
  ctx: MeasurementContext,
  permissions: ResolvedPermissions,
  memberId: string,
  permission: 'fitness.assessment.read' | 'fitness.assessment.create',
): Promise<{ id: string; branchId: string | null }> {
  const member = await tx.member.findFirst({
    where: { id: memberId, deletedAt: null },
    select: { id: true, branchId: true, assignedTrainerOrgUserId: true },
  });
  if (!member) throw new AppError('NOT_FOUND', 'That member was not found.');

  if (scopeOf(permissions, permission) === 'OWN') {
    const orgUser = await tx.orgUser.findFirst({
      where: { userId: ctx.userId },
      select: { id: true },
    });
    if (member.assignedTrainerOrgUserId !== (orgUser?.id ?? NO_SUCH_ID)) {
      // The same answer as a member who does not exist. A trainer who can
      // tell "not yours" from "no such person" can map the whole member
      // list by trying ids.
      throw new AppError('NOT_FOUND', 'That member was not found.');
    }
  }

  return { id: member.id, branchId: member.branchId };
}

export async function recordMeasurement(
  ctx: MeasurementContext,
  permissions: ResolvedPermissions,
  input: RecordMeasurementInput,
  meta: { ipAddress?: string } = {},
): Promise<MeasurementRow> {
  requirePermission(permissions, 'fitness.assessment.create');

  checkRange(input.weightKg, 'weightKg', 'weightKg');
  checkRange(input.heightCm, 'heightCm', 'heightCm');
  checkRange(input.bodyFatPercent, 'bodyFatPercent', 'bodyFatPercent');
  checkRange(input.muscleMassKg, 'muscleMassKg', 'muscleMassKg');
  checkRange(input.restingHeartRate, 'restingHeartRate', 'restingHeartRate');

  const circumferences = input.circumferences ?? {};
  for (const key of CIRCUMFERENCE_KEYS) {
    const value = circumferences[key];
    if (value !== undefined && (!Number.isFinite(value) || value <= 0 || value > 300)) {
      throw new AppError('VALIDATION_FAILED', 'That measurement looks wrong — check the number.', [
        { field: `circumferences.${key}`, issue: 'Expected centimetres, between 1 and 300' },
      ]);
    }
  }

  const assessedOn = input.assessedOn ? new Date(input.assessedOn) : new Date();
  if (Number.isNaN(assessedOn.getTime())) {
    throw new AppError('VALIDATION_FAILED', 'That is not a date.', [
      { field: 'assessedOn', issue: 'Expected YYYY-MM-DD' },
    ]);
  }

  return withTenant(ctx, async (tx) => {
    await assertMemberVisible(tx, ctx, permissions, input.memberId, 'fitness.assessment.create');

    // Height carries forward from the last time it was taken, so BMI keeps
    // working when a gym only puts somebody on the scales.
    let heightCm = input.heightCm ?? null;
    if (heightCm === null) {
      const previous = await tx.fitnessAssessment.findFirst({
        where: { memberId: input.memberId, heightCm: { not: null } },
        orderBy: { assessedOn: 'desc' },
        select: { heightCm: true },
      });
      heightCm = num(previous?.heightCm);
    }

    const weightKg = input.weightKg ?? null;
    const bmi = calculateBmi(weightKg, heightCm);

    const orgUser = await tx.orgUser.findFirst({
      where: { userId: ctx.userId },
      select: { id: true },
    });

    const created = await tx.fitnessAssessment.create({
      data: {
        organizationId: ctx.organizationId,
        memberId: input.memberId,
        assessedByOrgUserId: orgUser?.id ?? null,
        assessedOn,
        weightKg,
        heightCm,
        bmi,
        bodyFatPercent: input.bodyFatPercent ?? null,
        muscleMassKg: input.muscleMassKg ?? null,
        restingHeartRate: input.restingHeartRate ?? null,
        measurements: Object.keys(circumferences).length > 0 ? circumferences : undefined,
        trainerNotes: input.notes || null,
      },
      select: {
        id: true,
        assessedOn: true,
        weightKg: true,
        heightCm: true,
        bmi: true,
        bodyFatPercent: true,
        muscleMassKg: true,
        restingHeartRate: true,
        measurements: true,
        trainerNotes: true,
      },
    });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'fitness.assessment.create',
      entityType: 'FitnessAssessment',
      entityId: created.id,
      summary: `Recorded a measurement`,
      ipAddress: meta.ipAddress,
    });

    return {
      id: created.id,
      assessedOn: created.assessedOn.toISOString().slice(0, 10),
      weightKg: num(created.weightKg),
      heightCm: num(created.heightCm),
      bmi: num(created.bmi),
      bodyFatPercent: num(created.bodyFatPercent),
      muscleMassKg: num(created.muscleMassKg),
      restingHeartRate: created.restingHeartRate,
      circumferences: readCircumferences(created.measurements),
      notes: created.trainerNotes,
      recordedBy: null,
    };
  });
}

export interface MeasurementHistory {
  rows: MeasurementRow[];
  /**
   * What changed between the first and last reading in the list.
   *
   * Signed, and against the oldest reading held rather than the previous
   * one, because the question a member asks is "how far have I come", not
   * "what happened since last Tuesday".
   */
  change: {
    sinceDate: string | null;
    weightKg: number | null;
    bmi: number | null;
    bodyFatPercent: number | null;
    waist: number | null;
  };
}

export async function listMeasurements(
  ctx: MeasurementContext,
  permissions: ResolvedPermissions,
  input: { memberId: string; limit?: number },
): Promise<MeasurementHistory> {
  requirePermission(permissions, 'fitness.assessment.read');

  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);

  return withTenant(ctx, async (tx) => {
    await assertMemberVisible(tx, ctx, permissions, input.memberId, 'fitness.assessment.read');

    const found = await tx.fitnessAssessment.findMany({
      where: { memberId: input.memberId },
      orderBy: { assessedOn: 'desc' },
      take: limit,
      select: {
        id: true,
        assessedOn: true,
        weightKg: true,
        heightCm: true,
        bmi: true,
        bodyFatPercent: true,
        muscleMassKg: true,
        restingHeartRate: true,
        measurements: true,
        trainerNotes: true,
        assessedBy: { select: { user: { select: { fullName: true } } } },
      },
    });

    const rows: MeasurementRow[] = found.map((row: any) => ({
      id: row.id,
      assessedOn: row.assessedOn.toISOString().slice(0, 10),
      weightKg: num(row.weightKg),
      heightCm: num(row.heightCm),
      bmi: num(row.bmi),
      bodyFatPercent: num(row.bodyFatPercent),
      muscleMassKg: num(row.muscleMassKg),
      restingHeartRate: row.restingHeartRate,
      circumferences: readCircumferences(row.measurements),
      notes: row.trainerNotes,
      recordedBy: row.assessedBy?.user?.fullName ?? null,
    }));

    // rows[0] is the newest, because the list reads newest-first on screen.
    const latest = rows[0];
    const oldest = rows[rows.length - 1];

    const delta = (to: number | null, from: number | null): number | null =>
      to === null || from === null ? null : Math.round((to - from) * 10) / 10;

    return {
      rows,
      change:
        rows.length < 2
          ? {
              sinceDate: null,
              weightKg: null,
              bmi: null,
              bodyFatPercent: null,
              waist: null,
            }
          : {
              sinceDate: oldest!.assessedOn,
              weightKg: delta(latest!.weightKg, oldest!.weightKg),
              bmi: delta(latest!.bmi, oldest!.bmi),
              bodyFatPercent: delta(latest!.bodyFatPercent, oldest!.bodyFatPercent),
              waist: delta(
                latest!.circumferences.waist ?? null,
                oldest!.circumferences.waist ?? null,
              ),
            },
    };
  });
}

export async function deleteMeasurement(
  ctx: MeasurementContext,
  permissions: ResolvedPermissions,
  input: { id: string },
  meta: { ipAddress?: string } = {},
): Promise<void> {
  requirePermission(permissions, 'fitness.assessment.create');

  await withTenant(ctx, async (tx) => {
    const row = await tx.fitnessAssessment.findFirst({
      where: { id: input.id },
      select: { id: true, memberId: true },
    });
    if (!row) throw new AppError('NOT_FOUND', 'That measurement was not found.');

    await assertMemberVisible(tx, ctx, permissions, row.memberId, 'fitness.assessment.create');

    await tx.fitnessAssessment.delete({ where: { id: row.id } });

    await writeAudit(tx, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'fitness.assessment.delete',
      entityType: 'FitnessAssessment',
      entityId: row.id,
      summary: 'Deleted a measurement',
      ipAddress: meta.ipAddress,
    });
  });
}
