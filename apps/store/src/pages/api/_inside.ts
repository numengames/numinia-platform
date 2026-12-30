/**
 * How many people and AIs are inside each home, asked of its public
 * `/status` (lib/worlds.ts `readProbe`: the count is kept, names dropped).
 * What /api/live and /api/live-doors share. Each home's answer is reused for
 * 30 s per instance, so readers never become requests to the worlds. Under
 * DATA_SOURCE=fixture no world is asked.
 */

import type { CountedSede } from '../../lib/communities';
import { probeWorlds } from '../../lib/worlds-source';

const TTL_MS = 30_000;
const PROBE_MS = 2500;

export interface Inside {
  /** Null when the home does not answer: that is not «empty». */
  readonly people: number | null;
  /** Null too when an older engine does not count them. */
  readonly ais: number | null;
}

const kept = new Map<string, { readonly at: number; readonly inside: Inside }>();

export async function insideOf(
  sedes: readonly CountedSede[],
  now: number = Date.now(),
): Promise<ReadonlyMap<string, Inside>> {
  if (process.env.DATA_SOURCE === 'fixture') {
    return new Map(sedes.map(({ id }) => [id, { people: 0, ais: null }]));
  }
  const stale = sedes.filter(({ domain }) => now - (kept.get(domain)?.at ?? -Infinity) > TTL_MS);
  const probes = stale.length > 0 ? await probeWorlds(fetch, stale, PROBE_MS) : {};
  for (const { id, domain } of stale) {
    const probe = probes[id];
    const inside = probe?.ok
      ? { people: probe.users, ais: probe.ais }
      : { people: null, ais: null };
    kept.set(domain, { at: now, inside });
  }
  return new Map(
    sedes.map(({ id, domain }) => [id, kept.get(domain)?.inside ?? { people: null, ais: null }]),
  );
}
