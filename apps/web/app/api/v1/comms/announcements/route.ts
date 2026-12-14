import { NextResponse } from 'next/server';
import { sendAnnouncementInput } from '@gym/contracts';
import { listSentAnnouncements, sendMemberAnnouncement } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route({ permission: 'comms.history.read' }, async ({ actor }) => {
  const rows = await listSentAnnouncements(tenantOf(actor), actor.permissions);
  return NextResponse.json({ data: rows });
});

export const POST = route(
  { permission: 'comms.campaign.create', schema: sendAnnouncementInput },
  async ({ input, actor, ipAddress }) => {
    const result = await sendMemberAnnouncement(
      tenantOf(actor),
      actor.permissions,
      input,
      { ipAddress },
    );
    return NextResponse.json({ data: result }, { status: 201 });
  },
);
