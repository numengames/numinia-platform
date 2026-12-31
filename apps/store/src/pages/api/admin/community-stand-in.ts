/**
 * Creating a community (2026-12-09): the house names an Oracle as the owner of
 * a community for the time being, with no invitation. POST `{ community,
 * wallet, name? }` (the wallet must be an Oracle of the env's allowlist) answers
 * `{ ok: true, communityId, wallet }`; GET answers the Oracles by display name,
 * the one asking first, for the new-community form. An Oracle's session alone
 * is answered; see lib/community-invitation-doors.ts.
 */

import type { APIRoute } from 'astro';
import { accountsFrom } from '../../../lib/accounts-source';
import { SESSION_COOKIE, oracleWallets } from '../../../lib/auth/server';
import { ownersAsPersons } from '../../../lib/auth/persons';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { answerOracles, answerStandIn } from '../../../lib/community-invitation-doors';
import { runtimeBinding } from '../../../lib/runtime-env';

export const prerender = false;

// DATA_SOURCE is frozen at build, like Saldo's: CI and screenshots read the fixture desk.
const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

/** The Oracles by number, as the till lists people; none when it cannot say, and the asker stays. */
const oracles = () => ownersAsPersons(new Set(oracleWallets())).catch(() => []);

export const POST: APIRoute = async ({ cookies, request }) =>
  answerStandIn(
    desk(),
    await sessionAsker(cookies.get(SESSION_COOKIE)?.value),
    await oracles(),
    request,
  );

export const GET: APIRoute = async ({ cookies }) =>
  answerOracles(desk(), await sessionAsker(cookies.get(SESSION_COOKIE)?.value), await oracles());
