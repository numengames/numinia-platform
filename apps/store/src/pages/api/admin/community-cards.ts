/**
 * House community cards (2026-12-01): the register with the till's cards
 * over it — every community, published or prepared — as `{ places,
 * communities }`, the shape the house room reads from the dev file writer
 * (/api/admin/community-file). An Oracle's session alone is answered (403
 * for any other, read from our own signed cookie); no till, or an older one
 * → 503.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../../components/communities/register';
import { accountsFrom } from '../../../lib/accounts-source';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { answerAdminCommunityCards } from '../../../lib/community-cards';
import { runtimeBinding } from '../../../lib/runtime-env';

export const prerender = false;

const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const GET: APIRoute = async ({ cookies }) =>
  answerAdminCommunityCards(
    desk(),
    await sessionAsker(cookies.get(SESSION_COOKIE)?.value),
    REGISTER,
  );
