/**
 * «Mundos» of a community (/communities/<id>/mundos/, 2026-12-04): a community has ONE
 * world, its own, and its page shows that world and no other. Which world is whose is
 * Pablo's call, so it is read from one place only, in this order:
 *
 *   1. the register's `sede.world` (a community with a home in the fleet);
 *   2. the founder's, which is the city's plaza (its commons);
 *   3. the proposals below — worlds whose id is the community's own name, written by hand
 *      and waiting for Pablo to confirm or correct them;
 *   4. none: the page says «Por abrir», it never borrows another community's world.
 *
 * Never the till's placements (`homeOf`): those say where a world is held, not whose face
 * it is — the house holds several for itself, and a community's panel lists what it holds.
 * Pure: the page hands in what it read.
 */

import { AGORA_PLAZA } from '@numinia/domain';
import { readableWorldName, type WorldCard } from './world-index';

/**
 * Worlds proposed for communities whose register file names no home yet: the fleet's world
 * carries the community's own name. A proposal, not a decision; one line per community.
 */
export const PROPOSED_WORLDS: Readonly<Record<string, string>> = {
  'active-inference': 'active-inference-symposium',
};

/** The part of a community its world is read from (a register community is one). */
export interface WorldlyCommunity {
  readonly id: string;
  readonly name: string;
  readonly state: 'founder' | 'opened';
  readonly sede?: { readonly world?: string | undefined } | undefined;
  readonly image?: { readonly src: string } | undefined;
}

/** The fleet id of the community's one world, or null while it has none. */
export function worldIdOf(community: WorldlyCommunity): string | null {
  if (community.sede?.world !== undefined) return community.sede.world;
  if (community.state === 'founder') return AGORA_PLAZA.id;
  const proposed = Object.hasOwn(PROPOSED_WORLDS, community.id)
    ? PROPOSED_WORLDS[community.id]
    : undefined;
  return proposed ?? null;
}

/**
 * The card of the community's one world, or null when the community has none yet.
 *
 * `listed` is the index of worlds' cards: the one for that world (state, people inside, its
 * own picture) is worn as the index draws it, but under THIS community — the register says
 * whose it is, whatever the till holds it under. A world the index does not list (or an
 * index that could not be read) is still the community's: its card says only what the
 * register says — no state, nobody counted, no invented picture — and enters at the home's
 * address when the register gives one.
 */
export function communityWorldCard(
  community: WorldlyCommunity,
  listed: readonly WorldCard[],
  sedeHref: string | null = null,
): WorldCard | null {
  const id = worldIdOf(community);
  if (id === null) return null;
  const owner = { id: community.id, name: community.name };
  const city = community.state === 'founder';
  const card = listed.find((candidate) => candidate.id === id);
  if (card !== undefined) return { ...card, community: owner, city };
  return {
    id,
    name: readableWorldName(id),
    state: null,
    inside: null,
    ais: null,
    cover: community.image?.src ?? null,
    url: sedeHref,
    community: owner,
    city,
  };
}
