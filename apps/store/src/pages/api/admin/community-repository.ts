/**
 * «Each organization's repository» (2026-11-20): the house has numinia.com
 * make a community's private repository — in GitHub in production, in the
 * local forge on a local install (one forge token in the environment selects
 * it: lib/archive-forge.ts) — and the till keep its link. POST, JSON `{
 * community }` (an id of the register), answers `{ ok: true, account: { id,
 * name }, repository: { name, state, problem, updatedAt } }`; asking again
 * advances a repository still being made and retries one that failed, and
 * never makes a second one. An Oracle's session alone is answered (403 for
 * every other session before the body is read); 404 for a community the
 * register lacks; 400 for a body out of shape; no till, an older one or a
 * backend not configured → 503; a till that fails → 502.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../../components/communities/register';
import { accountsFrom } from '../../../lib/accounts-source';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { answerCommunityRepository } from '../../../lib/community-repository';
import { runtimeBinding } from '../../../lib/runtime-env';
import { repositoryPen } from './_archive-pen';

export const prerender = false;

// DATA_SOURCE is frozen at build, like Saldo's: CI and screenshots read the fixture desk.
const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const POST: APIRoute = async ({ cookies, request }) =>
  answerCommunityRepository(
    desk(),
    await sessionAsker(cookies.get(SESSION_COOKIE)?.value),
    REGISTER,
    request,
    await repositoryPen(),
  );
