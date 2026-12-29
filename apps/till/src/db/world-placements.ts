/**
 * Which organization a world belongs to (cut «Mundos ↔ organizaciones»,
 * 2026-10-16), in migration 0008's `world_placements`: one organization per
 * world, placed by the house alone; the organization that pays a world is the
 * one that administers it. Worlds live in the fleet, so a placement holds the
 * fleet's world id and no more — it is not the billing table `worlds`.
 *
 * Every argument comes from numinia.com and is read as untrusted; a refusal
 * is an answer with problems in words, never a throw. Placing belongs to no
 * organization's log, so it writes no `house-read` line; the placement log
 * keeps every change instead.
 *
 * A placed world is public or private (migration 0033, 2026-12-16): a private
 * one does not show in the city's «Mundos» and only its community's people
 * enter it. Its community's administrators (`manage-organization`) and the
 * house change it; `world_privacy_log` keeps every change.
 */

import { readAccountId, readWallet } from '../lib/accounts';
import { ORG_PROBLEMS, readHouse } from '../lib/organizations';
import { PLACEMENT_PROBLEMS, readWorldId, readWorldIds } from '../lib/world-placements';
import {
  INSERT_PERSONAL,
  INSERT_WALLET,
  PROBLEMS,
  enter,
  lacking,
  personalAccountId,
  refuse,
  type Refusal,
} from './accounts';
import { cents, instant, text, type Row, type TillDatabase } from './repository';

/** Where one world stands: its organization, by name, and since when. */
interface Home {
  readonly worldId: string;
  readonly accountId: string;
  readonly accountName: string;
  readonly placedAt: string;
  /** A person owns it; `accountName` is their public profile name, '' with none. */
  readonly person?: boolean;
}

export type PlaceAnswer = { readonly ok: true; readonly placed: number } | Refusal;

export type PlacementsAnswer = { readonly ok: true; readonly homes: readonly Home[] } | Refusal;

export type WorldsOfAnswer =
  | {
      readonly ok: true;
      readonly worlds: readonly { readonly worldId: string; readonly accountId: string }[];
    }
  | Refusal;

export type HomeOfAnswer =
  | {
      readonly ok: true;
      readonly home: {
        readonly accountId: string;
        readonly accountName: string;
        readonly placedAt: string;
        /** Only its community's people enter it, and the city's list does not show it. */
        readonly private: boolean;
        readonly person?: boolean;
      } | null;
      /** The caller is a member or owner of the home organization, or the house. */
      readonly manage: boolean;
    }
  | Refusal;

export type PrivacyAnswer =
  { readonly ok: true; readonly worldId: string; readonly private: boolean } | Refusal;

const TEAM_EXISTS = 'SELECT 1 AS found FROM team_profiles WHERE account_id = ?1';

/** The line is written only when the world is not already where it is sent; it records where it left. */
const LOG_PLACEMENT = `
  INSERT INTO world_placement_log (world_id, account_id, from_account_id, placed_by, placed_at)
  SELECT ?1, ?2, (SELECT account_id FROM world_placements WHERE world_id = ?1), ?3, ?4
   WHERE NOT EXISTS (SELECT 1 FROM world_placements WHERE world_id = ?1 AND account_id = ?2)`;

const UPSERT_PLACEMENT = `
  INSERT INTO world_placements (world_id, account_id, placed_by, placed_at)
  VALUES (?1, ?2, ?3, ?4)
  ON CONFLICT (world_id) DO UPDATE
     SET account_id = excluded.account_id, placed_by = excluded.placed_by,
         placed_at = excluded.placed_at
   WHERE world_placements.account_id <> excluded.account_id`;

/** The same write for a world born private: no moment in which it is public. */
const UPSERT_BORN_PRIVATE = UPSERT_PLACEMENT.replace('placed_at)', 'placed_at, private)').replace(
  '?4)',
  '?4, 1)',
);

