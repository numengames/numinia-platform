/**
 * «Mundos» of a community (/communities/<id>/mundos/, 2026-12-04): a community has its
 * own world first — its home — and, when the register lists them, its other worlds after it
 * (`worlds`, `otherWorldCards`); its page shows those and no other. Which world is the home
 * is Pablo's call, so it is read from one place only, in this order:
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
import { worldPageStatus } from './mundos';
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

/** One of a community's other worlds (the register's `worlds`), as the page hands it in. */
export interface OtherWorld {
  /** Its fleet id. */
  readonly world: string;
  /** Its name, already in the page's language; unset, read from the id. */
  readonly name?: string | undefined;
  /** Where it is entered when the index does not list it (as this install serves it). */
  readonly href: string | null;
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
 * Whose a world is, by the register alone: the community whose home it is (as `worldIdOf`
 * reads it), else the first whose other worlds (`worlds`) name it; null when none does. A
 * world's page sits under that community (Pablo, 2026-12-04: from Numen Games › Mundos into
 * its portfolio, Numen Games stays lit).
 */
export function worldOwnerOf(
  communities: readonly (WorldlyCommunity & {
    readonly worlds?: readonly { readonly world?: string | undefined }[] | undefined;
  })[],
  worldId: string,
): string | null {
  const home = communities.find((community) => worldIdOf(community) === worldId);
  if (home !== undefined) return home.id;
  const other = communities.find((community) =>
    (community.worlds ?? []).some((entry) => entry.world === worldId),
  );
  return other?.id ?? null;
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

/**
 * Marks the cards whose world has no page of its own (`page: false`): the ones the
 * index does not list and the fleet does not have, by the page's own rule
 * (`worldPageStatus`). The fleet is read once, and only if the index leaves a card out.
 */
export async function markPagelessWorlds(
  cards: readonly WorldCard[],
  listed: readonly WorldCard[],
  fleetIds: () => Promise<ReadonlySet<string>>,
): Promise<readonly WorldCard[]> {
  let read: Promise<ReadonlySet<string>> | undefined;
  const once = () => (read ??= fleetIds());
  return Promise.all(
    cards.map(async (card) => {
      if (listed.some((entry) => entry.id === card.id)) return card;
      return (await worldPageStatus(card.id, once)) === 404 ? { ...card, page: false } : card;
    }),
  );
}

/**
 * The cards of the community's other worlds (the register's `worlds`), after its home and in
 * the file's order (Pablo, 2026-12-04: a community may have several — Active Inference has
 * three). Each is worn as the index draws it when listed, under THIS community; otherwise it
 * says only what the register says, like the home's card. A world already shown (its home)
 * is not repeated.
 */
export function otherWorldCards(
  community: WorldlyCommunity,
  others: readonly OtherWorld[],
  listed: readonly WorldCard[],
): readonly WorldCard[] {
  const owner = { id: community.id, name: community.name };
  const home = worldIdOf(community);
  const seen = new Set<string>(home === null ? [] : [home]);
  const cards: WorldCard[] = [];
  for (const other of others) {
    if (seen.has(other.world)) continue;
    seen.add(other.world);
    const card = listed.find((candidate) => candidate.id === other.world);
    cards.push(
      card !== undefined
        ? { ...card, community: owner, city: false }
        : {
            id: other.world,
            name: other.name ?? readableWorldName(other.world),
            state: null,
            inside: null,
            ais: null,
            cover: null,
            url: other.href,
            community: owner,
            city: false,
          },
    );
  }
  return cards;
}
