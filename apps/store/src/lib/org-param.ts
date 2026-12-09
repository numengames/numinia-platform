/**
 * The organization an address names (`?org=<account id>`) and the letters of
 * its avatar: the two things the chrome's strip and menu read on every page,
 * kept apart from lib/panel.ts so that a page that is not the panel does not
 * pay for the panel's whole table. lib/panel.ts re-exports them.
 *
 * Pure: no fetch, no env, no zod, no DOM.
 */

/** The address names the organization here. */
export const ORG_PARAM = 'org';

/** What an account id looks like (`acc_t_…`): anything else in the address is not one. */
const ORG_SHAPE = /^[A-Za-z0-9_-]{1,64}$/;

/** The organization the address (`location.search`) names, or null. */
export function orgFromSearch(search: string): string | null {
  const value = new URLSearchParams(search).get(ORG_PARAM);
  return value !== null && ORG_SHAPE.test(value) ? value : null;
}

/** The letters of an organization's avatar: the first of its first two words, or two of one word. */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/u).filter((word) => word !== '');
  const letters =
    words.length > 1
      ? words.slice(0, 2).map((word) => Array.from(word)[0])
      : Array.from(words.join('')).slice(0, 2);
  return letters.join('').toUpperCase();
}
