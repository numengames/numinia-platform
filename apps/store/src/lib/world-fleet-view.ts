/**
 * The Oracle's way from the public list of worlds to the worlds room: the
 * address that opens the whole fleet and the state and visibility a fleet row
 * is filtered by. The rows themselves come only from the gated
 * /api/admin/worlds.
 */

/** The worlds room: the whole fleet, and where a world is created. */
export const FLEET_ROOM = '/lap/admin/worlds/';

export const FLEET_FILTERS = ['fleet:published', 'fleet:off', 'fleet:private'] as const;
export type FleetFilter = (typeof FLEET_FILTERS)[number];

/** The room in a locale; `extra` narrows it or opens something in it. */
export function fleetHref(room: string, extra: Readonly<Record<string, string>> = {}): string {
  const query = new URLSearchParams(extra).toString();
  return query === '' ? room : `${room}?${query}`;
}

/**
 * The filter tokens of one fleet row. `home` is undefined while the placements
 * are unknown: then nothing is said about privacy or community.
 */
export function fleetTokens(row: {
  readonly stopped: boolean;
  /** `null`: nobody placed it, so it is Numen Games' and private (lib/world-owner.ts). */
  readonly home: { readonly listed: boolean; readonly private: boolean } | null | undefined;
}): FleetFilter[] {
  const tokens: FleetFilter[] = [];
  if (row.stopped) tokens.push('fleet:off');
  if (row.home === null || row.home?.private) tokens.push('fleet:private');
  if (row.home?.listed && !row.home.private) tokens.push('fleet:published');
  return tokens;
}
