/**
 * The strip of each person (2026-12-03): the store's side of the till's
 * `wallet_strip_layouts` (migration 0029). The order of the squares of one's
 * communities and their folders follows the account: two RPCs of the account
 * desk — `stripLayout`, `setStripLayout` — read here off whatever workerd
 * bound as TILL_ACCOUNTS, or answered by an in-memory desk when the build
 * reads fixtures (kept per server process). The same shape as lib/follows.ts.
 *
 * The route fails closed like its siblings: 401 without a session, 503
 * without a till (or one older than the RPCs), 502 when it fails, 400 for a
 * body out of shape. Each wallet reads and writes only its own strip.
 */

import { z } from 'zod';
import type { Asker } from './accounts';
import { readStripLayout, type StripEntry } from './strip-order';
import { logEvent } from './telemetry';
import { answer, ask, bodyOf, notBound, type Log } from './worlds-homes';

/** The two RPCs of the desk this cut uses, as the Worker declares them. */
export interface StripDesk {
  stripLayout(wallet: string): Promise<unknown>;
  setStripLayout(wallet: string, layout: readonly StripEntry[]): Promise<unknown>;
}

const STRIP_METHODS = ['stripLayout', 'setStripLayout'] as const;

/** The desk read off whatever workerd bound: its two RPCs, or null when it is not one. */
export function boundStripLayout(binding: unknown): StripDesk | null {
  if (binding === null || (typeof binding !== 'object' && typeof binding !== 'function')) {
    return null;
  }
  const desk = binding as Partial<Record<(typeof STRIP_METHODS)[number], unknown>>;
  if (!STRIP_METHODS.every((method) => typeof desk[method] === 'function')) return null;
  // Called as methods of the stub (never detached): an RPC stub needs its receiver.
  const stub = binding as StripDesk;
  return {
    stripLayout: (wallet) => stub.stripLayout(wallet),
    setStripLayout: (wallet, layout) => stub.setStripLayout(wallet, layout),
  };
}

/** The in-memory desk of a fixture build: each wallet's strip, nothing else. */
export function createStripFixtureDesk(): StripDesk {
  const strips = new Map<string, readonly StripEntry[]>();
  return {
    stripLayout: async (wallet) => ({ ok: true, layout: strips.get(wallet) ?? null }),
    setStripLayout: async (wallet, layout) => {
      strips.set(wallet, layout);
      return { ok: true, layout };
    },
  };
}

let fixture: StripDesk | null = null;

/** The fixture desk, one per server process, so a strip stays until it stops. */
export function fixtureStripLayout(): StripDesk {
  fixture ??= createStripFixtureDesk();
  return fixture;
}

/** Test seam: a fresh fixture desk for the next scenario. */
export function resetFixtureStripForTests(): void {
  fixture = null;
}

export interface StripEnv {
  /** What workerd bound as TILL_ACCOUNTS (runtimeBinding). */
  readonly binding: unknown;
  /** DATA_SOURCE, frozen at build: `fixture` in CI, acceptance and screenshots. */
  readonly dataSource: string | undefined;
}

/** The desk to ask: the bound till first, then the fixture desk when the build reads fixtures, else null (503). */
export function stripLayoutFrom(env: StripEnv): StripDesk | null {
  return (
    boundStripLayout(env.binding) ?? (env.dataSource === 'fixture' ? fixtureStripLayout() : null)
  );
}

const SHAPE = z.union([
  z.object({ ok: z.literal(true), layout: z.array(z.unknown()).nullable() }),
  z.object({ ok: z.literal(false), problems: z.array(z.string()) }),
]);

async function viewOf(log: Log, action: string, call: () => Promise<unknown>): Promise<Response> {
  const asked = await ask(log, action, call, SHAPE);
  if (!asked.ok) return asked.response;
  if (!asked.value.ok) return answer({ error: 'refused', problems: asked.value.problems }, 400);
  const layout = asked.value.layout === null ? null : (readStripLayout(asked.value.layout) ?? null);
  return answer({ layout });
}

/** GET /api/strip-layout: the session's own strip (`{ layout }`, null while never sorted). */
export async function answerStripLayout(
  desk: StripDesk | null,
  asker: Asker | null,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null) return answer({ error: 'signed-out' }, 401);
  if (desk === null) return notBound();
  const wallet = asker.wallet.toLowerCase();
  return viewOf(log, 'stripLayout', () => desk.stripLayout(wallet));
}

/** POST /api/strip-layout, JSON `{ layout }`: the session's strip, replaced whole. */
export async function answerSetStripLayout(
  desk: StripDesk | null,
  asker: Asker | null,
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null) return answer({ error: 'signed-out' }, 401);
  if (desk === null) return notBound();
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const sent = body.json as { layout?: unknown } | null;
  const layout = readStripLayout(sent?.layout);
  if (layout === undefined) return answer({ error: 'body must be { layout }' }, 400);
  const wallet = asker.wallet.toLowerCase();
  return viewOf(log, 'setStripLayout', () => desk.setStripLayout(wallet, layout));
}
