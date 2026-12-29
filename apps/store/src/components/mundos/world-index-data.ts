/**
 * The index of worlds' reads (/mundos/ and a world's own page, v3 cut C):
 * the fleet's worlds (pages/api/mundos/_fleet.ts), whose each one is (the
 * till's public `homeOf`, asked like any visitor) and, in production, what
 * each world says of itself — how many are inside (its `/status`) and its
 * title and picture (its own page). The pure rules live in
 * lib/world-index.ts; this file only reads and keeps the answer.
 *
 * One answer is reused for 30 s per instance: the page is the same for
 * everyone, so a crowd of readers never becomes a crowd of requests to the
 * till or the worlds. Under DATA_SOURCE=fixture nothing leaves the machine:
 * the worlds are not asked, so no count and no picture — never an invented
 * one.
 *
 * A private world (2026-12-16) is shown only to its community's people and the
 * house. `loadWorldIndex()` answers the public index — never a private world —
 * so every screen that does not ask who is looking stays closed;
 * `loadWorldIndexFor(asker)` adds the private worlds that asker may see.
 */

import type { Asker } from '../../lib/accounts';
import { communityAccountId } from '../../lib/community-teams';
import { worldOrigin } from '../../lib/local-worlds';
import { runtimeEnv } from '../../lib/runtime-env';
import { probeWorlds, readFaces } from '../../lib/worlds-source';
import type { WorldFace } from '../../lib/worlds';
import {
  worldCards,
  type CommunityAccounts,
  type FleetEntry,
  type WorldCard,
  type WorldOwner,
} from '../../lib/world-index';
import { maySee, namedWorlds, ownerRules, sightOf, type OwnerRules } from '../../lib/world-owner';
import { publicCommunities } from '../communities/catalogue';
import { desk, fleetEntries } from '../../pages/api/mundos/_fleet';
import { COMMUNITIES } from '../communities/register';
import type { Community } from '../../lib/communities';

const TTL_MS = 30_000;
const PROBE_MS = 2_000;

type Index =
  | {
      readonly ok: true;
      readonly cards: readonly WorldCard[];
      /** Worlds that are private or could not be read, listed or only named by a community. */
      readonly closed: ReadonlySet<string>;
    }
  | { readonly ok: false };

/** The owner rules of the communities published now, and every world they name. */
async function published(): Promise<{ rules: OwnerRules; named: readonly string[] }> {
  let communities = COMMUNITIES;
  let readable = false;
  try {
    const read = await publicCommunities(desk());
    if (read.ok) {
      communities = read.communities;
      readable = true;
    }
  } catch {
    // Fail closed: without the publication state no community claims a world.
  }
  return {
    rules: await ownerRules(readable ? communities : [], communityAccountId),
    named: namedWorlds([...COMMUNITIES, ...communities]),
  };
}

export async function worldRules(): Promise<OwnerRules> {
  return (await published()).rules;
}

// `from`: the register the index was read with, so an edited one is read again at once.
let kept: {
  readonly at: number;
  readonly from: readonly Community[];
  readonly index: Index;
} | null = null;

/** The register's communities with the till accounts that are theirs. */
export async function communityAccounts(): Promise<readonly CommunityAccounts[]> {
  return Promise.all(
    COMMUNITIES.map(async (community) => ({
      id: community.id,
      name: community.name,
      founder: community.state === 'founder',
      image: community.image?.src ?? null,
      accounts: [
        ...(community.team === undefined ? [] : [community.team]),
        await communityAccountId(community.id),
      ],
    })),
  );
}

/** World id → the name the house gave it; none when the till cannot say. */
async function namesGiven(): Promise<ReadonlyMap<string, string>> {
  try {
    const answer = await desk()?.givenNames();
    return new Map(answer?.names.map(({ worldId, name }) => [worldId, name]));
  } catch {
    return new Map();
  }
}

