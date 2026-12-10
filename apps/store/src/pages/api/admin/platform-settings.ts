/**
 * «Ajustes de la plataforma»: the platform's own pieces. Today the door: GET
 * reads whether sign-in is asked; POST `{ signIn: boolean }` changes it. Only
 * an Oracle; the door can open only where the machine runs one community.
 */

import type { APIRoute } from 'astro';
import { SESSION_COOKIE, verifySession } from '../../../lib/auth/server';
import { doorOf, setDoor } from '../../../lib/auth/open-door';
import { accountsFrom } from '../../../lib/accounts-source';
import { runtimeBinding } from '../../../lib/runtime-env';

export const prerender = false;

const NO_STORE = { 'cache-control': 'no-store' };

async function isOracle(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const result = await verifySession(token);
  return result.valid && result.payload.rank === 'oracle';
}

const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const GET: APIRoute = async ({ cookies }) => {
  if (!(await isOracle(cookies.get(SESSION_COOKIE)?.value))) {
    return Response.json({ error: 'Only an Oracle' }, { status: 403, headers: NO_STORE });
  }
  return Response.json(await doorOf(desk()), { headers: NO_STORE });
};

export const POST: APIRoute = async ({ cookies, request }) => {
  if (!(await isOracle(cookies.get(SESSION_COOKIE)?.value))) {
    return Response.json({ error: 'Only an Oracle' }, { status: 403, headers: NO_STORE });
  }
  const body = (await request.json().catch(() => null)) as { signIn?: unknown } | null;
  if (typeof body?.signIn !== 'boolean') {
    return Response.json({ error: 'signIn: a yes or a no' }, { status: 400, headers: NO_STORE });
  }
  const accounts = desk();
  if (accounts === null)
    return Response.json({ error: 'No till' }, { status: 503, headers: NO_STORE });
  const door = await doorOf(accounts);
  if (door.solo === null) {
    return Response.json(
      { error: 'The city always asks to sign in' },
      { status: 409, headers: NO_STORE },
    );
  }
  return Response.json(await setDoor(accounts, body.signIn), { headers: NO_STORE });
};
