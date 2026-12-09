/**
 * The Seasons page offers every season as a tab (Session Zero first: the
 * entrance), and the chosen one lives in the address so it can be linked:
 * /lap/seasons/?season=season-001. A hash (#season-001) is read too, so a
 * link that only names the panel still lands on it. No IO, no domain import:
 * the page's script bundles this, and ids arrive from the page.
 */

/** The query key that names the season. */
export const SEASON_PARAM = 'season';

/**
 * The season an address asks for. `search` is `location.search`, `hash` is
 * `location.hash`, `ids` the seasons on offer (the first is the fallback: the
 * entrance). The query wins over the hash; an unknown id falls back to the
 * entrance, never to an error page.
 */
export function activeSeasonId(search: string, hash: string, ids: readonly string[]): string {
  const fromQuery = new URLSearchParams(search).get(SEASON_PARAM);
  if (fromQuery !== null && ids.includes(fromQuery)) return fromQuery;
  const fromHash = hash.replace(/^#/, '');
  if (ids.includes(fromHash)) return fromHash;
  return ids[0] ?? '';
}

/** The path (with query) that opens a season's tab, for links and for the address bar. */
export function seasonTabHref(path: string, seasonId: string): string {
  return `${path}?${SEASON_PARAM}=${encodeURIComponent(seasonId)}`;
}
