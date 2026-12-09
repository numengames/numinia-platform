/**
 * The city's search, the part the server runs: what can be found (one entry per thing,
 * of a kind). How a query matches it and in which order the answers come is
 * lib/search-core.ts, which the dialog's script imports alone and this file re-exports.
 *
 * Modular by kind: a new kind of thing (people, the archive…) is one more
 * value in SEARCH_KINDS and one more source in `searchEntries`; the dialog
 * groups whatever kinds it is given and needs no change.
 */

import { pick, type Community, type Ritual } from './communities';
import type { SearchEntry } from './search-core';

export * from './search-core';

/** A world as the search needs it (the index's card carries more). */
export interface SearchWorld {
  readonly id: string;
  readonly name: string;
  readonly community: { readonly name: string };
}

/** A page of the site as the search needs it (the menu's item carries more). */
export interface SearchPage {
  readonly label: string;
  readonly path: string;
}

export interface SearchSources {
  readonly communities: readonly Community[];
  readonly encounters: readonly Ritual[];
  readonly worlds: readonly SearchWorld[];
  readonly pages: readonly SearchPage[];
}

/** Everything the search can find, for one locale. */
export function searchEntries(sources: SearchSources, locale: string): readonly SearchEntry[] {
  const names = new Map(sources.communities.map((community) => [community.id, community.name]));
  return [
    ...sources.communities.map((community) => ({
      kind: 'community' as const,
      title: community.name,
      sub: pick(community.kind, locale),
      path: `/communities/${community.id}/`,
    })),
    ...sources.encounters.map((ritual) => ({
      kind: 'encounter' as const,
      title: pick(ritual.title, locale),
      sub: [names.get(ritual.community), ritual.start.slice(0, 10)].filter(Boolean).join(' · '),
      path: `/rituals/${ritual.id}/`,
    })),
    ...sources.worlds.map((world) => ({
      kind: 'world' as const,
      title: world.name,
      sub: world.community.name,
      path: `/mundos/${world.id}/`,
    })),
    ...sources.pages.map((page) => ({
      kind: 'page' as const,
      title: page.label,
      sub: '',
      path: page.path,
    })),
  ];
}
