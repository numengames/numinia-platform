/**
 * THE registry of the places that have their own volumetric hologram in the
 * section head (chrome/HoloComunidad.astro, chrome/SectionHeader.astro). The ids
 * are written once, here; the figure of each is the typed record in
 * holo-comunidad.ts (a missing or extra figure does not compile) and the head
 * asks `isHoloSeccion`, it keeps no list of its own.
 *
 *  · city (CITY_ITEMS, lib/app-nav.ts): communities, encounters, worlds. «now» is the
 *    front page and never a list head; «bazaar» is hidden (BAZAAR_VISIBLE) and keeps the glyph.
 *  · house (lib/place-menu.ts): house-lab, house-bazaar, house-prices, house-servers,
 *    house-census, house-settings.
 *  · a community's and an account's menu (lib/place-menu.ts): cover, members, agents,
 *    settings, software, hardware, keys, plans, pets, vehicles, archive, terms, summary, balance.
 *  · the game places (lib/place-menu.ts): videogame, how («How it works», the menu's help line) and
 *    codex (the role-playing book).
 *
 * Pure: no DOM, safe to import from a component's frontmatter.
 */
export const HOLO_SECCIONES = [
  'communities',
  'encounters',
  'worlds',
  'house-lab',
  'house-bazaar',
  'house-prices',
  'house-servers',
  'house-census',
  'house-settings',
  'cover',
  'members',
  'agents',
  'settings',
  'software',
  'hardware',
  'keys',
  'plans',
  'pets',
  'vehicles',
  'archive',
  'terms',
  'summary',
  'balance',
  'videogame',
  'how',
  'codex',
] as const;

export type HoloSeccion = (typeof HOLO_SECCIONES)[number];

export function isHoloSeccion(id: string | undefined): id is HoloSeccion {
  return (HOLO_SECCIONES as readonly string[]).includes(id ?? '');
}

/** Heads without a room of their own: the figure each one borrows. */
const BY_PLACE: Readonly<Record<string, HoloSeccion>> = {
  now: 'cover',
  stats: 'summary',
  legal: 'terms',
  updates: 'archive',
  back: 'how',
  bazaar: 'house-bazaar',
  adventures: 'videogame',
};
/** The figure of anything else, by the icon it carries. */
const BY_ICON: Readonly<Record<string, HoloSeccion>> = {
  'users-three': 'communities',
  user: 'members',
  'calendar-blank': 'encounters',
  planet: 'worlds',
  storefront: 'house-bazaar',
  cube: 'house-bazaar',
  robot: 'agents',
  monitor: 'house-servers',
  flask: 'house-lab',
  archive: 'archive',
  'book-open': 'codex',
  compass: 'how',
  coins: 'house-prices',
  scroll: 'terms',
};

/** The hologram every head draws: its place's own, else its icon's, else the cover's door. Never a flat glyph. */
export function holoFor(id: string | undefined, icon: string): HoloSeccion {
  return isHoloSeccion(id) ? id : (BY_PLACE[id ?? ''] ?? BY_ICON[icon] ?? 'cover');
}
