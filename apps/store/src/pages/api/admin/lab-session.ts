/**
 * The recording and the photos of one test session, for an Oracle alone: the rank comes from our own
 * signed cookie. The browser names a session and a photo's number; lib/lab-sessions.ts finds the file.
 * Never cached.
 */
import type { APIRoute } from 'astro';
import { SESSION_COOKIE, verifySession } from '../../../lib/auth/server';
import { labOrigin } from '../../../lib/lab';
import { sessionMedia, sessionVideo } from '../../../lib/lab-sessions';
import { runtimeEnv } from '../../../lib/runtime-env';

export const prerender = false;

const NO_STORE = { 'cache-control': 'no-store' };

export const GET: APIRoute = async ({ cookies, request, url }) => {
  const token = cookies.get(SESSION_COOKIE)?.value;
  const result = token ? await verifySession(token) : undefined;
  if (!result?.valid || result.payload.rank !== 'oracle') {
    return Response.json({ error: 'Only an Oracle' }, { status: 403, headers: NO_STORE });
  }
  const origin = labOrigin(runtimeEnv()['LAB_ORIGIN']);
  const photo = url.searchParams.get('photo');
  const whole = url.searchParams.has('video') ? 'video' : 'voice';
  const what = photo === null ? whole : /^\d{1,4}$/.test(photo) ? Number(photo) : null;
  const key = url.searchParams.get('session') ?? '';
  if (what === 'video') {
    const film =
      origin === null ? null : await sessionVideo(origin, key, request.headers.get('range'), fetch);
    if (!film) return Response.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
    film.headers.set('cache-control', 'no-store');
    film.headers.set('x-content-type-options', 'nosniff');
    return film;
  }
  const media =
    origin !== null && what !== null ? await sessionMedia(origin, key, what, fetch) : null;
  if (!media) return Response.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
  const headers = {
    ...NO_STORE,
    'content-type': media.type,
    'x-content-type-options': 'nosniff',
    'accept-ranges': 'bytes',
  };
  // The player asks for a part of the recording to jump to a minute.
  const size = media.body.byteLength;
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  const from = Number(range?.[1]);
  const to = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (range && from <= to) {
    return new Response(media.body.slice(from, to + 1), {
      status: 206,
      headers: { ...headers, 'content-range': `bytes ${from}-${to}/${size}` },
    });
  }
  return new Response(media.body, { headers });
};
