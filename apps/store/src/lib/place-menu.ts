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
import { APP_SHELL_UI } from '../i18n/app-shell';
import { LAP_UI } from '../i18n/lap';
import { CREATE_COMMUNITY_ORACLE_PATH, CREATE_COMMUNITY_PATH } from './app-nav';
import { isHouse } from './house-data';

export type PlaceKind = 'city' | 'you' | 'org' | 'create' | 'platform';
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
  | 'monitor'
  | 'flask'
  | 'archive'
  | 'squares-four'
  | 'desktop'
  | 'key'
  | 'share-network'
  | 'paw-print'
  | 'car';

/** The city's pages other screens link to. */
export const CODEX_PATH = '/lap/codex/';
export const ADVENTURE_PATH = '/lap/seasons/';
export const HOW_IT_WORKS_PATH = '/how-it-works/';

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
  /** Shown only to whoever runs the community (signage; the endpoint is the lock). */
  readonly runs?: boolean;
  /** Where the line leads for whoever runs the community: the same thing with its tools. */
  readonly runPath?: string;
  /** A community's public page, as the rest of its address after the community's own. */
  readonly rel?: string;
  /** Where the line leads an Oracle instead (signage; the endpoint is the lock). */
  readonly oraclePath?: string;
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
  /** Heads what only whoever runs the community sees. */
  readonly runs: string;
  /** The same lines for an Oracle on a community they do not run. */
  readonly asOracle: string;
  readonly archive: string;
  readonly house: string;
  /** The same rooms, named from your own menu. */
  readonly platform: string;
  /** The platform as a place: the menu's head over the Oracle's rooms. */
  readonly platformName: string;
  /** The city menu's foot line into the platform's rooms, for whoever runs the platform. */
  readonly platformManage: string;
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
  readonly lab: string;
  readonly allWorlds: string;
  readonly createWhat: string;
  readonly aCommunity: string;
  readonly anEncounter: string;
  readonly aWorld: string;
  /** A home's own rooms (local trial «Tessera», 2026-12-03). */
  readonly software: string;
  readonly hardware: string;
  readonly keys: string;
  readonly plans: string;
  readonly pets: string;
  readonly vehicles: string;
}

const ES: Words = {
  city: 'La ciudad',
  you: 'Tú',
  create: 'Crear',
  community: 'Comunidad',
  runs: 'La llevas tú',
  asOracle: 'Como Oráculo',
  archive: 'Archivo',
  software: 'Software',
  hardware: 'Inventario',
  keys: 'Llaves',
  plans: 'Planos',
  pets: 'Mascotas',
  vehicles: 'Vehículos',
  house: 'La casa · solo Oráculos',
  platform: 'La plataforma · solo Oráculos',
  platformName: 'Numinia',
  platformManage: 'Gestión',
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
  allCommunities: 'Comunidades',
  servers: 'Servidores',
  lab: 'Laboratorio',
  allWorlds: 'Mundos',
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
  runs: 'You run it',
  asOracle: 'As an Oracle',
  archive: 'Archive',
  software: 'Software',
  hardware: 'Inventory',
  keys: 'Keys',
  plans: 'Plans',
  pets: 'Pets',
  vehicles: 'Vehicles',
  house: 'The house · Oracles only',
  platform: 'The platform · Oracles only',
  platformName: 'Numinia',
  platformManage: 'Admin',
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
  allCommunities: 'Communities',
  servers: 'Servers',
  lab: 'Lab',
  allWorlds: 'Worlds',
  createWhat: 'What to create',
  aCommunity: 'A community',
  anEncounter: 'An encounter',
  aWorld: 'A world',
};

/**
 * The other three locales say the words the app shell already says in all five languages (the
 * city's lines, yours, the menu's own); what has no translation yet — the house's rooms and the
 * home's pieces, a few shelves — reads English until the words are settled.
 */
function otherWords(locale: Exclude<SupportedLocale, 'es' | 'en'>): Words {
  const ui = APP_SHELL_UI[locale];
  const m = ui.menu;
  return {
    ...EN,
    city: m.city,
    you: ui.strip.you,
    create: ui.create,
    community: m.community,
    runs: m.runs,
    asOracle: m.asOracle,
    archive: ui.archive,
    platformManage: m.platformManage,
    game: m.game,
    now: ui.city.now,
    communities: ui.city.communities,
    encounters: ui.city.encounters,
    worlds: ui.city.worlds,
    how: ui.how,
    summary: m.summary,
    yourCommunities: ui.you['your-communities'],
    agenda: ui.you.agenda,
    yourWorlds: ui.you.worlds,
    notices: ui.you.notices,
    character: LAP_UI[locale].sections.character,
    balance: m.balance,
    settings: ui.settings,
    cover: m.cover,
    people: m.people,
    terms: m.rules,
    rpg: m.rpg,
    videogame: m.videogame,
    search: m.search,
    members: m.members,
    venues: m.venues,
    agents: m.agents,
    census: m.census,
    prices: m.prices,
    assets: m.assets,
    allCommunities: ui.city.communities,
    servers: m.servers,
    allWorlds: ui.city.worlds,
    createWhat: m.createWhat,
    aCommunity: ui.createItems.community.title,
    anEncounter: ui.createItems.encounter.title,
    aWorld: ui.createItems.world.title,
  };
}

