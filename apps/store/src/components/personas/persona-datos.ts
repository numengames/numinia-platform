/**
 * Who may open a person's page, and what it holds. The address names a community and a local
 * reference to one of its members (../communities/member-path.ts); it answers only to a session
 * that belongs to that community, checked on every request. `me` is the session's own page: it
 * leads to the one in a community of theirs, or stands alone for whoever has none.
 *
 * Nothing here is shown to anyone who could not read it before: the names and roles are the till's
 * answer to the reader's own wallet, and a community in common is one where both are members.
 */
import { hasPermission, type Rank } from '@numinia/domain';
import {
  shortWallet,
  type AccountDesk,
  type Asker,
  type DeskMemberDetail,
  type DeskRoles,
} from '../../lib/accounts';
import { answerPeople, answerProfile } from '../../lib/accounts-source';
import { rankBook, rankNamesOf } from '../../lib/auth/persons';
import {
  oracleWallets,
  rankForAddress,
  SESSION_COOKIE,
  verifySession,
} from '../../lib/auth/server';
import { sessionAsker } from '../../lib/auth/session-wallet';
import { teamOf, type Community, type Ritual } from '../../lib/communities';
import { followsFrom } from '../../lib/follows';
import { refusedRanks } from '../../lib/census-rules';
import { censusOf, rankOf } from '../../lib/member-ranks';
import { myWorlds, readMyTeams } from '../../lib/my-worlds';
import { peopleAccess, removalOf } from '../../lib/panel-people';
import type { PeopleList } from '../../lib/people';
import { rsvpsFrom } from '../../lib/rsvp-source';
import { runtimeBinding } from '../../lib/runtime-env';
import { getStateStore } from '../../lib/state/server';
import type { WorldCard } from '../../lib/world-index';
import { cityEncounters, communityDesk, publicCommunities } from '../communities/catalogue';
import { memberKey } from '../communities/member-path';
import { loadWorldIndexFor } from '../mundos/world-index-data';

const PERSON_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex',
} as const;
/** The session's own page, without naming anyone in the address. */
export const OWN_ID = 'me';

export interface PersonCommunity {
  readonly community: Community;
  readonly part: 'runs' | 'member' | 'follows';
  /** The names of the roles held there. */
  readonly roles: string;
}

/** What only the person themself is told. */
export interface OwnThings {
  readonly rank: Rank;
  readonly balanceCents: number | null;
  /** Organizations of theirs with no public page: a name, no link. */
  readonly unlisted: readonly {
    readonly id: string;
    readonly name: string;
    readonly runs: boolean;
  }[];
  readonly worlds: readonly { readonly card: WorldCard; readonly own: boolean }[];
  readonly gatherings: readonly Ritual[];
  /** Some part could not be read: said, never drawn as «none». */
  readonly partly: boolean;
}

/** What whoever runs the community may do about this person, as the till answers it. */
export interface Management {
  readonly org: string;
  readonly wallet: string;
  readonly you: string;
  readonly view: DeskRoles;
  readonly member: DeskMemberDetail;
  readonly mayRemove: boolean;
}

/** The person's rank in the city, for whoever may change it in the census. */
export interface RankDesk {
  readonly wallet: string;
  readonly rank: Rank | null;
  /** Appointing an Oracle is an owner's act. */
  readonly owner: boolean;
  readonly connected: boolean;
  /** The ranks the census would refuse to give this person, with its reason. */
  readonly refused: Partial<Record<Rank, string>>;
}

export interface PersonSheet {
  readonly kind: 'person';
  readonly community: Community | null;
  readonly name: string;
  readonly face: string | null;
  readonly role: string;
  readonly communities: readonly PersonCommunity[];
  readonly own: OwnThings | null;
  readonly manage: Management | null;
  readonly rankDesk: RankDesk | null;
}

type PersonShown =
  | PersonSheet
  | { readonly kind: 'door' }
  | { readonly kind: 'absent'; readonly community?: Community | undefined };
type PersonAnswer =
  | PersonShown
  | { readonly kind: 'moved'; readonly id: string }
  | { readonly kind: 'failed'; readonly status: number };

const FACE = /^\/thumbs\/1x\/[a-z0-9-]+\.webp$/;
const faceOf = (face: unknown): string | null =>
  typeof face === 'string' && FACE.test(face) ? face : null;
const failed = (status: number): PersonAnswer => ({ kind: 'failed', status });
const textsIn = (value: unknown, key: string): readonly string[] | null => {
  const list = (value as Readonly<Record<string, unknown>> | null | undefined)?.[key];
  return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : null;
};

async function quietly<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

/** An organization as this wallet reads it; null for a refusal or a till that fails. */
async function rolesFor(desk: AccountDesk, you: string, org: string): Promise<DeskRoles | null> {
  const view = await quietly(() => desk.roles(you, org));
  return view?.ok === true ? view : null;
}

const heldNames = (view: DeskRoles, member: DeskMemberDetail): string =>
  view.roles
    .filter((role) => member.roleIds.includes(role.id))
    .map((role) => role.name)
    .join(', ');

