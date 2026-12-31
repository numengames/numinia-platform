/**
 * Logout: end the device session in the registry, then drop the cookie. The
 * cookie stays while the registry cannot confirm it, so nobody is told they
 * are out when a copy of the cookie would still open the door.
 */

import type { APIRoute } from 'astro';
import { privateJson, sameOrigin, sessionCookieOptions } from '../../../lib/auth/http';
import { closeSession, SESSION_COOKIE } from '../../../lib/auth/server';

export const prerender = false;

export const POST: APIRoute = async ({ request, url, cookies }) => {
  if (!sameOrigin(request, url)) return privateJson({ error: 'Foreign origin' }, 403);
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    const status = await closeSession(token).catch(() => 'unavailable');
    if (status === 'invalid') return privateJson({ error: 'Invalid session' }, 401);
    if (status !== 'closed') return privateJson({ error: 'Session unavailable' }, 503);
  }
  cookies.delete(SESSION_COOKIE, sessionCookieOptions(url));
  return privateJson({ ok: true });
};
