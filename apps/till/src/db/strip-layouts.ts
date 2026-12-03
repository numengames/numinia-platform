/**
 * The strip of each person (2026-12-03), in migration 0029's
 * `wallet_strip_layouts`: one's own order of squares and folders, read and
 * replaced. Only the signed-in wallet reads or writes its own row —
 * numinia.com's route checks the session and passes its wallet, the till
 * re-reads every field (src/lib/strip-layouts.ts). A refusal is an answer
 * with problems in words, never a throw.
 */

import { readWallet } from '../lib/accounts';
import { STRIP_LAYOUT_PROBLEMS, readStripLayout, type StripEntry } from '../lib/strip-layouts';
import { PROBLEMS, refuse, type Refusal } from './accounts';
import { text, type Row, type TillDatabase } from './repository';

/** One's own strip, or null while one has never sorted it. */
export type StripLayoutAnswer =
  { readonly ok: true; readonly layout: readonly StripEntry[] | null } | Refusal;

const SELECT_LAYOUT = 'SELECT layout FROM wallet_strip_layouts WHERE wallet = ?1';

const UPSERT_LAYOUT = `
  INSERT INTO wallet_strip_layouts (wallet, layout, updated_at) VALUES (?1, ?2, ?3)
  ON CONFLICT (wallet) DO UPDATE SET layout = excluded.layout, updated_at = excluded.updated_at`;

/** `AccountDesk.stripLayout`: the wallet's own strip, or null while it has none. */
export async function stripLayout(
  db: TillDatabase,
  sentWallet: unknown,
): Promise<StripLayoutAnswer> {
  const wallet = readWallet(sentWallet);
  if (wallet === undefined) return refuse(PROBLEMS.wallet);
  const row = await db.prepare(SELECT_LAYOUT).bind(wallet).first<Row>();
  if (row === null) return { ok: true, layout: null };
  // What was written was read first; a row that no longer reads is as none.
  return { ok: true, layout: readStripLayout(JSON.parse(text(row, 'layout'))) ?? null };
}

/** `AccountDesk.setStripLayout`: the wallet's strip, replaced whole. */
export async function setStripLayout(
  db: TillDatabase,
  sentWallet: unknown,
  sentLayout: unknown,
  now: Date,
): Promise<StripLayoutAnswer> {
  const wallet = readWallet(sentWallet);
  const layout = readStripLayout(sentLayout);
  if (wallet === undefined || layout === undefined) {
    return refuse(
      ...(wallet === undefined ? [PROBLEMS.wallet] : []),
      ...(layout === undefined ? [STRIP_LAYOUT_PROBLEMS.layout] : []),
    );
  }
  await db.prepare(UPSERT_LAYOUT).bind(wallet, JSON.stringify(layout), now.toISOString()).run();
  return { ok: true, layout };
}
