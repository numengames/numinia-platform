/**
 * One skeleton for every place: the strip says which place you are in — the
 * city, you, a community, «+» — and ONE menu beside it lists that place,
 * always in the same order:
 *
 *   cover · who · when · where · the place's own · the foot
 *
 * Pure: a path in, the place and its menu out; PlaceMenu.astro only draws it.
 * A community has two faces of the same menu: its public pages and, for
 * whoever runs it, its management (the panel), reached from the foot.
 */

import type { SupportedLocale } from '@numinia/domain';
import { APP_SHELL_UI } from '../i18n/app-shell';
import { LAP_UI } from '../i18n/lap';

export type PlaceKind = 'city' | 'you' | 'org' | 'create' | 'platform';
export type MenuGroup = 'main' | 'own' | 'game' | 'foot';

export type MenuIcon =
  | 'broadcast'
  | 'users-three'
  | 'calendar-blank'
  | 'planet'
  | 'house'
  | 'user'
  | 'coins'
  | 'gear'
  | 'scroll'
  | 'book-open'
  | 'game-controller'
  | 'users'
  | 'robot'
  | 'buildings'
  | 'package'
  | 'calendar-plus'
  | 'monitor';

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
  /** Shown only to whoever runs the community (signage; the panel is the lock). */
  readonly runs?: boolean;
  /** Where the line leads for whoever runs the community: the same thing with its tools. */
  readonly runPath?: string;
  /** A community's public page, as the rest of its address after the community's own. */
  readonly rel?: string;
}

export interface PlaceView {
  readonly kind: PlaceKind;
  /** The community's id on its public pages; null in the panel (the address names an account). */
  readonly community: string | null;
  /** A community's management face. */
  readonly managing: boolean;
  readonly items: readonly MenuItem[];
  /** The id of the item the page is, or null (a detail page, a step). */
  readonly current: string | null;
}

const item = (
  id: string,
  path: string,
  icon: MenuIcon,
  label: string,
  group: MenuGroup = 'main',
  extra: Partial<Pick<MenuItem, 'ranks' | 'keepsOrg' | 'runs' | 'runPath' | 'rel'>> = {},
): MenuItem => ({ id, path, icon, label, group, ...extra });

/**
 * The city's menu, top to bottom: what is going on in every community, then
 * the game. The platform's management hangs at the foot for whoever runs the
 * platform. One line per piece: add, move or drop an entry and the menu and
 * the lit item follow.
 */
function cityItems(locale: SupportedLocale): readonly MenuItem[] {
  const ui = APP_SHELL_UI[locale];
  return [
    item('now', '/', 'broadcast', ui.city.now),
    item('communities', '/communities/', 'users-three', ui.city.communities),
    item('encounters', '/calendar/', 'calendar-blank', ui.city.encounters),
    item('worlds', '/mundos/', 'planet', ui.city.worlds),
    item('character', '/lap/character/', 'user', LAP_UI[locale].sections.character, 'game'),
    // The video game: its season today; what comes of the game hangs here.
    item('videogame', '/lap/seasons/', 'game-controller', ui.menu.videogame, 'game'),
    // The role game's book, below the game you play.
    item('codex', '/lap/codex/', 'book-open', ui.menu.rpg, 'game'),
    // The platform's management hangs from the city it runs: at the foot, for whoever runs the
    // platform — an Oracle and an Archon, who open on the census (the rooms' first one).
    item('platform', '/lap/admin/census/', 'gear', ui.menu.platformManage, 'foot', {
      ranks: 'archon oracle',
    }),
  ];
}

/** The city's pages that keep the city's menu and light none of its lines. */
const CITY_QUIET = ['/updates/', '/lap/stats/'] as const;

/**
 * Your own menu: what is going on with you, then what is yours, and at the
 * foot the two rooms of the account — its money and its settings. The notices
 * are the bell beside your name (the menu's head), not a line of the list;
 * the character is the role game's and hangs from the city's game group.
 */
function youItems(locale: SupportedLocale): readonly MenuItem[] {
  const ui = APP_SHELL_UI[locale];
  return [
    item('summary', '/lap/', 'house', ui.menu.summary),
    item('your-communities', '/belong/', 'users-three', ui.you['your-communities'], 'own'),
    item('agenda', '/agenda/', 'calendar-blank', ui.you.agenda, 'own'),
    item('your-worlds', '/mis-mundos/', 'planet', ui.you.worlds, 'own'),
    item('balance', '/saldo/', 'coins', ui.menu.balance, 'foot'),
    item('settings', '/lap/settings/', 'gear', ui.settings, 'foot'),
  ];
}

/**
 * The platform's rooms: the machines and worlds, the census, the prices, the
 * assets. A place of its own, neither yours nor a community's.
 */
function platformItems(locale: SupportedLocale): readonly MenuItem[] {
  const ui = APP_SHELL_UI[locale];
  const room = (id: string, path: string, icon: MenuIcon, label: string, ranks: string): MenuItem =>
    item(id, path, icon, label, 'main', { ranks });
  return [
    room('census', '/lap/admin/census/', 'users', ui.menu.census, 'archon oracle'),
    room('worlds', '/lap/admin/worlds/', 'planet', ui.city.worlds, 'oracle'),
    room('servers', '/lap/admin/servers/', 'monitor', ui.menu.servers, 'oracle'),
    room('prices', '/lap/admin/prices/', 'coins', ui.menu.prices, 'oracle'),
    room('assets', '/lap/admin/assets/', 'package', ui.menu.assets, 'archon oracle'),
  ];
}

/**
 * A community's management face: its seven lines (the address names an
 * account, the browser fills the community in, so every link keeps `?org=`).
 */
