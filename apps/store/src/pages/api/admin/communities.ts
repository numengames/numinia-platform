/**
 * «Una comunidad ES una organización» (cut 6, 2026-10-16): the register's
 * communities, for the house to list in its dialogs («Asignar a una
 * organización», «Añadir a una organización»). An Oracle's session alone is
 * answered — the house is read from our own signed cookie
 * (lib/auth/session-wallet.ts `sessionAsker`), never from a query, a body or
 * a header; any other session, or none, gets 403.
 *
 * GET answers `{ communities: [{ id, name, team, account }] }`. Private,
 * never stored. The register's communities come with the till's cards over
 * them, and the ones the house opened from the site (lib/community-cards.ts).
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../../components/communities/register';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { accountsFrom } from '../../../lib/accounts-source';
import { answerHouseCommunities } from '../../../lib/community-cards';
import { runtimeBinding } from '../../../lib/runtime-env';

export const prerender = false;

const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const GET: APIRoute = async ({ cookies }) =>
  answerHouseCommunities(
    desk(),
    await sessionAsker(cookies.get(SESSION_COOKIE)?.value),
    REGISTER,
  );
