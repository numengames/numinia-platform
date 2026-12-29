/**
 * A picture of the laboratory's library, for an Oracle alone: the rank comes from our own signed cookie.
 * The browser names a study and a photo's number, or a screen; lib/lab-library.ts finds the file. Never cached
 * by anyone but the Oracle's own browser.
 */
import type { APIRoute } from 'astro';
import { SESSION_COOKIE, verifySession } from '../../../lib/auth/server';
import { labOrigin } from '../../../lib/lab';
import { libraryImage } from '../../../lib/lab-library';
import { runtimeEnv } from '../../../lib/runtime-env';

export const prerender = false;

const NO_STORE = { 'cache-control': 'no-store' };

export const GET: APIRoute = async ({ cookies, url }) => {
  const token = cookies.get(SESSION_COOKIE)?.value;
  const result = token ? await verifySession(token) : undefined;
  if (!result?.valid || result.payload.rank !== 'oracle') {
    return Response.json({ error: 'Only an Oracle' }, { status: 403, headers: NO_STORE });
  }
  const origin = labOrigin(runtimeEnv()['LAB_ORIGIN']);
  const study = url.searchParams.get('study');
  const piece = url.searchParams.get('piece');
  const photo = url.searchParams.get('photo') ?? '';
  const of =
    piece !== null
      ? { piece }
      : study !== null && /^\d{1,4}$/.test(photo)
        ? { study, photo: Number(photo) }
        : null;
  const image = origin !== null && of ? await libraryImage(origin, of, fetch, Date.now()) : null;
  if (!image) return Response.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
  return new Response(image.body, {
    headers: {
      'cache-control': 'private, max-age=300',
      'content-type': image.type,
      'x-content-type-options': 'nosniff',
    },
  });
};
