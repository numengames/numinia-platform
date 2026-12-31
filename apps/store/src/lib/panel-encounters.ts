/**
 * Both panel views use the same public communities and their current
 * events. Send the islands display rows, not the register or raw till rows.
 *
 * And the lists of the panel's «Encuentros» (v3, carril 5): every encounter
 * of the organization's community, upcoming and held, as its page already
 * shows them — made the same way, for components/panel/PanelGatherings.astro.
 */

import {
  held,
  pick,
  published,
  ritualEndMs,
  ritualStartMs,
  ritualsOf,
  upcoming,
  whenShort,
  yearOf,
  type Community,
  type Ritual,
} from './communities';
import type { EncounterMap } from './panel-summary';

type AccountsOf = (communityId: string) => readonly string[];

function accountsFor(community: Community, accountsOf: AccountsOf): readonly string[] {
  const accounts = accountsOf(community.id);
  return community.team === undefined ? accounts : [community.team, ...accounts];
}

/**
 * The map for one locale: titles in its language, links from `hrefOf`, and
 * only encounters not over at `now`, `limit` per organization so the island
 * can skip one that ends before it mounts.
 */
export function encounterMap(
  communities: readonly Community[],
  rituals: readonly Ritual[],
  locale: string,
  hrefOf: (id: string) => string,
  now: Date,
  limit = 3,
  accountsOf: AccountsOf = () => [],
): EncounterMap {
  const map: Record<string, EncounterMap[string]> = {};
  for (const community of published(communities)) {
    const ahead = upcoming(ritualsOf(community.id, rituals))
      .filter((ritual) => ritualEndMs(ritual) > now.getTime())
      .slice(0, limit)
      .map((ritual) => ({
        title: pick(ritual.title, locale),
        href: hrefOf(ritual.id),
        startsAt: new Date(ritualStartMs(ritual)).toISOString(),
        endsAt: new Date(ritualEndMs(ritual)).toISOString(),
      }));
    if (ahead.length > 0) {
      for (const account of accountsFor(community, accountsOf)) map[account] = ahead;
    }
  }
  return map;
}

/** One encounter as the panel's «Encuentros» lists it: words already in the page's language. */
export interface GatheringRow {
  readonly id: string;
  readonly title: string;
  readonly href: string;
  /** The community page's own short date (lib/communities.ts `whenShort`). */
  readonly when: string;
  readonly year: number;
  readonly where: string;
}

/** An organization's community and its encounters, upcoming nearest first, held latest first. */
export interface Gatherings {
  readonly community: {
    readonly id: string;
    readonly name: string;
    readonly href: string;
    /** Its calendar to subscribe to (the feed has no locale). */
    readonly calendar: string;
  };
  readonly upcoming: readonly GatheringRow[];
  readonly held: readonly GatheringRow[];
}

/** Per till account, the community it is the organization of. */
export type GatheringsMap = Readonly<Record<string, Gatherings>>;

type GatheringHrefs = {
  readonly ritual: (id: string) => string;
  readonly community: (id: string) => string;
};

/** One community's lists for one locale: upcoming and held, as its own calendar splits them. */
export function gatheringsOf(
  community: Community,
  rituals: readonly Ritual[],
  locale: string,
  hrefs: GatheringHrefs,
): Gatherings {
  const row = (ritual: Ritual): GatheringRow => ({
    id: ritual.id,
    title: pick(ritual.title, locale),
    href: hrefs.ritual(ritual.id),
    when: whenShort(ritual, locale),
    year: yearOf(ritual),
    where: pick(ritual.where, locale),
  });
  const own = ritualsOf(community.id, rituals);
  return {
    community: {
      id: community.id,
      name: community.name,
      href: hrefs.community(community.id),
      calendar: `/communities/${community.id}/calendar.ics`,
    },
    upcoming: upcoming(own).map(row),
    held: held(own).map(row),
  };
}

/**
 * The lists for one locale. Every published community is reached by the
 * account in its `team:` and by the ones `accountsOf` names (the account the
 * house opens for it on first use, lib/community-teams.ts), so a community
 * opened either way finds its encounters. Its upcoming and held are split
 * by the file's `status`, as its own page splits them.
 */
export function gatheringsMap(
  communities: readonly Community[],
  rituals: readonly Ritual[],
  locale: string,
  hrefs: GatheringHrefs,
  accountsOf: AccountsOf,
): GatheringsMap {
  const map: Record<string, Gatherings> = {};
  for (const community of published(communities)) {
    const entry = gatheringsOf(community, rituals, locale, hrefs);
    for (const account of accountsFor(community, accountsOf)) map[account] = entry;
  }
  return map;
}
