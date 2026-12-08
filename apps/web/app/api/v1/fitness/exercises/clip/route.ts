import { NextResponse } from 'next/server';
import { z } from 'zod';
import { setExerciseClip, removeExerciseClip } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

/**
 * A gym's own video for one exercise.
 *
 * POST sets or replaces it, DELETE takes it away. There is deliberately no
 * list endpoint: clips are read as part of the exercise library, because a
 * clip with no exercise beside it is not useful to anybody.
 */
export const POST = route(
  {
    permission: 'fitness.exercise.manage',
    schema: z.object({
      exerciseId: z.string().uuid(),
      url: z.string().trim().url().max(500),
      title: z.string().trim().max(120).optional(),
    }),
  },
  async ({ input, actor, ipAddress }) => {
    const clip = await setExerciseClip(tenantOf(actor), actor.permissions, input, { ipAddress });
    return NextResponse.json({ data: clip });
  },
);

export const DELETE = route(
  {
    permission: 'fitness.exercise.manage',
    // Query rather than a body: a DELETE carrying JSON works but is awkward
    // for every caller, and there is exactly one parameter.
    source: 'query',
    schema: z.object({ exerciseId: z.string().uuid() }),
  },
  async ({ input, actor, ipAddress }) => {
    const result = await removeExerciseClip(tenantOf(actor), actor.permissions, input, {
      ipAddress,
    });
    return NextResponse.json({ data: result });
  },
);
