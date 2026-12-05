/**
 * House community cards (2026-12-01): the house creates or edits one
 * community's card in the till. POST, JSON `{ id, create, name, kind, places,
 * summary, links, published }`. An Oracle's session alone is answered (403
 * for any other before the body is read); creating refuses an id the register
 * or the till has (409 `taken`), editing one neither has (409 `unknown`); 400
 * for a body out of shape; no till, or an older one → 503; a till that fails
 * → 502.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../../components/communities/register';
import { accountsFrom } from '../../../lib/accounts-source';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { answerPutCommunityCard } from '../../../lib/community-cards';
import { runtimeBinding } from '../../../lib/runtime-env';

export const prerender = false;

const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const POST: APIRoute = async ({ cookies, request }) =>
  answerPutCommunityCard(
    desk(),
    await sessionAsker(cookies.get(SESSION_COOKIE)?.value),
    REGISTER,
    request,
  );
