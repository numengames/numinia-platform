/**
 * Creating a community (2026-12-09): the invitation's own door. GET `?token=`
 * tells anyone holding the link what it is for and where it stands (`{ ok,
 * invitation: { communityId, communityName, expiresAt, state } }`); POST `{
 * token }` is the signed-in person accepting and becoming the community's owner
 * (401 with no session). See lib/community-invitation-doors.ts.
 */

import type { APIRoute } from 'astro';
import { accountsFrom } from '../../lib/accounts-source';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import {
  answerInvitationAccept,
  answerInvitationPreview,
} from '../../lib/community-invitation-doors';
import { runtimeBinding } from '../../lib/runtime-env';

export const prerender = false;

// DATA_SOURCE is frozen at build, like Saldo's: CI and screenshots read the fixture desk.
const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const GET: APIRoute = async ({ url }) => answerInvitationPreview(desk(), url);

export const POST: APIRoute = async ({ cookies, request }) =>
  answerInvitationAccept(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value), request);
