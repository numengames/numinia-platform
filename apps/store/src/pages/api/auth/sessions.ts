import type { APIRoute } from 'astro';
import { z } from 'zod';
import { deviceState, privateJson, sameOrigin } from '../../../lib/auth/http';
import { registry, SESSION_TTL_SECONDS } from '../../../lib/auth/registry';

export const prerender = false;

const publicId = z.string().regex(/^[a-f0-9]{32}$/);
const revoke = z.strictObject({
  target: z.union([z.literal('others'), publicId]),
  currentId: publicId,
});
// Allowlist the public fields rather than forwarding an RPC response to the browser.
const device = z
  .object({
    id: publicId,
    device: z.string().min(1).max(64),
    issuedAt: z.number().int().nonnegative(),
    expiresAt: z.number().int().positive(),
    current: z.boolean(),
  })
  .refine(
    ({ issuedAt, expiresAt }) =>
      expiresAt > issuedAt && expiresAt - issuedAt <= SESSION_TTL_SECONDS,
  );

async function list(wallet: string, sid: string) {
  const rows = z.array(device).parse(await registry().listDeviceSessions(wallet, sid));
  if (
    rows.filter((row) => row.current).length !== 1 ||
    new Set(rows.map((row) => row.id)).size !== rows.length
  ) {
    throw new Error('Invalid device list');
  }
  return rows;
}

const unavailable = () => privateJson({ error: 'Sessions unavailable' }, 503);

export const GET: APIRoute = async ({ cookies }) => {
  const session = await deviceState(cookies);
  if (session === 'unavailable') return unavailable();
  if (!session) return privateJson({ error: 'Invalid session' }, 401);
  try {
    return privateJson({ sessions: await list(session.wallet, session.sid) });
  } catch {
    return unavailable();
  }
};

export const POST: APIRoute = async ({ request, url, cookies }) => {
  if (!sameOrigin(request, url)) return privateJson({ error: 'Foreign origin' }, 403);
  const session = await deviceState(cookies);
  if (session === 'unavailable') return unavailable();
  if (!session) return privateJson({ error: 'Invalid session' }, 401);
  const body = revoke.safeParse(await request.json().catch(() => null));
  if (!body.success) return privateJson({ error: 'Invalid device' }, 400);
  const { target, currentId } = body.data;
  const { wallet, sid } = session;
  try {
    const rows = await list(wallet, sid);
    // Another tab may have replaced the cookie since this list was displayed.
    if (rows.find((row) => row.current)?.id !== currentId) {
      return privateJson({ error: 'Session changed' }, 409);
    }
    if (target !== 'others' && !rows.some((row) => !row.current && row.id === target)) {
      return privateJson({ error: 'Invalid device' }, 400);
    }
    if ((await registry().revokeDeviceSession(wallet, sid, target)) !== true)
      return privateJson({ error: 'Session not revoked' }, 409);
    return privateJson({ ok: true });
  } catch {
    return unavailable();
  }
};