function manageItems(locale: SupportedLocale): readonly MenuItem[] {
  const ui = APP_SHELL_UI[locale];
  const org = { keepsOrg: true };
  return [
    item('summary', '/panel/', 'house', ui.menu.summary, 'main', org),
    item('people', '/panel/gente/', 'users-three', ui.menu.people, 'main', org),
    item('encounters', '/panel/encuentros/', 'calendar-blank', ui.city.encounters, 'main', org),
    item('venues', '/panel/sedes/', 'buildings', ui.menu.venues, 'main', org),
    item('agents', '/panel/agentes/', 'robot', ui.menu.agents, 'main', org),
    item('balance', '/panel/saldo/', 'coins', ui.menu.balance, 'main', org),
    item('settings', '/panel/ajustes/', 'gear', ui.settings, 'foot', org),
  ];
}

/**
 * A community's public menu: its cover, its members, its encounters, its
 * worlds and its rules, for anyone; whoever runs it finds the way into its
 * management at the foot, and the lines that have tools lead to them.
 */
function communityItems(locale: SupportedLocale, id: string): readonly MenuItem[] {
  const ui = APP_SHELL_UI[locale];
  const home = `/communities/${id}/`;
  const open = (
    name: string,
    rel: string,
    icon: MenuIcon,
    label: string,
    runPath?: string,
  ): MenuItem =>
    item(
      name,
      `${home}${rel}`,
      icon,
      label,
      'main',
      runPath === undefined ? { rel } : { rel, runPath },
    );
  return [
    open('cover', '', 'house', ui.menu.cover),
    // Who, when, where — the city's order — then what is the community's own.
    open('members', '#miembros', 'users-three', ui.menu.members, '/panel/gente/'),
    open('encounters', '#encuentros', 'calendar-blank', ui.city.encounters, '/panel/encuentros/'),
    // Where the community's worlds are today: the city's list of worlds.
    item('worlds', '/mundos/', 'planet', ui.city.worlds, 'main', { runPath: '/panel/sedes/' }),
    open('terms', 'normas/', 'scroll', ui.menu.rules),
    item('manage', '/panel/', 'gear', ui.menu.platformManage, 'foot', {
      keepsOrg: true,
      runs: true,
    }),
  ];
}

/** The management's pages with no line of their own: the line they are lit under. */
const MANAGE_UNDER: Readonly<Record<string, string>> = {
  '/panel/miembros/': 'people',
  '/panel/roles/': 'settings',
};

function createItems(locale: SupportedLocale): readonly MenuItem[] {
  const ui = APP_SHELL_UI[locale];
  return [
    item('what', '/crear/', 'house', ui.menu.createWhat),
    item('community', '/how-it-works/#open', 'users-three', ui.createItems.community.title),
    item('encounter', '/crear/encuentro/', 'calendar-plus', ui.createItems.encounter.title),
    item('world', '/lap/admin/worlds/', 'planet', ui.createItems.world.title),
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
    .filter((entry) => entry.path.length > 1 && path.startsWith(entry.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return under?.id ?? null;
}

/** The place a page belongs to and that place's menu. `path` comes without the locale prefix. */
export function placeOf(locale: SupportedLocale, path: string): PlaceView {
  if (path.startsWith('/panel/')) {
    const items = manageItems(locale);
    return {
      kind: 'org',
      community: null,
      managing: true,
      items,
      current: MANAGE_UNDER[path] ?? currentOf(items, path),
    };
  }
  const community = COMMUNITY_PAGE.exec(path)?.[1];
  if (community !== undefined) {
    const items = communityItems(locale, community);
    return {
      kind: 'org',
      community,
      managing: false,
      items,
      current: currentOf(items, path) ?? 'cover',
    };
  }
  if (path.startsWith('/crear/')) {
    const items = createItems(locale);
    return {
      kind: 'create',
      community: null,
      managing: false,
      items,
      current: currentOf(items, path) ?? 'what',
    };
  }
  if (path.startsWith('/lap/admin/')) {
    const items = platformItems(locale);
    return {
      kind: 'platform',
      community: null,
      managing: false,
      items,
      current: currentOf(items, path),
    };
  }
  const items = cityItems(locale);
  const quiet = CITY_QUIET.some((prefix) => path.startsWith(prefix));
  // The game belongs to the city: its pages keep the city's menu.
  const game = items.find((entry) => entry.group === 'game' && path.startsWith(entry.path));
  if (
    !quiet &&
    game === undefined &&
    path !== '/lap/session/' &&
    YOURS.some((prefix) => path.startsWith(prefix))
  ) {
    const mine = youItems(locale);
    const current =
      mine.find((entry) => entry.path === path)?.id ??
      currentOf(
        mine.filter((entry) => entry.path !== '/lap/'),
        path,
      );
    return { kind: 'you', community: null, managing: false, items: mine, current };
  }
  const sections: Readonly<Record<string, readonly string[]>> = {
    now: ['/live/'],
    encounters: ['/rituals/'],
  };
  const current =
    (quiet ? null : (game?.id ?? currentOf(items, path))) ??
    Object.keys(sections).find((id) => sections[id]?.some((prefix) => path.startsWith(prefix))) ??
    null;
  return { kind: 'city', community: null, managing: false, items, current };
}

/** The place's name for the menu's head and the trail (a community's own name comes from the register). */
export function placeName(
  locale: SupportedLocale,
  view: PlaceView,
  communityName: string | null,
): string {
  const ui = APP_SHELL_UI[locale];
  if (view.kind === 'city') return ui.menu.city;
  if (view.kind === 'you') return ui.strip.you;
  if (view.kind === 'create') return ui.create;
  if (view.kind === 'platform') return 'Numinia';
  return communityName ?? ui.menu.community;
}