/** A world born private (2026-12-22) says so in the log; one already placed keeps its setting. */
const LOG_BORN_PRIVATE = `
  INSERT INTO world_privacy_log (world_id, private, changed_by, as_house, changed_at)
  SELECT ?1, 1, ?2, 1, ?3
   WHERE EXISTS (SELECT 1 FROM world_placements
                  WHERE world_id = ?1 AND private = 1 AND placed_at = ?3)
     AND NOT EXISTS (SELECT 1 FROM world_privacy_log WHERE world_id = ?1)`;

/** A world given to a person is private from that write, whatever it was before. */
const UPSERT_FOR_PERSON = UPSERT_BORN_PRIVATE.replace(
  'placed_at = excluded.placed_at',
  'placed_at = excluded.placed_at, private = 1',
);

/** Written only when that placement just made private a world the log did not call private. */
const LOG_PRIVATE_FOR_PERSON = `
  INSERT INTO world_privacy_log (world_id, private, changed_by, as_house, changed_at)
  SELECT ?1, 1, ?2, 1, ?3
   WHERE EXISTS (SELECT 1 FROM world_placements
                  WHERE world_id = ?1 AND private = 1 AND placed_at = ?3)
     AND coalesce((SELECT private FROM world_privacy_log
                    WHERE world_id = ?1 ORDER BY seq DESC LIMIT 1), 0) = 0`;

/** A person the site has seen, with no erasure under way. */
const PERSON_KNOWN = `
  SELECT 1 AS found
   WHERE (EXISTS (SELECT 1 FROM wallet_sign_ins WHERE wallet = ?1)
          OR EXISTS (SELECT 1 FROM account_wallets WHERE wallet = ?1))
     AND NOT EXISTS (SELECT 1 FROM personal_erasure_requests WHERE wallet = ?1)`;

const OWNS = 'SELECT 1 AS found FROM account_wallets WHERE account_id = ?1 AND wallet = ?2';

const PERSON_ACCOUNT = 'SELECT 1 AS found FROM account_wallets WHERE account_id = ?1';

/** A world that leaves an organization leaves the AIs that were chosen to live in it there (migration 0026). */
const SWEEP_AGENT_WORLDS = 'DELETE FROM team_agent_worlds WHERE world_id = ?1 AND account_id <> ?2';

/** The owner's name: the organization's, or the person's public profile name, or ''. */
const OWNED = `
    FROM world_placements AS p
    LEFT JOIN team_profiles AS t ON t.account_id = p.account_id
    LEFT JOIN account_wallets AS w ON w.account_id = p.account_id
    LEFT JOIN wallet_profiles AS f ON f.wallet = w.wallet`;
const OWNER_COLUMNS = `p.account_id, coalesce(t.name, f.name, '') AS name, p.placed_at,
         t.account_id IS NULL AS person`;

const SELECT_HOMES = `
  SELECT p.world_id, ${OWNER_COLUMNS}${OWNED}
   ORDER BY p.world_id`;

const IS_MEMBER = 'SELECT 1 AS found FROM team_members WHERE account_id = ?1 AND wallet = ?2';

const SELECT_WORLDS_OF =
  'SELECT world_id, account_id FROM world_placements WHERE account_id = ?1 ORDER BY world_id';

const SELECT_HOME = `
  SELECT ${OWNER_COLUMNS}, p.private,
         (w.wallet IS NOT NULL AND w.wallet IS ?2)
           OR EXISTS (SELECT 1 FROM team_members AS m
                       WHERE m.account_id = p.account_id AND m.wallet = ?2) AS member${OWNED}
   WHERE p.world_id = ?1`;

async function teamExists(db: TillDatabase, accountId: string): Promise<boolean> {
  const found = await db.prepare(TEAM_EXISTS).bind(accountId).first<Row>();
  return found !== null;
}

/**
 * `AccountDesk.placeWorld`: the house gives 1 to 50 worlds to one owner, an
 * organization (its account id) or a person (their wallet).
 */
