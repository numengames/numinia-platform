/**
 * What the cover, the cards and the menu of a community hold (2026-12-04):
 * the one place the store's server, its editors' `maxLength` and its counters
 * read the numbers from. The till has the same ones (apps/till
 * src/lib/community-cards.ts); a test on each side pins them.
 *
 * The longest value in the register today: name 36, kind 37, does 108,
 * summary 318, link label 29 — each under its limit, so no community is left
 * unsaveable.
 */

export const COMMUNITY_LIMITS = {
  name: 45,
  kind: 40,
  does: 110,
  summary: 600,
  linkLabel: 30,
  linkHref: 300,
  links: 8,
  places: 8,
} as const;

/** The share of a limit, from the end, in which a counter turns to the warning colour. */
export const COUNTER_WARN_SHARE = 0.1;

/** What a counter beside a field says: «23/45», and whether the field is in its last tenth. */
export interface CounterState {
  readonly text: string;
  readonly warn: boolean;
}

/** The counter of a field holding `length` characters of at most `max`. */
export function counterOf(length: number, max: number): CounterState {
  return {
    text: `${length}/${max}`,
    warn: length >= max - Math.floor(max * COUNTER_WARN_SHARE),
  };
}
