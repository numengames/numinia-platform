/**
 * Session introspection (MISSION-002, gate D14).
 * GET → { address, rank, mark } for a valid session cookie; 401 otherwise.
 * Verification checks the signed cookie and its live device registration.
 *
 * Never cached: the answer is about this browser at this moment, and the
 * chrome asks it on every page (lib/session-client.ts).
 */

import type { APIRoute } from 'astro';
import { authConfigured, SESSION_COOKIE, verifySession } from '../../../lib/auth/server';

export const prerender = false;

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

async function sessionMark(sid: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`mark:${sid}`));
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export const GET: APIRoute = async ({ cookies }) => {
  // Fail closed: unconfigured auth can never yield a session.
  if (!authConfigured()) {
    return Response.json({ error: 'Auth not configured' }, { status: 401, headers: NO_STORE });
  }
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return Response.json({ error: 'No session' }, { status: 401, headers: NO_STORE });
  }
  const result = await verifySession(token);
  if (!result.valid) {
    return Response.json(
      { error: 'Invalid session', reason: result.reason },
      { status: 401, headers: NO_STORE },
    );
  }
  const { sub, rank, sid } = result.payload;
  return Response.json(
    // The mark tells one session from another in the browser; it is a digest, never the id.
    { address: sub, rank, ...(sid ? { mark: await sessionMark(sid) } : {}) },
    { headers: NO_STORE },
  );
};