export async function placeWorld(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentWorlds: unknown,
  sentAccount: unknown,
  now: Date,
  /** true: a world placed for the first time is private from that same write. */
  sentPrivate?: unknown,
): Promise<PlaceAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const worlds = readWorldIds(sentWorlds);
  const person = readWallet(sentAccount);
  const accountId =
    person === undefined ? readAccountId(sentAccount) : await personalAccountId(person);
  if (
    wallet === undefined ||
    house === undefined ||
    worlds === undefined ||
    accountId === undefined
  ) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(worlds === undefined ? [PLACEMENT_PROBLEMS.worlds] : []),
      ...(accountId === undefined ? [PLACEMENT_PROBLEMS.account] : []),
    );
  }
  if (!house) return refuse(PLACEMENT_PROBLEMS.notHouse);
  if (sentPrivate !== undefined && typeof sentPrivate !== 'boolean') {
    return refuse(PLACEMENT_PROBLEMS.private);
  }
  const born = person !== undefined || sentPrivate === true;
  if (person === undefined) {
    if (!(await teamExists(db, accountId))) return refuse(PLACEMENT_PROBLEMS.noAccount);
  } else if ((await db.prepare(PERSON_KNOWN).bind(person).first<Row>()) === null) {
    return refuse(PLACEMENT_PROBLEMS.noAccount);
  }
  const at = now.toISOString();
  const upsert =
    person !== undefined ? UPSERT_FOR_PERSON : born ? UPSERT_BORN_PRIVATE : UPSERT_PLACEMENT;
  const logBorn = person === undefined ? LOG_BORN_PRIVATE : LOG_PRIVATE_FOR_PERSON;
  const account =
    person === undefined
      ? []
      : [
          db.prepare(INSERT_PERSONAL).bind(accountId, at),
          db.prepare(INSERT_WALLET).bind(person, accountId),
        ];
  await db.batch([
    ...account,
    ...worlds.flatMap((worldId) => [
      db.prepare(LOG_PLACEMENT).bind(worldId, accountId, wallet, at),
      db.prepare(SWEEP_AGENT_WORLDS).bind(worldId, accountId),
      db.prepare(upsert).bind(worldId, accountId, wallet, at),
      // After the placement: the privacy log references it.
      ...(born ? [db.prepare(logBorn).bind(worldId, wallet, at)] : []),
    ]),
  ]);
  return { ok: true, placed: worlds.length };
}

/** `AccountDesk.placements`: where every placed world stands, to the house alone. */
export async function placements(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
): Promise<PlacementsAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  if (wallet === undefined || house === undefined) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
    );
  }
  if (!house) return refuse(PLACEMENT_PROBLEMS.notHouse);
  const { results } = await db.prepare(SELECT_HOMES).all<Row>();
  return {
    ok: true,
    homes: results.map((row) => ({
      worldId: text(row, 'world_id'),
      accountId: text(row, 'account_id'),
      accountName: String(row['name']),
      placedAt: instant(row, 'placed_at'),
      ...(cents(row, 'person') === 1 ? { person: true } : {}),
    })),
  };
}

/** `AccountDesk.worldsOf`: the worlds placed in one organization, to its members and the house. */
export async function worldsOf(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentAccount: unknown,
): Promise<WorldsOfAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const accountId = readAccountId(sentAccount);
  if (wallet === undefined || house === undefined || accountId === undefined) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(accountId === undefined ? [PLACEMENT_PROBLEMS.account] : []),
    );
  }
  const own = (await db.prepare(OWNS).bind(accountId, wallet).first<Row>()) !== null;
  if (house) {
    const known =
      (await teamExists(db, accountId)) ||
      (await db.prepare(PERSON_ACCOUNT).bind(accountId).first<Row>()) !== null;
    if (!known) return refuse(PLACEMENT_PROBLEMS.noAccount);
  } else if (!own && (await db.prepare(IS_MEMBER).bind(accountId, wallet).first<Row>()) === null) {
    return refuse(PLACEMENT_PROBLEMS.notMember);
  }
  const { results } = await db.prepare(SELECT_WORLDS_OF).bind(accountId).all<Row>();
  return {
    ok: true,
    worlds: results.map((row) => ({
      worldId: text(row, 'world_id'),
      accountId: text(row, 'account_id'),
    })),
  };
}

