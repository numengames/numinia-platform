/**
 * The laboratory's door: where the test world and the engine under test are
 * read. Only an Oracle is answered — the rank comes from our own signed
 * cookie, never from a query or a header; anyone else gets 403 and nothing
 * more. The laboratory's address is `LAB_ORIGIN` (server configuration, never
 * sent by the browser); unset, there is no laboratory yet and the answer says
 * so. The platform reads one document from it (lib/lab.ts) and returns the
 * shaped state.
 */

import type { APIRoute } from 'astro';
import { SESSION_COOKIE, verifySession } from '../../../lib/auth/server';
import { labAnswer } from '../../../lib/lab';
import { runtimeEnv } from '../../../lib/runtime-env';

export const prerender = false;

const NO_STORE = { 'cache-control': 'no-store' };

async function isOracle(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const result = await verifySession(token);
  return result.valid && result.payload.rank === 'oracle';
}

export const GET: APIRoute = async ({ cookies }) => {
  if (!(await isOracle(cookies.get(SESSION_COOKIE)?.value))) {
    return Response.json({ error: 'Only an Oracle' }, { status: 403, headers: NO_STORE });
  }
  return Response.json(await labAnswer(runtimeEnv()['LAB_ORIGIN'], fetch), { headers: NO_STORE });
};
