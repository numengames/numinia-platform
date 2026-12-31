import type { AstroCookies } from 'astro';
import { authConfigured, checkSession, SESSION_COOKIE } from './server';

/** The device session of the cookie, naming an outage of the registry apart from no session. */
export async function deviceState(cookies: AstroCookies) {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token || !authConfigured()) return null;
  const result = await checkSession(token);
  if (result === 'unavailable') return result;
  if (!result.valid || !result.payload.sid) return null;
  return { wallet: result.payload.sub.toLowerCase(), sid: result.payload.sid };
}

export function privateJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'private, no-store' } });
}

export function sameOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get('origin');
  if (origin === url.origin) return true;
  // Behind a proxy that ends TLS the server sees plain http. Forwarded headers prove
  // nothing: only the https address this site was configured with is added.
  return url.protocol === 'http:' && origin !== null && origin === configuredHttpsOrigin();
}

function configuredHttpsOrigin(): string | null {
  try {
    const site = new URL(process.env.PUBLIC_SITE_URL ?? '');
    return site.protocol === 'https:' ? site.origin : null;
  } catch {
    return null;
  }
}

export function sessionCookieOptions(url: URL) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: url.protocol === 'https:' || !import.meta.env.DEV,
    path: '/',
  };
}
