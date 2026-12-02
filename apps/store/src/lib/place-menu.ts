/**
 * One skeleton for every place (2026-12-01, local trial «esqueleto único»):
 * the strip says which place you are in — the city, you, a community, «+» —
 * and ONE menu beside it lists that place, always in the same order:
 *
 *   cover · who · when · where · the place's own · the foot
 *
 * Pure: a path in, the place and its menu out; PlaceMenu.astro only draws it.
 * A community has two faces of the same menu: its public pages and, for
 * whoever runs it, its management (the panel), reached from the foot and
 * left by the arrow at the top.
 */

import type { SupportedLocale } from '@numinia/domain';

export type PlaceKind = 'city' | 'you' | 'org' | 'create';
export type MenuGroup = 'main' | 'own' | 'game' | 'house' | 'foot';
export type MenuIcon =
  | 'broadcast'
  | 'users-three'
  | 'calendar-blank'
  | 'planet'
  | 'question'
  | 'info'
  | 'house'
  | 'bell'
  | 'user'
  | 'coins'
  | 'gear'
  | 'scroll'
  | 'book-open'
  | 'game-controller'
  | 'users'
  | 'shield-check'
  | 'robot'
  | 'buildings'
  | 'package'
  | 'calendar-plus'
  | 'sign-out'
  | 'chart-bar'
  | 'monitor';

/** The house's community: the team behind the city, and the Oracle's rooms. */
export const HOUSE_ID = 'numen-games';

export interface MenuItem {
  readonly id: string;
  /** Without the locale prefix; may carry a fragment. */
  readonly path: string;
  readonly icon: MenuIcon;
  readonly label: string;
  readonly group: MenuGroup;
  /** Shown only to these ranks (signage; the endpoint is the lock). */
  readonly ranks?: string;
  /** A management screen: its link keeps the organization (`?org=`). */
  readonly keepsOrg?: boolean;
}

export interface PlaceView {
  readonly kind: PlaceKind;
  /** The community's id on its public pages and the house's rooms; null in the panel (the address names an account). */
  readonly community: string | null;
  /** A community's management face. */
  readonly managing: boolean;
  readonly items: readonly MenuItem[];
  /** The id of the item the page is, or null (a detail page, a step). */
  readonly current: string | null;
  /** The screen's name for the breadcrumb when no item of the menu is the page. */
  readonly crumb?: string;
}

interface Words {
  readonly city: string;
  readonly you: string;
  readonly create: string;
  readonly community: string;
  readonly manage: string;
  readonly managing: string;
  readonly house: string;
  /** The same rooms, named from your own menu. */
  readonly platform: string;
  readonly game: string;
  readonly now: string;
  readonly communities: string;
  readonly encounters: string;
  readonly worlds: string;
  readonly how: string;
  readonly updates: string;
  readonly stats: string;
  readonly summary: string;
  readonly yourCommunities: string;
  readonly agenda: string;
  readonly yourWorlds: string;
  readonly notices: string;
  readonly character: string;
  readonly balance: string;
  readonly settings: string;
  readonly cover: string;
  readonly people: string;
  readonly terms: string;
  readonly rpg: string;
  readonly videogame: string;
  /** The search box's visible word; its full name stays in the shell's messages. */
  readonly search: string;
  readonly members: string;
  readonly roles: string;
  readonly venues: string;
  readonly agents: string;
  readonly census: string;
  readonly prices: string;
  readonly assets: string;
  readonly allCommunities: string;
  readonly servers: string;
  readonly allWorlds: string;
  readonly createWhat: string;
  readonly aCommunity: string;
  readonly anEncounter: string;
  readonly aWorld: string;
}

