/**
 * Creating a community (2026-12-09): the house invites a person from outside
 * to run a community an Oracle prepared. POST `{ community, name, email? }`
 * makes the invitation and answers `{ ok: true, invitation, token }` (the only
 * answer that ever carries the token); GET `?community=` lists the
 * community's invitations; DELETE `{ id }` withdraws an open one. An Oracle's
 * session alone is answered (403 for every other session before the body is
 * read); see lib/community-invitation-doors.ts.
 */

import type { APIRoute } from 'astro';
import { accountsFrom } from '../../../lib/accounts-source';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import {
  answerInvitations,
  answerInvite,
  answerRevoke,
} from '../../../lib/community-invitation-doors';
import { runtimeBinding } from '../../../lib/runtime-env';

export const prerender = false;

// DATA_SOURCE is frozen at build, like Saldo's: CI and screenshots read the fixture desk.
const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const POST: APIRoute = async ({ cookies, request }) =>
  answerInvite(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value), request);

export const GET: APIRoute = async ({ cookies, url }) =>
  answerInvitations(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value), url);

export const DELETE: APIRoute = async ({ cookies, request }) =>
  answerRevoke(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value), request);
