/**
 * «Crear → Un encuentro» for real (cut M): the encounters published from the
 * site, for the static pages to fetch into their live slot. GET
 * `?upcoming=1&comunidad=a,b` answers `{ ok: true, rituals }`, each row with
 * its community's name. A private world is named only to who may see it.
 * Public, cached a minute; see lib/rituals-till.ts.
 */

import type { APIRoute } from 'astro';
import { REGISTER } from '../../components/communities/register';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { accountsFrom } from '../../lib/accounts-source';
import { answerRituals } from '../../lib/rituals-till';
import { runtimeBinding } from '../../lib/runtime-env';

export const prerender = false;

const desk = () =>
  accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE });

export const GET: APIRoute = async ({ cookies, url }) => {
  const token = cookies.get(SESSION_COOKIE)?.value;
  const asker = token === undefined ? null : await sessionAsker(token);
  return answerRituals(desk(), REGISTER, url, undefined, asker);
};