const ES: Words = {
  city: 'La ciudad',
  you: 'Tú',
  create: 'Crear',
  community: 'Comunidad',
  manage: 'Gestionar',
  managing: 'Gestionar',
  house: 'La casa · solo Oráculos',
  platform: 'La plataforma · solo Oráculos',
  game: 'El juego',
  now: 'Ahora',
  communities: 'Comunidades',
  encounters: 'Encuentros',
  worlds: 'Mundos',
  how: 'Cómo funciona',
  updates: 'Novedades',
  stats: 'La ciudad en cifras',
  summary: 'Resumen',
  yourCommunities: 'Tus comunidades',
  agenda: 'Tu agenda',
  yourWorlds: 'Tus mundos',
  notices: 'Avisos',
  character: 'Personaje',
  balance: 'Saldo',
  settings: 'Ajustes',
  cover: 'Portada',
  people: 'Gente',
  terms: 'Normas',
  rpg: 'Juego de rol',
  videogame: 'Videojuego',
  search: 'Buscar',
  members: 'Miembros',
  roles: 'Roles',
  venues: 'Mundos',
  agents: 'Agentes',
  census: 'Censo',
  prices: 'Precios',
  assets: 'Assets',
  allCommunities: 'Las comunidades',
  servers: 'Servidores',
  allWorlds: 'Los mundos',
  createWhat: 'Qué quieres crear',
  aCommunity: 'Una comunidad',
  anEncounter: 'Un encuentro',
  aWorld: 'Un mundo',
};

const EN: Words = {
  city: 'The city',
  you: 'You',
  create: 'Create',
  community: 'Community',
  manage: 'Manage',
  managing: 'Manage',
  house: 'The house · Oracles only',
  platform: 'The platform · Oracles only',
  game: 'The game',
  now: 'Now',
  communities: 'Communities',
  encounters: 'Encounters',
  worlds: 'Worlds',
  how: 'How it works',
  updates: 'Updates',
  stats: 'The city in figures',
  summary: 'Overview',
  yourCommunities: 'Your communities',
  agenda: 'Your agenda',
  yourWorlds: 'Your worlds',
  notices: 'Notices',
  character: 'Character',
  balance: 'Balance',
  settings: 'Settings',
  cover: 'Cover',
  people: 'People',
  terms: 'Rules',
  rpg: 'Role-playing game',
  videogame: 'Video game',
  search: 'Search',
  members: 'Members',
  roles: 'Roles',
  venues: 'Venues',
  agents: 'Agents',
  census: 'Census',
  prices: 'Prices',
  assets: 'Assets',
  allCommunities: 'Every community',
  servers: 'Servers',
  allWorlds: 'Every world',
  createWhat: 'What to create',
  aCommunity: 'A community',
  anEncounter: 'An encounter',
  aWorld: 'A world',
};

/** The trial speaks Spanish and English; the other locales read English until the words are settled. */
export function placeWords(locale: SupportedLocale): Words {
  return locale === 'es' ? ES : EN;
}

const item = (
  id: string,
  path: string,
  icon: MenuIcon,
  label: string,
  group: MenuGroup = 'main',
  extra: Partial<Pick<MenuItem, 'ranks' | 'keepsOrg'>> = {},
): MenuItem => ({ id, path, icon, label, group, ...extra });

/**
 * The city's menu, top to bottom (2026-12-02): what is going on in every
 * community, then the game. What is about the site itself (its updates, the
 * house that makes it) hangs from the footer's signature. One line per piece: add,
 * move or drop an entry and the menu, the lit item and the breadcrumb follow.
 */
function cityItems(w: Words): readonly MenuItem[] {
  return [
    item('now', '/', 'broadcast', w.now),
    item('communities', '/communities/', 'users-three', w.communities),
    item('encounters', '/calendar/', 'calendar-blank', w.encounters),
    item('worlds', '/mundos/', 'planet', w.worlds),
    item('codex', '/lap/codex/', 'book-open', w.rpg, 'game'),
    item('character', '/lap/character/', 'user', w.character, 'game'),
    // The video game: its season today; what comes of the game hangs here.
    item('videogame', '/lap/seasons/', 'game-controller', w.videogame, 'game'),
  ];
}

/**
 * The city's pages with no line in the menu (2026-12-02): the footer's signature opens them —
 * «Numen Games» the house's page, the version the updates. They keep the city's menu and their crumb.
 */
function quietShelves(w: Words): readonly MenuItem[] {
  return [
    item('updates', '/updates/', 'info', w.updates, 'foot'),
    // The city's figures: they count the whole city, so they are the city's, not yours.
    item('stats', '/lap/stats/', 'chart-bar', w.stats, 'foot'),
    item('house', `/communities/${HOUSE_ID}/`, 'buildings', 'Numen Games', 'foot'),
  ];
}

