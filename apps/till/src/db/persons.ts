/**
 * Who a key belongs to. A person has a number that never changes and any
 * number of keys; signing in asks for the person of a key, and everything
 * else in the till is kept under the number.
 */

import { sha256Hex } from '../lib/restore';
import { readMemberWallet, readPerson } from '../lib/accounts';
import { refuse, type Refusal } from './accounts';
import type { Row, TillDatabase } from './repository';

export type SignInPersonAnswer = { readonly ok: true; readonly person: string } | Refusal;

export const PERSON_PROBLEMS = {
  key: 'key must be a wallet key: method wallet, alg secp256k1 and a lowercase 0x address',
  revoked: 'this key was withdrawn',
  number: 'person must be a person number',
  names: 'names must be a list of at most 200 person numbers or lowercase wallets',
} as const;

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** A new person number: `per_` and 128 random bits. */
function newNumber(): string {
  return `per_${randomHex(16)}`;
}

function randomHex(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Whether the address ?1 already is somebody: the tables migration 0044 seeds
 * from, a pending erasure, or a block (?5 is the address's hash), which a new
 * number would escape.
 */
const HAS_ROWS = `(
  EXISTS (SELECT 1 FROM persons WHERE number = ?1)
  OR EXISTS (SELECT 1 FROM account_wallets WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM wallet_sign_ins WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM team_members WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM wallet_profiles WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM wallet_strip_layouts WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM community_follows WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM ritual_rsvps WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM community_requests WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM team_agents WHERE responsible_wallet = ?1)
  OR EXISTS (SELECT 1 FROM device_sessions WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM wallet_session_epochs WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM personal_erasure_requests WHERE wallet = ?1)
  OR EXISTS (SELECT 1 FROM account_blocks WHERE wallet_hash = ?5 AND blocked = 1))`;

/** The number the address takes if nobody holds it yet: its own, or the new one ?2. */
const NUMBER = `CASE WHEN ${HAS_ROWS} THEN ?1 ELSE ?2 END`;

/** A key seen before, live or withdrawn, never makes a person again. */
const UNSEEN = `NOT EXISTS (SELECT 1 FROM person_keys WHERE method = 'wallet' AND key_id = ?1)`;

const INSERT_PERSON = `
  INSERT INTO persons (number, created_at)
  SELECT ${NUMBER}, ?3 WHERE ${UNSEEN} AND ?4 IS NOT NULL
  ON CONFLICT (number) DO NOTHING`;

const INSERT_KEY = `
  INSERT INTO person_keys (id, person, method, alg, key_id, created_at)
  SELECT ?4, ${NUMBER}, 'wallet', 'secp256k1', ?1, ?3 WHERE ${UNSEEN}`;

const SELECT_HOLDER = `
  SELECT person FROM person_keys
   WHERE method = 'wallet' AND key_id = ?1 AND revoked_at IS NULL`;

/**
 * `AccountDesk.signInPerson`: the person of a key whose signature the caller
 * has verified, made the first time the key is seen. One batch, so two
 * sign-ups at once make one person.
 */
export async function signInPerson(
  db: TillDatabase,
  method: unknown,
  alg: unknown,
  keyId: unknown,
  now: Date,
): Promise<SignInPersonAnswer> {
  if (method !== 'wallet' || alg !== 'secp256k1') return refuse(PERSON_PROBLEMS.key);
  if (typeof keyId !== 'string' || !ADDRESS.test(keyId)) return refuse(PERSON_PROBLEMS.key);
  const values = [keyId, newNumber(), now.toISOString(), randomHex(16), await sha256Hex(keyId)];
  const results = await db.batch<{ person: string }>([
    db.prepare(INSERT_PERSON).bind(...values),
    db.prepare(INSERT_KEY).bind(...values),
    db.prepare(SELECT_HOLDER).bind(keyId),
  ]);
  const person = results[2]?.results[0]?.person;
  return person === undefined ? refuse(PERSON_PROBLEMS.revoked) : { ok: true, person };
}

/**
 * `AccountDesk.ensurePerson`: the person of a number that comes with no key, made if there is
 * none. The owner of an installed copy is the only one: they enter from its icon.
 */
export async function ensurePerson(
  db: TillDatabase,
  sent: unknown,
  now: Date,
): Promise<SignInPersonAnswer> {
  const person = readPerson(sent);
  if (person === undefined) return refuse(PERSON_PROBLEMS.number);
  await db
    .prepare('INSERT INTO persons (number, created_at) VALUES (?1, ?2) ON CONFLICT DO NOTHING')
    .bind(person, now.toISOString())
    .run();
  return { ok: true, person };
}

const SELECT_MEMBER = `SELECT 1 FROM team_members WHERE account_id = ?1 AND wallet = ?2`;

const SELECT_KEYS = `
  SELECT person, revoked_at FROM person_keys WHERE method = 'wallet' AND key_id = ?1`;

const SELECT_PERSON = `SELECT 1 FROM persons WHERE number = ?1`;

/**
 * Whose a wallet someone typed is: who holds it as a live key, or the address
 * itself when nobody ever did (signing in adopts it). A withdrawn key is
 * nobody's, unless the address is also a person's number.
 */
export async function holderOf(db: TillDatabase, wallet: string): Promise<string | undefined> {
  const { results } = await db.prepare(SELECT_KEYS).bind(wallet).all<Row>();
  const live = results.find((row) => row['revoked_at'] === null);
  if (live !== undefined) return String(live['person']);
  if (results.length === 0) return wallet;
  const numbered = await db.prepare(SELECT_PERSON).bind(wallet).all<Row>();
  return numbered.results.length > 0 ? wallet : undefined;
}

/**
 * The member a request names: the number an organization lists, or a wallet
 * someone typed, taken to its person. A member listed by that very address
 * comes first, so their row can still be changed and removed.
 */
export async function memberNumber(
  db: TillDatabase,
  accountId: unknown,
  sent: unknown,
): Promise<string | undefined> {
  const wallet = readMemberWallet(sent);
  if (wallet === undefined) return readPerson(sent);
  if (typeof accountId === 'string') {
    const listed = await db.prepare(SELECT_MEMBER).bind(accountId, wallet).all<Row>();
    if (listed.results.length > 0) return wallet;
  }
  return holderOf(db, wallet);
}

/** Whom a name belongs to, and the wallets that sign for them now, oldest first. */
export interface KeyedPerson {
  readonly name: string;
  /** Null when the name is a wallet its person withdrew and nobody's number. */
  readonly person: string | null;
  readonly wallets: readonly string[];
  /** Those of `wallets` that are somebody else's number: a rank kept there is not theirs. */
  readonly numbered: readonly string[];
}
export type PersonKeysAnswer =
  { readonly ok: true; readonly people: readonly KeyedPerson[] } | Refusal;

const NAMES_MAX = 200;

/** Every wallet key, withdrawn ones too, of the names and of whoever holds them. */
const SELECT_KEYED = `
  WITH named AS (SELECT value FROM json_each(?1))
  SELECT person, key_id, revoked_at,
         person <> key_id AND EXISTS (SELECT 1 FROM persons WHERE number = key_id) AS numbered
    FROM person_keys
   WHERE method = 'wallet' AND (
     key_id IN (SELECT value FROM named)
     OR person IN (SELECT value FROM named)
     OR person IN (SELECT person FROM person_keys
                    WHERE method = 'wallet' AND revoked_at IS NULL
                      AND key_id IN (SELECT value FROM named)))
   ORDER BY created_at, id`;

const SELECT_NUMBERED = `
  SELECT number FROM persons WHERE number IN (SELECT value FROM json_each(?1))`;

/**
 * `AccountDesk.personKeys`: for each name, a person number or a wallet, whom it
 * belongs to (as `holderOf`) and their live wallets. It only reads.
 */
export async function personKeys(db: TillDatabase, sent: unknown): Promise<PersonKeysAnswer> {
  if (!Array.isArray(sent) || sent.length > NAMES_MAX) return refuse(PERSON_PROBLEMS.names);
  const names = sent.flatMap((name) => readPerson(name) ?? []);
  if (names.length !== sent.length) return refuse(PERSON_PROBLEMS.names);
  const asked = JSON.stringify(names);
  const [keys, numbered] = await db.batch<Row>([
    db.prepare(SELECT_KEYED).bind(asked),
    db.prepare(SELECT_NUMBERED).bind(asked),
  ]);
  const rows = (keys?.results ?? []).map((row) => ({
    person: String(row['person']),
    wallet: String(row['key_id']),
    live: row['revoked_at'] === null,
    numbered: row['numbered'] === 1,
  }));
  const numbers = new Set((numbered?.results ?? []).map((row) => String(row['number'])));
  return {
    ok: true,
    people: names.map((name) => {
      const seen = rows.filter(({ wallet }) => wallet === name);
      const holder = seen.find(({ live }) => live)?.person;
      const person = holder ?? (seen.length === 0 || numbers.has(name) ? name : null);
      const own = rows.filter((row) => row.live && row.person === person);
      return {
        name,
        person,
        wallets: own.map((row) => row.wallet),
        numbered: own.filter((row) => row.numbered).map((row) => row.wallet),
      };
    }),
  };
}