/**
 * `AccountDesk.homeOf`: the organization one world belongs to — public, the
 * name of an organization is not a secret of its members — and whether the
 * caller (a wallet, or nobody) may see the management part: a member, an
 * owner, or the house.
 */
export async function homeOf(
  db: TillDatabase,
  sentWorld: unknown,
  sentWallet: unknown,
  sentHouse: unknown,
): Promise<HomeOfAnswer> {
  const worldId = readWorldId(sentWorld);
  const anonymous = sentWallet === undefined || sentWallet === null;
  const wallet = anonymous ? null : readWallet(sentWallet);
  const house = sentHouse === null ? false : readHouse(sentHouse);
  if (worldId === undefined || wallet === undefined || house === undefined) {
    return refuse(
      ...(worldId === undefined ? [PLACEMENT_PROBLEMS.world] : []),
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
    );
  }
  const row = await db.prepare(SELECT_HOME).bind(worldId, wallet).first<Row>();
  if (row === null) return { ok: true, home: null, manage: house };
  return {
    ok: true,
    home: {
      accountId: text(row, 'account_id'),
      accountName: String(row['name']),
      placedAt: instant(row, 'placed_at'),
      private: cents(row, 'private') === 1,
      ...(cents(row, 'person') === 1 ? { person: true } : {}),
    },
    manage: house || cents(row, 'member') === 1,
  };
}

const SELECT_PLACEMENT = 'SELECT account_id, private FROM world_placements WHERE world_id = ?1';

const SET_PRIVATE =
  'UPDATE world_placements SET private = ?2 WHERE world_id = ?1 AND private <> ?2';

const LOG_PRIVACY = `
  INSERT INTO world_privacy_log (world_id, private, changed_by, as_house, changed_at)
  VALUES (?1, ?2, ?3, ?4, ?5)`;

/**
 * `AccountDesk.setWorldPrivacy`: one placed world becomes private or public.
 * The house may; anyone else needs `manage-organization` in the world's
 * organization. A world nobody placed has no community to keep it for, so it
 * is refused. Setting what it already is writes nothing.
 */
export async function setWorldPrivacy(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentWorld: unknown,
  sentPrivate: unknown,
  now: Date,
): Promise<PrivacyAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const worldId = readWorldId(sentWorld);
  const wanted = typeof sentPrivate === 'boolean' ? sentPrivate : undefined;
  if (
    wallet === undefined ||
    house === undefined ||
    worldId === undefined ||
    wanted === undefined
  ) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(worldId === undefined ? [PLACEMENT_PROBLEMS.world] : []),
      ...(wanted === undefined ? [PLACEMENT_PROBLEMS.private] : []),
    );
  }
  const placement = await db.prepare(SELECT_PLACEMENT).bind(worldId).first<Row>();
  if (placement === null) return refuse(PLACEMENT_PROBLEMS.unplaced);
  const owner = text(placement, 'account_id');
  if (!house && (await db.prepare(OWNS).bind(owner, wallet).first<Row>()) === null) {
    const entered = await enter(db, wallet, owner, false);
    if ('problems' in entered) return entered;
    const refused = lacking(entered, 'manage-organization');
    if (refused !== null) return refused;
  }
  if ((cents(placement, 'private') === 1) !== wanted) {
    const flag = wanted ? 1 : 0;
    await db.batch([
      db.prepare(SET_PRIVATE).bind(worldId, flag),
      db.prepare(LOG_PRIVACY).bind(worldId, flag, wallet, house ? 1 : 0, now.toISOString()),
    ]);
  }
  return { ok: true, worldId, private: wanted };
}