const runsIt = (view: DeskRoles, member: DeskMemberDetail): boolean =>
  member.owner ||
  view.roles.some(
    (role) => member.roleIds.includes(role.id) && role.permissions.includes('administrator'),
  );

interface Teams {
  /** The public communities the wallet is in, each with its till account. */
  readonly listed: readonly { readonly org: string; readonly community: Community }[];
  readonly unlisted: OwnThings['unlisted'];
  readonly balanceCents: number | null;
}

async function teamsOf(
  desk: AccountDesk,
  you: string,
  communities: readonly Community[],
): Promise<Teams | null> {
  const overview = await quietly(() => desk.overview(you));
  const teams = readMyTeams(overview);
  if (overview === null || !('accounts' in overview) || teams === null) return null;
  const orgs = new Map<string, Community>();
  for (const community of communities) {
    const org = await teamOf(communities, community.id);
    if (org !== null) orgs.set(org, community);
  }
  return {
    listed: teams.flatMap(({ id }) => {
      const community = orgs.get(id);
      return community === undefined ? [] : [{ org: id, community }];
    }),
    unlisted: teams
      .filter(({ id }) => !orgs.has(id))
      .map(({ id, name }) => ({
        id,
        name,
        runs: overview.accounts.some((account) => account.id === id && account.role !== 'member'),
      })),
    balanceCents:
      overview.accounts.find((account) => account.kind === 'personal')?.balanceCents ?? null,
  };
}

/** The communities where the reader and `wallet` are both members. */
async function inCommon(
  desk: AccountDesk,
  you: string,
  wallet: string,
  teams: Teams['listed'],
): Promise<PersonCommunity[]> {
  const found = await Promise.all(
    teams.map(async ({ org, community }): Promise<PersonCommunity[]> => {
      const view = await rolesFor(desk, you, org);
      const member = view?.members.find((entry) => entry.wallet.toLowerCase() === wallet);
      if (view === null || member === undefined) return [];
      const part = runsIt(view, member) ? 'runs' : 'member';
      return [{ community, part, roles: heldNames(view, member) }];
    }),
  );
  return found.flat();
}

async function ownThings(
  desk: AccountDesk,
  asker: Asker,
  rank: Rank,
  teams: Teams | null,
  communities: readonly Community[],
): Promise<{ readonly own: OwnThings; readonly follows: readonly Community[] }> {
  const source = { binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE };
  const [mine, index, rsvps, city, followed] = await Promise.all([
    myWorlds(desk, asker.wallet),
    loadWorldIndexFor(asker),
    quietly(async () => rsvpsFrom(source)?.myRsvps(asker.wallet)),
    cityEncounters(desk, communities, false),
    quietly(async () => followsFrom(source)?.myFollows(asker.wallet)),
  ]);
  const going = textsIn(rsvps, 'ritualIds');
  const follows = textsIn(followed, 'communityIds');
  const own = new Set(mine?.own ?? []);
  const ids = new Set([...own, ...(mine?.communities ?? []).flatMap(({ worldIds }) => worldIds)]);
  return {
    own: {
      rank,
      balanceCents: teams?.balanceCents ?? null,
      unlisted: teams?.unlisted ?? [],
      worlds: index.ok
        ? index.cards
            .filter((card) => ids.has(card.id))
            .map((card) => ({ card, own: own.has(card.id) }))
        : [],
      gatherings: city.events.filter((event) => going?.includes(event.id) === true),
      partly:
        teams === null ||
        mine === null ||
        going === null ||
        follows === null ||
        !city.complete ||
        (!index.ok && ids.size > 0),
    },
    follows: communities.filter(({ id }) => follows?.includes(id) === true),
  };
}

