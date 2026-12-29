/**
 * The laboratory's door: where the test world and the engine under test are
 * read. Only an Oracle is answered — the rank comes from our own signed
 * cookie, never from a query or a header; anyone else gets 403 and nothing
 * more. The laboratory's address is `LAB_ORIGIN` (server configuration, never
 * sent by the browser); unset, there is no laboratory yet and the answer says
 * so. The platform reads one document from it (lib/lab.ts) and returns the
 * shaped state. `view=pages` and `view=book` search the workshop's index and
 * its mission book for the words in `q`: the browser chooses words, never an address.
 * `view=spend` gives what is left of each AI and what it worked today.
 * `view=done` gives the missions done in one `month` (YYYY-MM).
 */

import type { APIRoute } from 'astro';
import { SESSION_COOKIE, verifySession } from '../../../lib/auth/server';
import { labAnswer, labBook, labOrigin, LAB_TIMEOUT_MS } from '../../../lib/lab';
import { readMinds } from '../../../lib/lab-machines';
import { readBook } from '../../../lib/lab-missions';
import { doneIn, findMissions, findPages } from '../../../lib/lab-today';
import { runtimeEnv } from '../../../lib/runtime-env';

export const prerender = false;

const NO_STORE = { 'cache-control': 'no-store' };
const QUERY_MAX = 120;

async function isOracle(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const result = await verifySession(token);
  return result.valid && result.payload.rank === 'oracle';
}

export const GET: APIRoute = async ({ cookies, url }) => {
  if (!(await isOracle(cookies.get(SESSION_COOKIE)?.value))) {
    return Response.json({ error: 'Only an Oracle' }, { status: 403, headers: NO_STORE });
  }
  const view = url.searchParams.get('view');
  if (view === 'missions') {
    const origin = labOrigin(runtimeEnv()['LAB_ORIGIN']);
    if (!origin) return Response.json([], { headers: NO_STORE });
    try {
      const response = await fetch(`${origin}/qa/api/misiones`, {
        redirect: 'error',
        signal: AbortSignal.timeout(LAB_TIMEOUT_MS),
        cache: 'no-store',
      });
      if (response.ok) return Response.json(labBook(await response.json()), { headers: NO_STORE });
    } catch {
      // A missing diary must not stop the rest of the archive from opening.
    }
    return Response.json([], { headers: NO_STORE, status: 503 });
  }
  if (view === 'spend') {
    const origin = labOrigin(runtimeEnv()['LAB_ORIGIN']);
    const minds = origin ? await readMinds(origin, fetch, Date.now()) : [];
    return Response.json(minds ?? [], { headers: NO_STORE, status: minds === null ? 503 : 200 });
  }
  if (view === 'pages' || view === 'book' || view === 'done') {
    const origin = labOrigin(runtimeEnv()['LAB_ORIGIN']);
    if (!origin) return Response.json([], { headers: NO_STORE });
    const query = (url.searchParams.get('q') ?? '').slice(0, QUERY_MAX);
    if (view === 'pages') {
      return Response.json(await findPages(origin, query, fetch), { headers: NO_STORE });
    }
    const month = url.searchParams.get('month') ?? '';
    if (view === 'done' && !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) {
      return Response.json({ error: 'A month, as YYYY-MM' }, { status: 400, headers: NO_STORE });
    }
    const book = await readBook(origin, fetch);
    if (book !== null && view === 'done') {
      return Response.json(doneIn(book, month, query), { headers: NO_STORE });
    }
    return Response.json(book === null ? [] : findMissions(book, query), {
      headers: NO_STORE,
      status: book === null ? 503 : 200,
    });
  }
  return Response.json(await labAnswer(runtimeEnv()['LAB_ORIGIN'], fetch), { headers: NO_STORE });
};
