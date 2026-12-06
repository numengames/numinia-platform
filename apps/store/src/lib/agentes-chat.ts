/**
 * Talking to an agent of a community's «Agentes» room (2026-12-06), the door's half.
 *
 * Only an install that runs a chat service on its own machine has it: the page's
 * box and POST /api/agentes/hablar both wake up when `AGENTES_CHAT_LOCAL` names
 * that service (a loopback origin, like `LOCAL_WORLD_ORIGINS`, lib/local-worlds.ts).
 * Without it — numinia.com, CI, any build — the route is a plain 404 and no
 * request ever leaves the process. The service answers as the agent, in its own
 * voice; the replies are an IA's and the page says so.
 *
 * The door checks what it passes on (ids, length, JSON from this origin only) and
 * the service checks it again: neither trusts the other. Pure: the caller hands in
 * its env (lib/runtime-env.ts), the request and the fetch.
 */

import { loopbackOrigin } from './local-worlds';

type Env = Readonly<Record<string, string | undefined>>;
type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** The longest message a person may send an agent, in characters. */
export const AGENT_CHAT_MAX_TEXT = 1000;
/** Bytes the door reads of a request: one short message and two ids. */
const MAX_BODY_BYTES = 4096;
/** The service gives a model 45 s; the door waits a little more than that. */
const WAIT_MS = 50_000;
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const NAME_MAX = 60;

/**
 * Does this install draw the chat box? `PUBLIC_LOCAL_AGENTES_CHAT=1`, read at build/dev time like
 * PUBLIC_LOCAL_SHOW_PREPARED: any other value (or none) leaves the page as the archive's readers see it.
 */
export const agentChatEnabled = (value: string | undefined): boolean =>
  (value ?? '').trim() === '1';

/** Where the chat service listens, or null when this install has none (and the door does not exist). */
export const agentChatOrigin = (env: Env): string | null =>
  loopbackOrigin(env['AGENTES_CHAT_LOCAL']);

const reply = (body: Record<string, unknown>, status: number): Response =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

interface Message {
  readonly community: string;
  readonly agent: string;
  readonly text: string;
}

/** The message a request carries, or null when it is not a short JSON `{ community, agent, text }` with plain ids. */
async function messageOf(request: Request): Promise<Message | null> {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  if (json === null || typeof json !== 'object') return null;
  const { community, agent, text } = json as Record<string, unknown>;
  if (typeof community !== 'string' || !ID.test(community)) return null;
  if (typeof agent !== 'string' || !ID.test(agent)) return null;
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  return trimmed === '' || trimmed.length > AGENT_CHAT_MAX_TEXT
    ? null
    : { community, agent, text: trimmed };
}

/** What the service said, in the door's words: `{ text, ms }`, or an error the page knows (404 agent, 429 busy, 502 unavailable). */
async function answerOf(response: Response): Promise<Response> {
  if (response.status === 429) return reply({ error: 'busy' }, 429);
  if (response.status === 404) return reply({ error: 'agent' }, 404);
  if (!response.ok) return reply({ error: 'unavailable' }, 502);
  const body = (await response.json().catch(() => null)) as {
    texto?: unknown;
    ms?: unknown;
  } | null;
  if (typeof body?.texto !== 'string' || body.texto === '')
    return reply({ error: 'unavailable' }, 502);
  return reply({ text: body.texto, ms: typeof body.ms === 'number' ? body.ms : null }, 200);
}

/**
 * POST /api/agentes/hablar: `{ community, agent, text }` (JSON) → `{ text, ms }`.
 * `person` is asked only once the door is known to exist: the name the signed-in
 * person publishes, or nothing (the service then uses its default).
 */
export async function answerAgentChat(input: {
  readonly env: Env;
  readonly request: Request;
  readonly person: () => Promise<string | undefined>;
  readonly fetcher?: Fetch;
}): Promise<Response> {
  const origin = agentChatOrigin(input.env);
  if (origin === null) return reply({ error: 'not-found' }, 404);
  const { request } = input;
  // A page of another origin could post here from the person's browser: JSON only (that
  // asks the browser for a preflight we never answer) and never a cross-site fetch.
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return reply({ error: 'json' }, 415);
  }
  if (request.headers.get('sec-fetch-site') === 'cross-site')
    return reply({ error: 'origin' }, 403);
  const message = await messageOf(request);
  if (message === null) return reply({ error: 'message' }, 400);
  const person = (await input.person())?.trim().slice(0, NAME_MAX);
  const send: Fetch = input.fetcher ?? ((url, init) => fetch(url, init));
  try {
    const response = await send(`${origin}/hablar`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        comunidad: message.community,
        agente: message.agent,
        texto: message.text,
        ...(person ? { persona: person } : {}),
      }),
      signal: AbortSignal.timeout(WAIT_MS),
    });
    return await answerOf(response);
  } catch {
    return reply({ error: 'unavailable' }, 502);
  }
}
