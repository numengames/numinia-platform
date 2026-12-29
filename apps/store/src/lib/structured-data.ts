/**
 * schema.org data for the pages of the register (IA-4): an Organization for
 * each community and an Event for each encounter, written from the register
 * (lib/communities.ts) and never by hand, so a page and its data cannot drift.
 *
 * The block is data, not a script a browser runs: `<script type="application/ld+json">`
 * is outside `script-src` (lib/csp-inline.ts skips every non-executable type), so
 * it needs no hash and no `unsafe-inline`.
 *
 * Pure: no fetch, no env, no DOM.
 */

import type { SupportedLocale } from '@numinia/domain';
import { languagePath } from './languages';
import {
  PLACES,
  pick,
  ritualStartMs,
  type Community,
  type PlaceId,
  type Ritual,
  type RitualMode,
} from './communities';

/** A JSON-LD node: plain JSON, its shape fixed by the functions below. */
export type JsonLd = Readonly<Record<string, unknown>>;

export interface LdOptions {
  /** The site's origin, with or without a trailing slash. */
  readonly site: string;
  readonly locale: SupportedLocale;
}

const CONTEXT = 'https://schema.org';

/** The places that name no building: an Organization has no `location` for them. */
const NOT_A_PLACE: readonly PlaceId[] = ['online', 'tba', 'home'];

const ATTENDANCE: Record<RitualMode, string> = {
  'in-person': 'https://schema.org/OfflineEventAttendanceMode',
  online: 'https://schema.org/OnlineEventAttendanceMode',
  mixed: 'https://schema.org/MixedEventAttendanceMode',
};

function origin(site: string): string {
  return site.replace(/\/$/, '');
}

/** A file the register names under /images/ (parseCommunity and parseRitual guarantee it), as an absolute address. */
function absolute(site: string, address: string): string {
  return `${origin(site)}${address}`;
}

function pageOf(options: LdOptions, path: string): string {
  return `${origin(options.site)}${languagePath(options.locale, path)}`;
}

function communityUrl(community: Community, options: LdOptions): string {
  return pageOf(options, `/communities/${community.id}/`);
}

/** A timed encounter's instant in UTC, seconds precision; a whole-day one stays a date. */
function instant(ritual: Ritual, which: 'start' | 'end'): string {
  if (ritual.allDay) return ritual[which];
  const ms = which === 'start' ? ritualStartMs(ritual) : Date.parse(ritual.end);
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** The Organization of a community: name, url, logo, where it is, and where else it lives online. */
export function communityLd(community: Community, options: LdOptions): JsonLd {
  const where = community.places
    .filter((id) => !NOT_A_PLACE.includes(id))
    .map((id) => {
      const name = pick(PLACES[id], options.locale);
      return { '@type': 'Place', name, address: name };
    });
  return {
    '@context': CONTEXT,
    '@type': 'Organization',
    name: community.name,
    url: communityUrl(community, options),
    ...(community.logo === undefined ? {} : { logo: absolute(options.site, community.logo) }),
    description: pick(community.summary, options.locale),
    ...(where.length === 0 ? {} : { location: where }),
    ...(community.links.length === 0 ? {} : { sameAs: community.links.map((link) => link.href) }),
  };
}

/** The Event of an encounter, organised by its community. */
export function eventLd(
  ritual: Ritual,
  community: Community,
  options: LdOptions,
  cancelled: boolean,
): JsonLd {
  const url = pageOf(options, `/rituals/${ritual.id}/`);
  const where = pick(ritual.where, options.locale);
  const place = { '@type': 'Place', name: where, address: where };
  const virtual = { '@type': 'VirtualLocation', url };
  const location =
    ritual.mode === 'online' ? virtual : ritual.mode === 'mixed' ? [place, virtual] : place;
  const note = ritual.note === undefined ? '' : ` · ${pick(ritual.note, options.locale)}`;
  return {
    '@context': CONTEXT,
    '@type': 'Event',
    name: pick(ritual.title, options.locale),
    url,
    description: `${where}${note}`,
    startDate: instant(ritual, 'start'),
    endDate: instant(ritual, 'end'),
    eventStatus: cancelled
      ? 'https://schema.org/EventCancelled'
      : 'https://schema.org/EventScheduled',
    ...(ritual.mode === undefined ? {} : { eventAttendanceMode: ATTENDANCE[ritual.mode] }),
    location,
    organizer: {
      '@type': 'Organization',
      name: community.name,
      url: communityUrl(community, options),
    },
    ...(ritual.image === undefined ? {} : { image: absolute(options.site, ritual.image.src) }),
  };
}

const ESCAPES: Readonly<Record<string, string>> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/**
 * The JSON to put inside the script element: the characters that could close
 * the element, open a comment or end a line in a script are written as escapes,
 * so a title can never leave the block.
 */
export function ldScript(data: JsonLd): string {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (char) => ESCAPES[char]!);
}
