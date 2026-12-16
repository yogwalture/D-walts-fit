import { z } from 'zod';
import { uuid } from './common';
import { audience } from './notifications';

/**
 * Promotional banners.
 *
 * The audience words are imported rather than retyped, so a banner aimed at
 * "expiring" members reaches exactly the set an announcement to "expiring"
 * would.
 */

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-31');

export const createBannerInput = z
  .object({
    title: z.string().trim().min(1, 'Give the banner a headline').max(80),
    body: z.string().trim().max(240).optional(),
    ctaLabel: z.string().trim().max(32).optional(),
    /**
     * A path inside the app, never an absolute URL. A banner shows on every
     * targeted member's home screen, so a link anybody with the manage
     * permission could point anywhere is a way to send a gym's whole
     * membership to a site somebody else chose.
     */
    ctaUrl: z
      .string()
      .trim()
      .max(300)
      .regex(/^\/[^\s]*$/, 'A link must point inside the app, starting with /')
      .optional(),
    audience,
    branchId: uuid.optional(),
    startsOn: isoDate,
    endsOn: isoDate,
    displayOrder: z.coerce.number().int().min(0).max(99).optional(),
  })
  .refine((value) => value.endsOn >= value.startsOn, {
    message: 'The banner cannot end before it starts',
    path: ['endsOn'],
  })
  .refine((value) => !value.ctaLabel || Boolean(value.ctaUrl), {
    message: 'A button needs somewhere to go',
    path: ['ctaUrl'],
  })
  .refine((value) => !value.ctaUrl || Boolean(value.ctaLabel), {
    message: 'A button needs something written on it',
    path: ['ctaLabel'],
  });

export const retireBannerInput = z.object({ id: uuid });
