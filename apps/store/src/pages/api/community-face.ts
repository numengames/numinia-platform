/**
 * The face of a community, edited by whoever runs it (2026-12-04). GET
 * `?community=id` says whether the session may write that community's face
 * (and, only if it may, how it stands now); POST writes it. The rules, and
 * who may, are lib/community-face.ts: the session's wallet is read from our
 * own signed cookie, never from the request, and the till decides again.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../components/communities/register';
import { accountsFrom } from '../../lib/accounts-source';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { answerFace, answerPutFace } from '../../lib/community-face';
import { runtimeBinding } from '../../lib/runtime-env';

export const prerender = false;

const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const GET: APIRoute = async ({ cookies, url }) =>
  answerFace(
    desk(),
    await sessionAsker(cookies.get(SESSION_COOKIE)?.value),
    REGISTER,
    url.searchParams.get('community'),
  );

export const POST: APIRoute = async ({ cookies, request }) =>
  answerPutFace(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value), REGISTER, request);