async function readPerson(id: string, cookie: string | undefined): Promise<PersonAnswer> {
  const absent = (community?: Community): PersonAnswer => ({ kind: 'absent', community });
  const wantsOwn = id === OWN_ID;
  const [community = '', token = '', extra] = id.split('.');
  if (!wantsOwn && (!community || extra !== undefined || !/^[a-f0-9]{24}$/.test(token))) {
    return absent();
  }
  const asker = await sessionAsker(cookie);
  const wallet = asker?.wallet;
  if (!wallet) return { kind: 'door' };
  const session = await verifySession(cookie ?? '');
  if (!session.valid) return { kind: 'door' };
  const { rank } = session.payload;
  const desk = communityDesk();
  const read = await publicCommunities(desk);
  if (!read.ok) return failed(read.response.status);
  if (desk === null) return failed(503);
  const teams = await teamsOf(desk, wallet, read.communities);

  const withOwn = async (
    sheet: Pick<PersonSheet, 'community' | 'name' | 'face' | 'role'>,
  ): Promise<PersonSheet> => {
    const listed = teams?.listed ?? [];
    const mine = await inCommon(desk, wallet, wallet, listed);
    const { own, follows } = await ownThings(desk, asker, rank, teams, read.communities);
    const known = new Set(mine.map((entry) => entry.community.id));
    // A community of theirs whose roles could not be read is still theirs.
    const unread = listed.filter((entry) => !known.has(entry.community.id));
    const taken = new Set(listed.map((entry) => entry.community.id));
    return {
      kind: 'person',
      ...sheet,
      communities: [
        ...mine,
        ...unread.map((entry) => ({
          community: entry.community,
          part: 'member' as const,
          roles: '',
        })),
        ...follows
          .filter((entry) => !taken.has(entry.id))
          .map((entry) => ({ community: entry, part: 'follows' as const, roles: '' })),
      ],
      own,
      manage: null,
      rankDesk: null,
    };
  };

  if (wantsOwn) {
    const home = teams?.listed[0]?.community.id;
    if (home !== undefined) {
      return { kind: 'moved', id: `${home}.${await memberKey(home, shortWallet(wallet))}` };
    }
    const answered = await answerProfile(desk, wallet);
    const body = answered.ok
      ? ((await answered.json()) as { profile?: { name?: string; face?: unknown } | null })
      : null;
    return withOwn({
      community: null,
      name: body?.profile?.name || shortWallet(wallet),
      face: faceOf(body?.profile?.face),
      role: '',
    });
  }

  const here = read.communities.find((entry) => entry.id === community);
  const team = await teamOf(read.communities, community);
  const response = await answerPeople(desk, wallet, team);
  if (response.status >= 500) return failed(response.status);
  if (!response.ok || here === undefined || team === null) return absent(here);
  const data = (await response.json()) as PeopleList & { view: string };
  if (data.view !== 'list') return absent(here);
  const rows = data.groups.flatMap((group) =>
    group.people.map((person) => ({ person, role: group.name })),
  );
  const keys = await Promise.all(rows.map(({ person }) => memberKey(community, person.short)));
  const matches = rows.filter((_, i) => keys[i] === token);
  const match = matches[0];
  if (!match || matches.length !== 1) return absent(here);
  const { person } = match;
  const basics = { community: here, name: person.name || person.short, face: faceOf(person.face) };

  const view = await rolesFor(desk, wallet, team);
  const members = view?.members.filter((entry) => shortWallet(entry.wallet) === person.short) ?? [];
  const member = members.length === 1 ? members[0] : undefined;
  const role = (view && member && heldNames(view, member)) || match.role;
  if (person.you) return withOwn({ ...basics, role });
  if (view === null || member === undefined) {
    return {
      kind: 'person',
      ...basics,
      role,
      communities: [{ community: here, part: person.owner ? 'runs' : 'member', roles: role }],
      own: null,
      manage: null,
      rankDesk: null,
    };
  }

  const target = member.wallet.toLowerCase();
  const mayRemove = removalOf(peopleAccess(view, wallet), view, member) === 'remove';
  const mayRank = hasPermission(rank, 'manage-users');
  const store = mayRank ? getStateStore() : null;
  const owners = new Set(oracleWallets());
  const names = mayRank
    ? await rankNamesOf([target, wallet], rankBook(owners, store)).catch(() => null)
    : null;
  const [name, me] = [names?.get(target) ?? target, names?.get(wallet) ?? wallet];
  // With no census connected nobody knows a rank that is not an owner's: none is marked as held.
  const now =
    names === null || (store === null && rankForAddress(name) !== 'oracle')
      ? null
      : await rankOf(name, {
          isOracle: (address) => rankForAddress(address) === 'oracle',
          census: store === null ? null : censusOf(store, owners),
        });
  return {
    kind: 'person',
    ...basics,
    role,
    communities: await inCommon(
      desk,
      wallet,
      target,
      teams?.listed ?? [{ org: team, community: here }],
    ),
    own: null,
    manage:
      mayRemove || member.assignable.length > 0
        ? { org: team, wallet: target, you: wallet, view, member, mayRemove }
        : null,
    rankDesk: mayRank
      ? {
          wallet: target,
          rank: now,
          refused: refusedRanks({
            actor: { wallet: me, rank },
            target: { wallet: name, rank: now ?? 'nomad' },
            owners,
          }),
          owner: owners.has(me),
          connected: store !== null,
        }
      : null,
  };
}

/** For a page: what to draw, or the response that replaces it. */
export async function loadPerson(
  astro: {
    readonly params: Readonly<Record<string, string | undefined>>;
    readonly cookies: { get(name: string): { readonly value: string } | undefined };
    readonly response: { status?: number | undefined; readonly headers: Headers };
  },
  prefix: string,
): Promise<PersonShown | Response> {
  const answer = await readPerson(
    astro.params['id'] ?? '',
    astro.cookies.get(SESSION_COOKIE)?.value,
  );
  if (answer.kind === 'failed') {
    return new Response(null, { status: answer.status, headers: PERSON_HEADERS });
  }
  if (answer.kind === 'moved') {
    return new Response(null, {
      status: 302,
      headers: { ...PERSON_HEADERS, location: `${prefix}/personas/${answer.id}/` },
    });
  }
  // The door of one's own page is a page like any other: it says nothing about anyone.
  const ownDoor = answer.kind === 'door' && astro.params['id'] === OWN_ID;
  if (answer.kind !== 'person' && !ownDoor) astro.response.status = 404;
  for (const [name, value] of Object.entries(PERSON_HEADERS)) {
    astro.response.headers.set(name, value);
  }
  return answer;
}