/** The city's pieces that live outside the four places: a page under one of them keeps the city's menu. */
function cityShelfOf(w: Words, path: string): MenuItem | undefined {
  return [...cityItems(w), ...quietShelves(w)].find(
    (entry) => entry.group !== 'main' && path.startsWith(entry.path),
  );
}

/**
 * Your own menu (2026-12-02): what is going on with you, then what is yours, and at the
 * foot the two rooms of the account — its money and its settings.
 */
function youItems(w: Words): readonly MenuItem[] {
  // The notices are the bell beside your name (the menu's head), not a line of the list;
  // the character is the role game's and hangs from the city's game group.
  return [
    item('summary', '/lap/', 'house', w.summary),
    item('your-communities', '/belong/', 'users-three', w.yourCommunities, 'own'),
    item('agenda', '/agenda/', 'calendar-blank', w.agenda, 'own'),
    item('your-worlds', '/mis-mundos/', 'planet', w.yourWorlds, 'own'),
    // The platform's own rooms, a step from an Oracle's own screen (each line names its ranks).
    ...houseItems(w),
    item('balance', '/saldo/', 'coins', w.balance, 'foot'),
    item('settings', '/lap/settings/', 'gear', w.settings, 'foot'),
  ];
}

/** The house's rooms: the fleet's machines and worlds, every community, the census, the prices, the assets. */
function houseItems(w: Words): readonly MenuItem[] {
  return [
    // The order the fleet is built in: a server, the worlds inside it.
    item('house-servers', '/lap/admin/servers/', 'monitor', w.servers, 'house', {
      ranks: 'oracle',
    }),
    item('house-worlds', '/lap/admin/worlds/', 'planet', w.allWorlds, 'house', { ranks: 'oracle' }),
    item('house-communities', '/lap/admin/communities/', 'users-three', w.allCommunities, 'house', {
      ranks: 'oracle',
    }),
    item('house-census', '/lap/admin/census/', 'users', w.census, 'house', {
      ranks: 'archon oracle',
    }),
    item('house-prices', '/lap/admin/prices/', 'coins', w.prices, 'house', { ranks: 'oracle' }),
    item('house-assets', '/lap/admin/assets/', 'package', w.assets, 'house', {
      ranks: 'archon oracle',
    }),
  ];
}

function communityItems(w: Words, id: string): readonly MenuItem[] {
  const home = `/communities/${id}/`;
  return [
    item('cover', home, 'house', w.cover),
    item('people', `${home}#gente`, 'users', w.people),
    item('encounters', `${home}#encuentros`, 'calendar-blank', w.encounters),
    item('worlds', `${home}#sede`, 'planet', w.worlds),
    item('terms', `${home}normas/`, 'scroll', w.terms, 'own'),
    item('manage', '/panel/', 'gear', w.manage, 'foot', { keepsOrg: true }),
  ];
}

/**
 * A community's management, seven lines (2026-12-02): the day's work first — its people, its
 * encounters, its worlds —, then its AIs and its money, and its settings at the foot. Its
 * roles and its record are settings (tabs of that screen); the old members' page is the people's.
 * The platform's rooms are not a community's: they hang from an Oracle's own menu.
 */
function manageItems(w: Words): readonly MenuItem[] {
  const org = { keepsOrg: true };
  return [
    item('summary', '/panel/', 'house', w.summary, 'main', org),
    item('people', '/panel/gente/', 'users-three', w.people, 'main', org),
    item('encounters', '/panel/encuentros/', 'calendar-blank', w.encounters, 'main', org),
    item('venues', '/panel/sedes/', 'planet', w.venues, 'main', org),
    item('agents', '/panel/agentes/', 'robot', w.agents, 'own', org),
    item('balance', '/panel/saldo/', 'coins', w.balance, 'own', org),
    item('settings', '/panel/ajustes/', 'gear', w.settings, 'foot', org),
  ];
}

