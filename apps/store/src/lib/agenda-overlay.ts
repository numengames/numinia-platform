/**
 * «Tu agenda», the voluntary overlay: a person may lay the public encounters of
 * the communities they choose over their own confirmed ones. None by default.
 * The choice lives in the page's address alone: nothing is stored in the
 * browser or on a server. Only ids of published communities pass; anything
 * else is dropped. An overlaid encounter is never an RSVP: it is not in `ids`,
 * not counted, not in the past fold.
 */

import { byStart, type Ritual } from './communities';
import { isPast } from './agenda';

/** The form field that carries the chosen communities. */
export const OVERLAY_PARAM = 'communities';

/** A reasonable bound on what one request may ask, before any matching. */
const MAX_TOKENS = 200;

/**
 * The chosen community ids of some submitted values: repeated or
 * comma-separated, kept only when they name a published community, once each,
 * in the register's order (so the same choice is always the same list).
 */
export function readOverlay(
  values: readonly string[],
  publicIds: readonly string[],
): readonly string[] {
  const asked = new Set(
    values
      .flatMap((value) => value.split(','))
      .slice(0, MAX_TOKENS)
      .map((token) => token.trim()),
  );
  return [...new Set(publicIds)].filter((id) => asked.has(id));
}

/** The agenda's address with this choice; with none, the plain one. Ids only, each encoded. */
export function overlayHref(path: string, chosen: readonly string[]): string {
  return chosen.length === 0
    ? path
    : `${path}?${chosen.map((id) => `${OVERLAY_PARAM}=${encodeURIComponent(id)}`).join('&')}`;
}

/**
 * The encounters to lay over the agenda: upcoming, of a chosen community that
 * is published, not already one of the person's confirmed ones, once each,
 * soonest first.
 */
export function overlayRituals(
  chosen: readonly string[],
  publicIds: readonly string[],
  rituals: readonly Ritual[],
  confirmedIds: readonly string[],
  now: Date,
): readonly Ritual[] {
  const wanted = new Set(chosen.filter((id) => publicIds.includes(id)));
  const confirmed = new Set(confirmedIds);
  const seen = new Set<string>();
  return rituals
    .filter((ritual) => {
      if (!wanted.has(ritual.community) || confirmed.has(ritual.id) || seen.has(ritual.id)) {
        return false;
      }
      if (isPast(ritual, now)) return false;
      seen.add(ritual.id);
      return true;
    })
    .sort(byStart);
}

/** The confirmed encounters and the overlaid ones as one calendar, no id twice, by start. */
export function overlaid(mine: readonly Ritual[], over: readonly Ritual[]): readonly Ritual[] {
  const seen = new Set<string>();
  return [...mine, ...over]
    .filter((ritual) => {
      if (seen.has(ritual.id)) return false;
      seen.add(ritual.id);
      return true;
    })
    .sort(byStart);
}

/** How many upcoming public encounters each published community has (what the picker says beside it). */
export function upcomingCounts(
  publicIds: readonly string[],
  rituals: readonly Ritual[],
  now: Date,
): Readonly<Record<string, number>> {
  const coming = new Map(
    rituals.filter((ritual) => !isPast(ritual, now)).map((ritual) => [ritual.id, ritual.community]),
  );
  const communities = [...coming.values()];
  return Object.fromEntries(
    publicIds.map((id) => [id, communities.filter((community) => community === id).length]),
  );
}
