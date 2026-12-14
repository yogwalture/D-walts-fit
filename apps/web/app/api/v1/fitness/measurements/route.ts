import { NextResponse } from 'next/server';
import { measurementQuery, recordMeasurementInput } from '@gym/contracts';
import { listMeasurements, recordMeasurement } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route(
  { permission: 'fitness.assessment.read', source: 'query', schema: measurementQuery },
  async ({ input, actor }) => {
    const history = await listMeasurements(tenantOf(actor), actor.permissions, {
      memberId: input.memberId,
      limit: input.limit,
    });
    return NextResponse.json({ data: history });
  },
);

export const POST = route(
  { permission: 'fitness.assessment.create', schema: recordMeasurementInput },
  async ({ input, actor, ipAddress }) => {
    const row = await recordMeasurement(
      tenantOf(actor),
      actor.permissions,
      {
        memberId: input.memberId,
        assessedOn: input.assessedOn,
        weightKg: input.weightKg,
        heightCm: input.heightCm,
        bodyFatPercent: input.bodyFatPercent,
        muscleMassKg: input.muscleMassKg,
        restingHeartRate: input.restingHeartRate,
        circumferences: input.circumferences,
        notes: input.notes,
      },
      { ipAddress },
    );
    return NextResponse.json({ data: row }, { status: 201 });
  },
);