/** The management's pages with no line of their own: the line they are lit under. */
const MANAGE_UNDER: Readonly<Record<string, string>> = {
  '/panel/miembros/': 'people',
  '/panel/roles/': 'settings',
};

function createItems(w: Words): readonly MenuItem[] {
  return [
    item('what', '/crear/', 'house', w.createWhat),
    item('community', '/how-it-works/#open', 'users-three', w.aCommunity),
    item('encounter', '/crear/encuentro/', 'calendar-plus', w.anEncounter),
    item('world', '/lap/admin/worlds/', 'planet', w.aWorld),
  ];
}

/** What is yours beyond the menu's own pages: the game's quiet rooms and the balance's inner pages. */
const YOURS = ['/lap/', '/belong/', '/agenda/', '/mis-mundos/', '/notifications/', '/saldo/'];

const COMMUNITY_PAGE = /^\/communities\/([a-z0-9][a-z0-9-]*)\//;

/** The item of a list the page is: its own address, else the longest one the page sits under. */
function currentOf(items: readonly MenuItem[], path: string): string | null {
  const plain = items.filter((entry) => !entry.path.includes('#'));
  const exact = plain.find((entry) => entry.path === path);
  if (exact) return exact.id;
  const under = plain
    .filter((entry) => entry.path !== '/' && entry.path.length > 1 && path.startsWith(entry.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return under?.id ?? null;
}

/** The place a page belongs to and that place's menu. `path` comes without the locale prefix. */
export function placeOf(locale: SupportedLocale, path: string): PlaceView {
  const w = placeWords(locale);
  if (path.startsWith('/panel/')) {
    const items = manageItems(w);
    return {
      kind: 'org',
      community: null,
      managing: true,
      items,
      current: MANAGE_UNDER[path] ?? currentOf(items, path),
    };
  }
  // The game and the house belong to the city: its pages keep the city's menu. The
  // house's own pages still name their community, so whoever runs it finds
  // «Gestionar» at the foot.
  const shelf = cityShelfOf(w, path);
  if (shelf !== undefined) {
    const ofHouse = shelf.id === 'house';
    return {
      kind: 'city',
      community: ofHouse ? HOUSE_ID : null,
      managing: false,
      items: ofHouse
        ? [...cityItems(w), item('manage', '/panel/', 'gear', w.manage, 'foot', { keepsOrg: true })]
        : cityItems(w),
      current: shelf.id,
      ...(cityItems(w).some((entry) => entry.id === shelf.id) ? {} : { crumb: shelf.label }),
    };
  }
  const community = COMMUNITY_PAGE.exec(path)?.[1];
  if (community !== undefined) {
    const items = communityItems(w, community);
    return {
      kind: 'org',
      community,
      managing: false,
      items,
      current: currentOf(items, path) ?? 'cover',
    };
  }
  if (path.startsWith('/crear/')) {
    const items = createItems(w);
    return {
      kind: 'create',
      community: null,
      managing: false,
      items,
      current: currentOf(items, path) ?? 'what',
    };
  }
  if (path !== '/lap/session/' && YOURS.some((prefix) => path.startsWith(prefix))) {
    const items = youItems(w);
    const current =
      items.find((entry) => entry.path === path)?.id ??
      currentOf(
        items.filter((entry) => entry.path !== '/lap/'),
        path,
      );
    return { kind: 'you', community: null, managing: false, items, current };
  }
  const items = cityItems(w);
  const sections: Readonly<Record<string, readonly string[]>> = {
    now: ['/live/'],
    encounters: ['/rituals/'],
  };
  const current =
    currentOf(items, path) ??
    Object.keys(sections).find((id) => sections[id]?.some((prefix) => path.startsWith(prefix))) ??
    null;
  return { kind: 'city', community: null, managing: false, items, current };
}

/** The place's name for the menu's head and the breadcrumb (a community's own name comes from the register). */
export function placeName(
  locale: SupportedLocale,
  view: PlaceView,
  communityName: string | null,
): string {
  const w = placeWords(locale);
  if (view.kind === 'city') return w.city;
  if (view.kind === 'you') return w.you;
  if (view.kind === 'create') return w.create;
  return communityName ?? w.community;
}
