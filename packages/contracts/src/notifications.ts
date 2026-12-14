import { z } from 'zod';
import { uuid } from './common';

/**
 * In-app announcements to members.
 *
 * The audience words match the member list's filters, so "unpaid" means
 * the same set of people on both screens.
 */

export const audience = z.enum([
  'all',
  'active',
  'expiring',
  'expired',
  'unpaid',
  'lapsed',
  'demo',
]);

export const sendAnnouncementInput = z.object({
  title: z.string().trim().min(1, 'Give the announcement a title').max(120),
  body: z.string().trim().max(2000).optional(),
  /**
   * A path inside the app, never an absolute URL. An announcement that
   * could carry an external link is a way to send every member in the gym
   * to an arbitrary site.
   */
  linkUrl: z
    .string()
    .trim()
    .max(300)
    .regex(/^\/[^\s]*$/, 'A link must point inside the app, starting with /')
    .optional(),
  audience,
  branchId: uuid.optional(),
});

export const audienceQuery = z.object({
  audience,
  branchId: uuid.optional(),
});

export const markReadInput = z.object({ id: uuid.optional() });