const OTHERS = new Map<SupportedLocale, Words>();

/** Spanish and English are written here; Japanese, Korean and Portuguese borrow the shell's words. */
export function placeWords(locale: SupportedLocale): Words {
  if (locale === 'es') return ES;
  if (locale === 'en') return EN;
  let words = OTHERS.get(locale);
  if (words === undefined) {
    words = otherWords(locale);
    OTHERS.set(locale, words);
  }
  return words;
}

const item = (
  id: string,
  path: string,
  icon: MenuIcon,
  label: string,
  group: MenuGroup = 'main',
  extra: Partial<
    Pick<MenuItem, 'ranks' | 'keepsOrg' | 'runs' | 'runPath' | 'rel' | 'oraclePath'>
  > = {},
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
    item('character', '/lap/character/', 'user', w.character, 'game'),
    // The video game: its season today; what comes of the game hangs here.
    item('videogame', '/lap/seasons/', 'game-controller', w.videogame, 'game'),
    // The role game's book, below the game you play (the Oracle, 2026-12-04).
    item('codex', '/lap/codex/', 'book-open', w.rpg, 'game'),
    // The platform's management hangs from the city it runs (2026-12-03): at the foot, for
    // whoever runs the platform — an Oracle here, the owner of a downloaded install — and an
    // Archon, who opens on the census.
    item('platform', '/lap/admin/communities/', 'gear', w.platformManage, 'foot', {
      ranks: 'oracle',
    }),
    item('platform-archon', '/lap/admin/census/', 'gear', w.platformManage, 'foot', {
      ranks: 'archon',
    }),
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
  ];
}

/**
 * The city's pieces that live outside the four places: a page under one of them keeps the city's menu.
 * The ranked foot lines are doors to the platform, a place of its own: they are not shelves.
 */
function cityShelfOf(w: Words, path: string): MenuItem | undefined {
  return [...cityItems(w), ...quietShelves(w)].find(
    (entry) => entry.group !== 'main' && entry.ranks === undefined && path.startsWith(entry.path),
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
    item('balance', '/saldo/', 'coins', w.balance, 'foot'),
    item('settings', '/lap/settings/', 'gear', w.settings, 'foot'),
  ];
}

/**
 * The platform's rooms: the fleet's machines and worlds, every community, the census, the
 * prices, the assets. A place of its own, neither yours nor a community's (2026-12-03).
 */
function houseItems(w: Words): readonly MenuItem[] {
  const item = (
    id: string,
    path: string,
    icon: MenuIcon,
    label: string,
    _group: MenuGroup,
    extra: { ranks: string },
  ): MenuItem => ({ id, path, icon, label, group: 'main', ...extra });
  return [
    // The order of every other menu — who, then where — and then what is the platform's own.
    item('house-communities', '/lap/admin/communities/', 'users-three', w.allCommunities, 'house', {
      ranks: 'oracle',
    }),
    item('house-census', '/lap/admin/census/', 'users', w.census, 'house', {
      ranks: 'archon oracle',
    }),
    item('house-worlds', '/lap/admin/worlds/', 'planet', w.allWorlds, 'house', { ranks: 'oracle' }),
    item('house-servers', '/lap/admin/servers/', 'monitor', w.servers, 'house', {
      ranks: 'oracle',
    }),
    item('house-prices', '/lap/admin/prices/', 'coins', w.prices, 'house', { ranks: 'oracle' }),
    item('house-assets', '/lap/admin/assets/', 'package', w.assets, 'house', {
      ranks: 'archon oracle',
    }),
    // The laboratory: the test world and the engine under test, for the Oracle (2026-12-09).
    item('house-lab', '/lap/admin/lab/', 'flask', w.lab, 'house', { ranks: 'oracle' }),
    // The platform's own settings at the foot, as a community's and an account's (2026-12-03).
    {
      id: 'house-settings',
      path: '/lap/admin/settings/',
      icon: 'gear',
      label: w.settings,
      group: 'foot',
      ranks: 'oracle',
    },
  ];
}

/**
 * A community's one menu (2026-12-02): its cover, its members, its encounters, its worlds, its
 * archive and its rules, for anyone; below, for whoever runs it, its summary, its AIs and its
 * money, and its settings at the foot. The panel's pages draw the same list (`id` null: the
 * address names an account, the browser fills the community in). For whoever runs it, a line
 * that has tools leads to them (`runPath`).
 */
