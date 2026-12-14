import { NextResponse } from 'next/server';
import { gymLogoInput } from '@gym/contracts';
import { setGymLogo, clearGymLogo, getGymLogo } from '@gym/core';
import { route } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

/**
 * Serves the gym's own logo.
 *
 * Behind the session and tenant-scoped, so one gym cannot fetch another's.
 * Cached privately against the upload time: the sidebar asks for this on
 * every page, and the bytes change about once a year.
 *
 * nosniff matters more than it looks. The content type is whitelisted to
 * the three the service accepts, and nosniff stops a browser deciding for
 * itself that something is HTML after all -- which is the whole reason SVG
 * is refused upstream.
 */
export const GET = route({ permission: 'org.profile.read' }, async ({ actor, request }) => {
  const logo = await getGymLogo(tenantOf(actor));
  if (!logo) return new NextResponse(null, { status: 404 });

  const etag = `"${logo.updatedAt.getTime()}"`;
  if (request.headers.get('if-none-match') === etag) {
    return new NextResponse(null, { status: 304, headers: { etag } });
  }

  const allowed = new Set(['image/png', 'image/jpeg', 'image/webp']);
  const type = allowed.has(logo.mimeType) ? logo.mimeType : 'application/octet-stream';

  return new NextResponse(new Uint8Array(logo.bytes), {
    status: 200,
    headers: {
      'content-type': type,
      'content-length': String(logo.bytes.length),
      'cache-control': 'private, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
      etag,
    },
  });
});

export const POST = route(
  {
    permission: 'org.profile.update',
    schema: gymLogoInput,
    // Base64 is a third larger than the bytes it carries, and the service
    // caps those at 512 KB.
    maxBodyBytes: 800 * 1024,
  },
  async ({ input, actor, ipAddress }) => {
    const bytes = Buffer.from(input.data, 'base64');
    const result = await setGymLogo(tenantOf(actor), actor.permissions, { bytes }, { ipAddress });
    return NextResponse.json({ data: result });
  },
);

export const DELETE = route(
  { permission: 'org.profile.update' },
  async ({ actor, ipAddress }) => {
    await clearGymLogo(tenantOf(actor), actor.permissions, { ipAddress });
    return NextResponse.json({ data: { removed: true } });
  },
);
