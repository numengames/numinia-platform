/**
 * The QA desk's one public door: POST /sesion, signed. Everything else is
 * 404. numinia.com reads sessions through ./desk.ts over a service binding
 * (added with the site's pages), never through HTTP.
 */

import { keep, type Db } from './desk';
import { sesion } from './ficha';
import { verify } from './firma';

export interface Env {
  DB: Db;
  QA_PUSH_SECRET?: string;
}

const MAX_BODY = 600_000;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export async function handle(request: Request, env: Env, nowMs: number): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== '/sesion') return json(404, { error: 'not-found' });
  if (request.method !== 'POST') return json(405, { error: 'method' });
  const body = await request.text();
  if (body.length > MAX_BODY) return json(413, { error: 'too-large' });
  const verdict = await verify(
    env.QA_PUSH_SECRET,
    request.headers.get('x-qa-timestamp'),
    request.headers.get('x-qa-signature'),
    body,
    Math.floor(nowMs / 1000),
  );
  if (verdict === 'no-secret') return json(503, { error: 'not-configured' });
  if (verdict !== 'ok') return json(401, { error: verdict });
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return json(400, { error: 'bad-json' });
  }
  const parsed = sesion.safeParse(raw);
  if (!parsed.success) return json(422, { error: 'bad-session' });
  await keep(env.DB, parsed.data, new Date(nowMs).toISOString());
  return json(200, { ok: true, id: parsed.data.id });
}

const worker = {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env, Date.now()),
} satisfies ExportedHandler<Env>;

// eslint-disable-next-line no-restricted-syntax -- the Workers runtime calls the module's default export
export default worker;