function communityItems(w: Words, id: string | null, managing: boolean): readonly MenuItem[] {
  const home = `/communities/${id === null ? '' : `${id}/`}`;
  // With no community named yet, a room's link is the list until the browser fills it (`rel`).
  const at = (rel: string): string =>
    id === null && !rel.startsWith('#') ? home : `${home}${rel}`;
  const org = { keepsOrg: true };
  const open = (
    name: string,
    rel: string,
    icon: MenuIcon,
    label: string,
    runPath?: string,
    /** The line is the same page for everyone: the tools are reached from the panel's own menu. */
    publicOnly = false,
  ): MenuItem =>
    runPath === undefined
      ? item(name, at(rel), icon, label, 'main', { rel })
      : managing
        ? item(name, runPath, icon, label, 'main', org)
        : item(name, at(rel), icon, label, 'main', publicOnly ? { rel } : { rel, runPath });
  const runs = { keepsOrg: true, runs: true };
  return [
    open('cover', '', 'house', w.cover),
    // Who, when, where — the city's order — then what is the community's own.
    open('members', '#miembros', 'users-three', w.members, '/panel/gente/'),
    // Its digital agents, read from its archive, are one room for everyone (2026-12-05); whoever
    // runs it reaches their tools (keys, presence) from the panel's menu, where this line leads.
    open('agents', 'agentes/', 'robot', w.agents, '/panel/agentes/', true),
    // A home's encounters are its calendar: birthdays and its own days, all at home.
    open(
      'encounters',
      id !== null && isHouse(id) ? 'calendario/' : '#encuentros',
      'calendar-blank',
      w.encounters,
      '/panel/encuentros/',
    ),
    // Its worlds are one page for everyone: the community's own world (2026-12-04). Whoever runs
    // it reaches the tools from the panel's menu, where this line is the venues screen.
    open('worlds', 'mundos/', 'planet', w.worlds, '/panel/sedes/', true),
    // Every community: what it runs on, what it is built of and where its keys live
    // (pieces its Ajustes may turn off).
    open('software', 'software/', 'squares-four', w.software),
    // Everything the community has, by family, with its care (was «Hardware», 2026-12-03).
    open('hardware', 'inventario/', 'package', w.hardware),
    open('keys', 'llaves/', 'key', w.keys),
    // How it is built and how its information moves (2026-12-03).
    open('plans', 'planos/', 'share-network', w.plans),
    // The animals that live with it: each one's card, photos and care (2026-12-03).
    open('pets', 'mascotas/', 'paw-print', w.pets),
    // Its vehicles: each one's card, its readings, its inspection and insurance (2026-12-03).
    open('vehicles', 'vehiculos/', 'car', w.vehicles),
    // Its archive is a room of its own for every community (2026-12-03): a home's with its
    // missions and books, one that publishes its files read like the Suma, any other says
    // there is none yet.
    open('archive', 'archivo/', 'archive', w.archive),
    open('terms', 'normas/', 'scroll', w.terms),
    item('summary', '/panel/', 'chart-bar', w.summary, 'own', runs),
    item('balance', '/panel/saldo/', 'coins', w.balance, 'own', runs),
    item('settings', '/panel/ajustes/', 'gear', w.settings, 'foot', runs),
  ];
}

/** The management's pages with no line of their own: the line they are lit under. */
const MANAGE_UNDER: Readonly<Record<string, string>> = {
  '/panel/miembros/': 'members',
  '/panel/roles/': 'settings',
};

function createItems(w: Words): readonly MenuItem[] {
  return [
    item('what', '/crear/', 'house', w.createWhat),
    item('community', CREATE_COMMUNITY_PATH, 'users-three', w.aCommunity, 'main', {
      oraclePath: CREATE_COMMUNITY_ORACLE_PATH,
    }),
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
    const items = communityItems(w, null, true);
    return {
      kind: 'org',
      community: null,
      managing: true,
      items,
      current: MANAGE_UNDER[path] ?? currentOf(items, path),
    };
  }
  // The game belongs to the city: its pages keep the city's menu.
  const shelf = cityShelfOf(w, path);
  if (shelf !== undefined) {
    return {
      kind: 'city',
      community: null,
      managing: false,
      items: cityItems(w),
      current: shelf.id,
      ...(cityItems(w).some((entry) => entry.id === shelf.id) ? {} : { crumb: shelf.label }),
    };
  }
  const community = COMMUNITY_PAGE.exec(path)?.[1];
  if (community !== undefined) {
    const items = communityItems(w, community, false);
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
  if (path.startsWith('/lap/admin/')) {
    const items = houseItems(w);
    return {
      kind: 'platform',
      community: null,
      managing: false,
      items,
      current: currentOf(items, path),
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
  if (view.kind === 'platform') return w.platformName;
  return communityName ?? w.community;
}
