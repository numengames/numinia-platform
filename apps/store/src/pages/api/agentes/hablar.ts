/**
 * Talk to an agent of a community's «Agentes» room, on an install that runs a
 * chat service on its own machine (`AGENTES_CHAT_LOCAL`): the page's box posts
 * `{ community, agent, text }` and gets `{ text, ms }`. Anywhere else (numinia.com,
 * CI, a build) the variable is unset and this is a 404. See lib/agentes-chat.ts.
 */

import type { APIRoute } from 'astro';
import { accountsFrom } from '../../../lib/accounts-source';
import { answerAgentChat } from '../../../lib/agentes-chat';
import { SESSION_COOKIE } from '../../../lib/auth/server';
import { sessionWallet } from '../../../lib/auth/session-wallet';
import { runtimeBinding, runtimeEnv } from '../../../lib/runtime-env';

export const prerender = false;

/** The name the signed-in wallet publishes, or nothing: no session, no till, no name — the service has its default. */
async function publishedName(token: string | undefined): Promise<string | undefined> {
  try {
    const wallet = await sessionWallet(token);
    const desk = accountsFrom({
      binding: runtimeBinding('TILL_ACCOUNTS'),
      dataSource: process.env.DATA_SOURCE,
    });
    if (wallet === null || desk === null) return undefined;
    const asked = await desk.profile(wallet);
    return asked.ok ? (asked.profile?.name ?? undefined) : undefined;
  } catch {
    return undefined;
  }
}

export const POST: APIRoute = ({ cookies, request }) =>
  answerAgentChat({
    env: runtimeEnv(),
    request,
    person: () => publishedName(cookies.get(SESSION_COOKIE)?.value),
  });
