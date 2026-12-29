/**
 * Who owns a world, and who may see it (2026-12-22). Every door of the site
 * that names, lists or opens a world asks here.
 *
 * A world belongs to exactly one owner. One the till placed is its
 * organization's, public or private as set there. One nobody placed is Numen
 * Games' and private — unless a published community declares it in its
 * register entry (its home, or one of its other worlds): that community then
 * owns it and it stays public, but only the house manages it until the till
 * places it. When the till cannot be read there is no answer, and no answer
 * means: not shown.
 */

import type { Asker } from './accounts';
import type { Community } from './communities';

export interface Keeper {
  readonly accountId: string;
  /** The organization's name, or a person's public profile name: '' when they published none. */
  readonly accountName: string;
  /** A person owns it, not an organization. */
  readonly person?: boolean;
}

/** What an owner is called when they published no name. Never their wallet. */
const A_PERSON = {
  en: 'A person',
  es: 'Una persona',
  ja: '個人',
  ko: '개인',
  'pt-br': 'Uma pessoa',
} as const;

export const ownerLabel = (name: string, locale: keyof typeof A_PERSON): string =>
  name === '' ? A_PERSON[locale] : name;

/** Numen Games keeps every world nobody claims: its organization in the till (content/communities/numen-games.md `team:`). */
export const HOUSE_KEEPER: Keeper = {
  accountId: 'acc_t_2e2dd18c880ba974da1512dc7cde2431',
  accountName: 'Numen Games',
};

export interface OwnerRules {
  readonly house: Keeper;
  /** Worlds published communities declare as theirs, by world id. */
  readonly homes: ReadonlyMap<string, Keeper>;
}

/** The strictest rules: what applies when the communities cannot be read. */
export const HOUSE_ONLY: OwnerRules = { house: HOUSE_KEEPER, homes: new Map() };

export interface WorldSight {
  readonly home: Keeper & { readonly placedAt: string; readonly private: boolean };
  /** The till holds a placement for it. */
  readonly placed: boolean;
  /** A member or owner of the owning organization, or the house. */
  readonly manage: boolean;
}

/** The till's two reads this rule needs. */
export interface OwnerDesk {
  homeOf(worldId: string, wallet: string | null, house: boolean): Promise<unknown>;
  worldsOf(wallet: string, house: boolean, accountId: string): Promise<unknown>;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** The rules of the communities published now; `account` derives the till id of one without `team`. */
export async function ownerRules(
  published: readonly Community[],
  account: (communityId: string) => Promise<string>,
): Promise<OwnerRules> {
  const homes = new Map<string, Keeper>();
  const claim = async (community: Community, world: string | undefined): Promise<void> => {
    if (world === undefined || homes.has(world)) return;
    homes.set(world, {
      accountId: community.team ?? (await account(community.id)),
      accountName: community.name,
    });
  };
  // Homes first: a community's home is never another one's extra world.
  for (const community of published) await claim(community, community.sede?.world);
  for (const community of published) {
    for (const entry of community.worlds ?? []) await claim(community, entry.world);
  }
  return { house: HOUSE_KEEPER, homes };
}

/** One world as `asker` stands to it; null when the till cannot say. */
export async function sightOf(
  desk: OwnerDesk | null,
  worldId: string,
  asker: Asker | null,
  rules: OwnerRules,
): Promise<WorldSight | null> {
  if (desk === null) return null;
  const wallet = asker === null ? null : asker.wallet.toLowerCase();
  const house = asker?.house === true;
  try {
    const answer = await desk.homeOf(worldId, wallet, house);
    if (!isRecord(answer) || answer['ok'] !== true) return null;
    const home = answer['home'];
    if (home !== null) {
      if (!isRecord(home) || !isText(home['accountId'])) return null;
      const person = home['person'] === true;
      const name = home['accountName'];
      if (typeof name !== 'string' || (name === '' && !person)) return null;
      return {
        home: {
          accountId: home['accountId'],
          accountName: name,
          ...(person ? { person } : {}),
          placedAt: isText(home['placedAt']) ? home['placedAt'] : new Date(0).toISOString(),
          private: home['private'] === true,
        },
        placed: true,
        manage: answer['manage'] === true,
      };
    }
    const declared = rules.homes.get(worldId);
    const keeper = declared ?? rules.house;
    let manage = house;
    if (!manage && declared === undefined && wallet !== null) {
      const mine = await desk.worldsOf(wallet, false, keeper.accountId);
      manage = isRecord(mine) && mine['ok'] === true;
    }
    return {
      home: { ...keeper, placedAt: new Date(0).toISOString(), private: declared === undefined },
      placed: false,
      manage,
    };
  } catch {
    return null;
  }
}

/** Whether the asker of this sight may be shown the world. */
export const maySee = (sight: WorldSight | null): sight is WorldSight =>
  sight !== null && (!sight.home.private || sight.manage);

/** The communities without the worlds in `hidden`: their names and addresses are not given out. */
export function shownCommunities(
  communities: readonly Community[],
  hidden: { has(worldId: string): boolean },
): readonly Community[] {
  const shown = (world: string | undefined): boolean => world === undefined || !hidden.has(world);
  return communities.map((community) => {
    const { sede, worlds } = community;
    const keepSede = shown(sede?.world);
    const kept = worlds?.filter((entry) => shown(entry.world));
    if (keepSede && kept?.length === worlds?.length) return community;
    return { ...community, sede: keepSede ? sede : undefined, worlds: kept ?? [] };
  });
}

/** Every world id the communities name. */
export function namedWorlds(communities: readonly Community[]): readonly string[] {
  return [
    ...new Set(
      communities.flatMap((community) =>
        [community.sede, ...(community.worlds ?? [])].flatMap((entry) =>
          entry?.world === undefined ? [] : [entry.world],
        ),
      ),
    ),
  ];
}
