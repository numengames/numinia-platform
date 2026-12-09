/**
 * «Mundos» of a community (/communities/<id>/mundos/): the worlds the register says are its
 * own — its home first, then the others in the order the file lists them — and no other.
 * Which world is whose is Pablo's call (2026-12-04), so it is read from one place only:
 *
 *   1. the home is the register's `sede.world` (a community with a live home in the fleet),
 *      else the first of its `worlds`, else, for the founder, the city's plaza;
 *   2. its other worlds are the rest of `worlds`.
 *
 * Never the till's placements: those say where a world is held, not whose face it is.
 *
 * What a visitor sees of each world is what the fleet says, never what the register wishes:
 * a world the city's index lists is worn as the index draws it (state, people inside, its own
 * picture) but under THIS community; a world with a live address in the register (`sede.href`)
 * enters there; any other is «Por abrir» — named, with no address and no link, however the
 * register spells it. So a world that is only planned, or runs on somebody's machine, never
 * sends a visitor to an address that does not answer. Pure: the page hands in what it read.
 */

import { AGORA_PLAZA } from '@numinia/domain';
import type { Localized } from './communities';
import { readableWorldName, type WorldCard } from './world-index';

/** The part of a community its worlds are read from (a register community is one). */
export interface WorldlyCommunity {
  readonly id: string;
  readonly name: string;
  readonly state: 'founder' | 'opened';
  readonly sede?:
    | {
        readonly href: string;
        readonly world?: string | undefined;
        readonly name?: Localized | undefined;
      }
    | undefined;
  readonly worlds: readonly { readonly world: string; readonly name?: Localized | undefined }[];
  readonly image?: { readonly src: string } | undefined;
}

/** A world the visitor can open: the index's card, worn under this community. */
export interface OpenWorld {
  readonly kind: 'open';
  readonly card: WorldCard;
}

/** A world the register names that nothing answers for yet: «Por abrir», with no way in. */
export interface PendingWorld {
  readonly kind: 'pending';
  readonly id: string;
  readonly name: string;
}

export type CommunityWorld = OpenWorld | PendingWorld;

/** The fleet id of the community's home, or null while it has none. */
export function homeWorldOf(community: WorldlyCommunity): string | null {
  if (community.sede?.world !== undefined) return community.sede.world;
  const first = community.worlds[0];
  if (first !== undefined) return first.world;
  return community.state === 'founder' ? AGORA_PLAZA.id : null;
}

/** Whose a world is, by the register: the community that lists it as its home or among its worlds. */
export function worldOwnerOf(
  communities: readonly WorldlyCommunity[],
  worldId: string,
): string | null {
  const home = communities.find((community) => homeWorldOf(community) === worldId);
  if (home !== undefined) return home.id;
  const listed = communities.find((community) =>
    community.worlds.some((entry) => entry.world === worldId),
  );
  return listed === undefined ? null : listed.id;
}

/**
 * The community's worlds, home first and then in the file's order. `listed` is the index of
 * worlds' cards; `localize` says a name in the page's language.
 */
export function communityWorlds(
  community: WorldlyCommunity,
  listed: readonly WorldCard[],
  localize: (name: Localized) => string,
): readonly CommunityWorld[] {
  const owner = { id: community.id, name: community.name };
  const city = community.state === 'founder';
  const home = homeWorldOf(community);
  const ids = [...(home === null ? [] : [home]), ...community.worlds.map((entry) => entry.world)];
  const worlds: CommunityWorld[] = [];
  for (const id of new Set(ids)) {
    const card = listed.find((candidate) => candidate.id === id);
    if (card !== undefined) {
      worlds.push({ kind: 'open', card: { ...card, community: owner, city: city && id === home } });
      continue;
    }
    const named = community.worlds.find((entry) => entry.world === id)?.name;
    // A live address the register keeps for a world the index does not list (yet).
    const address =
      community.sede?.world === id
        ? community.sede.href
        : city && id === AGORA_PLAZA.id
          ? AGORA_PLAZA.worldUrl
          : null;
    const name =
      named !== undefined
        ? localize(named)
        : community.sede?.world === id && community.sede.name !== undefined
          ? localize(community.sede.name)
          : readableWorldName(id);
    if (address === null) {
      worlds.push({ kind: 'pending', id, name });
      continue;
    }
    worlds.push({
      kind: 'open',
      card: {
        id,
        name,
        state: null,
        inside: null,
        ais: null,
        cover: community.image?.src ?? null,
        url: address,
        community: owner,
        city: city && id === home,
      },
    });
  }
  return worlds;
}
