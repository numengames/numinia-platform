/**
 * The signed FleetRelease record (fleet auto-update, story S4): the till
 * keeps what an Oracle's wallet signed and refuses to go backwards. It holds
 * no key; migration 0019's table only ever grows. Every argument comes from
 * numinia.com and is read as untrusted.
 */

import { readWallet } from '../lib/accounts';
import {
  RELEASE_ENGINE,
  RELEASE_PROBLEMS,
  readRelease,
  releaseSigner,
  type SignedRelease,
} from '../lib/fleet-release';
import { ORG_PROBLEMS, readHouse } from '../lib/organizations';
import { PROBLEMS, refuse, type Refusal } from './accounts';
import type { Row, TillDatabase } from './repository';

export type PublishAnswer =
  | {
      readonly ok: true;
      readonly seq: number;
      readonly image: string;
      readonly commit: string;
    }
  | Refusal;

/** The latest record, as machines read it, and when it was stored; `release` is null before the first. */
export type LatestAnswer = {
  readonly ok: true;
  readonly release: SignedRelease | null;
  readonly publishedAt: string | null;
};

/**
 * The signer ?7 is a wallet of the person ?8: one of their live keys, or their
 * own number while no key was ever recorded for that address (a session older
 * than the person tables).
 */
const SIGNS_FOR = `(
  EXISTS (SELECT 1 FROM person_keys
           WHERE method = 'wallet' AND key_id = ?7 AND person = ?8 AND revoked_at IS NULL)
  OR (?7 = ?8 AND NOT EXISTS
        (SELECT 1 FROM person_keys WHERE method = 'wallet' AND key_id = ?7)))`;

const SELECT_SIGNS_FOR = `SELECT 1 WHERE ${SIGNS_FOR.replaceAll('?7', '?1').replaceAll('?8', '?2')}`;

// One statement, so two publications at once cannot both pass: the row goes in
// only when no stored `seq` of this engine is as high as the new one, and the
// signer is still the publisher's.
const INSERT_RELEASE = `
  INSERT INTO fleet_releases
    (engine, seq, image, commit_sha, issued_at, signature, signer, published_by, published_at)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
   WHERE NOT EXISTS (SELECT 1 FROM fleet_releases WHERE engine = ?1 AND seq >= ?2)
     AND ${SIGNS_FOR}`;

const SELECT_LATEST = `
  SELECT engine, seq, image, commit_sha, issued_at, signature, published_at
    FROM fleet_releases WHERE engine = ?1 ORDER BY seq DESC LIMIT 1`;

/**
 * `FleetDesk.publish`: the house stores a record its Oracle signed. The
 * signature must be of a wallet of the publishing person, and `seq` greater than the
 * latest stored (volver atrás is a new record with a greater `seq`).
 */
export async function publishRelease(
  db: TillDatabase,
  sentWallet: unknown,
  sentHouse: unknown,
  sentRecord: unknown,
  now: Date,
): Promise<PublishAnswer> {
  const wallet = readWallet(sentWallet);
  const house = readHouse(sentHouse);
  const record = readRelease(sentRecord);
  if (wallet === undefined || house === undefined || record === undefined) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(house === undefined ? [ORG_PROBLEMS.house] : []),
      ...(record === undefined ? [RELEASE_PROBLEMS.record] : []),
    );
  }
  if (!house) return refuse(RELEASE_PROBLEMS.notHouse);
  const signer = await releaseSigner(record);
  if (signer === undefined) return refuse(RELEASE_PROBLEMS.signer);
  const own = await db.prepare(SELECT_SIGNS_FOR).bind(signer, wallet).all<Row>();
  if (own.results.length === 0) return refuse(RELEASE_PROBLEMS.signer);
  const { message, signature } = record;
  const { meta } = await db
    .prepare(INSERT_RELEASE)
    .bind(
      message.engine,
      message.seq,
      message.image,
      message.commit,
      message.issuedAt,
      signature,
      signer,
      wallet,
      now.toISOString(),
    )
    .run();
  if (meta.changes === 0) return refuse(RELEASE_PROBLEMS.stale);
  return { ok: true, seq: message.seq, image: message.image, commit: message.commit };
}

/** `FleetDesk.latest`: the highest-`seq` record, to anyone (it is public). */
export async function latestRelease(db: TillDatabase): Promise<LatestAnswer> {
  const { results } = await db.prepare(SELECT_LATEST).bind(RELEASE_ENGINE).all<Row>();
  const row = results[0];
  if (row === undefined) return { ok: true, release: null, publishedAt: null };
  return {
    ok: true,
    release: {
      message: {
        engine: RELEASE_ENGINE,
        image: String(row['image']),
        commit: String(row['commit_sha']),
        seq: Number(row['seq']),
        issuedAt: Number(row['issued_at']),
      },
      signature: String(row['signature']),
    },
    publishedAt: String(row['published_at']),
  };
}
