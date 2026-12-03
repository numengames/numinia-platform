/**
 * The strip of each person, kept with the account (2026-12-03): GET answers
 * the session's own strip of communities, POST `{ layout }` replaces it. Any
 * signed-in person, for themselves only; 401 without a session. See
 * lib/strip-layout.ts for the trust model and lib/strip-order.ts for the rules.
 */

import type { APIRoute } from 'astro';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { runtimeBinding } from '../../lib/runtime-env';
import { answerSetStripLayout, answerStripLayout, stripLayoutFrom } from '../../lib/strip-layout';

export const prerender = false;

const desk = (): ReturnType<typeof stripLayoutFrom> =>
  stripLayoutFrom({
    binding: runtimeBinding('TILL_ACCOUNTS'),
    dataSource: process.env.DATA_SOURCE,
  });

export const GET: APIRoute = async ({ cookies }) =>
  answerStripLayout(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value));

export const POST: APIRoute = async ({ cookies, request }) =>
  answerSetStripLayout(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value), request);
