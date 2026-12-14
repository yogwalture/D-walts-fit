import { z } from 'zod';
import { isoDate, uuid } from './common';

/**
 * Body measurements.
 *
 * Numbers arrive from a form, so every one of them arrives as a string.
 * `measure` turns an empty field into undefined — meaning "not taken today"
 * — and anything else into a number, so a blank box never becomes a zero.
 * A zero here would be a reading, and a member whose body fat is recorded
 * as 0% once has a chart that is wrong for ever.
 *
 * BMI is deliberately absent. It is calculated from weight and height when
 * the measurement is stored; accepting it here would let a caller write a
 * figure that disagrees with the two numbers it is supposed to come from.
 */

const measure = (min: number, max: number, label: string) =>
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

export const circumferencesInput = z
  .object({
    chest: measure(1, 300, 'Chest'),
    waist: measure(1, 300, 'Waist'),
    hips: measure(1, 300, 'Hips'),
    arms: measure(1, 300, 'Arms'),
    thighs: measure(1, 300, 'Thighs'),
    calves: measure(1, 300, 'Calves'),
  })
  .partial();

export const recordMeasurementInput = z
  .object({
    memberId: uuid,
    assessedOn: isoDate.optional(),
    weightKg: measure(15, 400, 'Weight'),
    heightCm: measure(50, 260, 'Height'),
    bodyFatPercent: measure(1, 75, 'Body fat'),
    muscleMassKg: measure(5, 200, 'Muscle mass'),
    restingHeartRate: measure(25, 220, 'Resting heart rate'),
    circumferences: circumferencesInput.optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine(
    (value) =>
      value.weightKg !== undefined ||
      value.heightCm !== undefined ||
      value.bodyFatPercent !== undefined ||
      value.muscleMassKg !== undefined ||
      value.restingHeartRate !== undefined ||
      Object.values(value.circumferences ?? {}).some((v) => v !== undefined),
    {
      // An empty measurement is a row with a date and nothing in it, which
      // later reads as "we measured them and found nothing".
      message: 'Enter at least one measurement.',
      path: ['weightKg'],
    },
  );

export const measurementQuery = z.object({
  memberId: uuid,
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type RecordMeasurementBody = z.infer<typeof recordMeasurementInput>;