async function read(): Promise<Index> {
  const till = desk();
  if (till === null) return { ok: false };
  let fleet: readonly FleetEntry[];
  try {
    fleet = (await fleetEntries()).filter((entry) => entry.phase !== 'deleting');
  } catch {
    return { ok: false };
  }
  const { rules, named } = await published();
  const ids = [...new Set([...fleet.map((entry) => entry.id), ...named])];
  const sights = new Map(
    await Promise.all(ids.map(async (id) => [id, await sightOf(till, id, null, rules)] as const)),
  );
  // A till that answered nobody at all is not «no worlds»: it says nothing.
  if (ids.length > 0 && [...sights.values()].every((sight) => sight === null)) {
    return { ok: false };
  }
  const owners = new Map<string, WorldOwner>();
  const closed = new Set<string>();
  for (const [id, sight] of sights) {
    if (sight !== null) owners.set(id, sight.home);
    if (sight === null || sight.home.private) closed.add(id);
  }
  const placed = fleet.flatMap((entry) =>
    owners.has(entry.id) && entry.domain !== null ? [{ id: entry.id, domain: entry.domain }] : [],
  );
  let inside: Record<string, number | null> = {};
  let ais: Record<string, number | null> = {};
  let faces: Record<string, WorldFace> = {};
  if (process.env.DATA_SOURCE !== 'fixture' && placed.length > 0) {
    const [probes, seen] = await Promise.all([
      probeWorlds(fetch, placed, PROBE_MS),
      readFaces(fetch, placed, PROBE_MS),
    ]);
    inside = Object.fromEntries(
      placed.map((world) => {
        const probe = probes[world.id];
        return [world.id, probe?.ok === true ? probe.users : null];
      }),
    );
    ais = Object.fromEntries(
      placed.map((world) => {
        const probe = probes[world.id];
        return [world.id, probe?.ok === true ? probe.ais : null];
      }),
    );
    faces = seen;
  }
  return {
    ok: true,
    cards: worldCards({
      fleet,
      owners,
      communities: await communityAccounts(),
      inside,
      ais,
      faces,
      given: await namesGiven(),
      originOf: (domain) => worldOrigin(domain, runtimeEnv()),
    }),
    closed,
  };
}

/** Forget the kept answer: a world's setting changed, the next read asks again. */
export function forgetWorldIndex(): void {
  kept = null;
}

/** Every card, private ones too, or why there are none; kept 30 s. Never throws. */
async function loadAll(now: number): Promise<Index> {
  const from = COMMUNITIES;
  if (kept !== null && kept.from === from && now - kept.at < TTL_MS) return kept.index;
  let index: Index;
  try {
    index = await read();
  } catch {
    index = { ok: false };
  }
  kept = { at: now, from, index };
  return index;
}

/** The public index: every card but the private ones; kept 30 s. Never throws. */
export async function loadWorldIndex(
  now: number = Date.now(),
): Promise<{ readonly ok: true; readonly cards: readonly WorldCard[] } | { readonly ok: false }> {
  const index = await loadAll(now);
  return index.ok
    ? { ok: true, cards: index.cards.filter((card) => card.private !== true) }
    : index;
}

/** Of the closed worlds, those `asker` may see: the house all of them, a member those of their community. */
async function openTo(
  closed: ReadonlySet<string>,
  asker: Asker | null,
): Promise<ReadonlySet<string>> {
  if (closed.size === 0 || asker === null) return new Set();
  if (asker.house) return closed;
  const rules = await worldRules();
  const till = desk();
  const seen = await Promise.all(
    [...closed].map(async (id) => (maySee(await sightOf(till, id, asker, rules)) ? id : null)),
  );
  return new Set(seen.filter((id): id is string => id !== null));
}

/**
 * The index as `asker` sees it: the public cards and the private ones of their
 * communities (all of them for the house). `hidden` is every world this asker
 * may not be shown — with no index, every world a community names. `personal`
 * says the answer differs by who looks, so no shared cache keeps it.
 */
export async function loadWorldIndexFor(
  asker: Asker | null,
  now: number = Date.now(),
): Promise<
  ({ readonly ok: true; readonly cards: readonly WorldCard[] } | { readonly ok: false }) & {
    readonly personal: boolean;
    readonly hidden: ReadonlySet<string>;
  }
> {
  const index = await loadAll(now);
  if (!index.ok) {
    return { ok: false, personal: false, hidden: new Set((await published()).named) };
  }
  const open = await openTo(index.closed, asker);
  const hidden = new Set([...index.closed].filter((id) => !open.has(id)));
  return {
    ok: true,
    cards: index.cards.filter((card) => !hidden.has(card.id)),
    personal: index.closed.size > 0,
    hidden,
  };
}

/** A world `asker` may not see — private and not theirs, or nothing can be read about it. */
export async function hiddenFrom(worldId: string, asker: Asker | null): Promise<boolean> {
  return !maySee(await sightOf(desk(), worldId, asker, await worldRules()));
}
