/**
 * The desk's three moves over D1: keep a pushed session, list sessions, say
 * what check is next. Notes (the tester's voice) are kept in the card but
 * handed out only when the caller asks for them (the site asks only for
 * admins and super admins).
 */

import { aTexto, conVeredicto, siguiente, type Sesion } from './ficha';

export interface Db {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
      all<T>(): Promise<{ results: T[] }>;
    };
  };
  batch(statements: unknown[]): Promise<unknown>;
}

interface Row {
  id: string;
  device: string;
  started_at: string;
  closed_at: string | null;
  engine_commit: string;
  engine_branch: string;
  card: string;
}

/** Keeps (or rewrites) every device row of a session and the checklist. */
export async function keep(db: Db, s: Sesion, now: string): Promise<void> {
  const statements: unknown[] = [];
  for (const a of s.aparatos) {
    const one: Sesion = { ...s, aparatos: [a] };
    statements.push(
      db
        .prepare(
          `INSERT INTO qa_sessions (id, device, started_at, closed_at, engine_commit, engine_branch, card, text, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
           ON CONFLICT (id, device) DO UPDATE SET closed_at = ?4, engine_commit = ?5, engine_branch = ?6,
             card = ?7, text = ?8, updated_at = ?9`,
        )
        .bind(
          s.id,
          a.aparato,
          s.inicio,
          s.cerrada ?? null,
          s.motor.commit,
          s.motor.rama,
          JSON.stringify(one),
          aTexto(one, { notas: false }),
          now,
        ),
    );
  }
  statements.push(db.prepare('DELETE FROM qa_checklist').bind());
  s.lista.forEach((p, i) => {
    statements.push(
      db
        .prepare('INSERT INTO qa_checklist (position, key, title) VALUES (?1, ?2, ?3)')
        .bind(i, p.clave, p.titulo),
    );
  });
  await db.batch(statements);
}

export interface Listed {
  id: string;
  device: string;
  startedAt: string;
  closedAt: string | null;
  commit: string;
  branch: string;
  card: Sesion;
}

/** The latest sessions, newest first. Voice notes are dropped unless asked for. */
export async function list(db: Db, opts: { notes: boolean; limit: number }): Promise<Listed[]> {
  const { results } = await db
    .prepare(
      'SELECT id, device, started_at, closed_at, engine_commit, engine_branch, card FROM qa_sessions ORDER BY started_at DESC, device LIMIT ?1',
    )
    .bind(opts.limit)
    .all<Row>();
  return results.map((r) => {
    const card = JSON.parse(r.card) as Sesion;
    if (!opts.notes) card.aparatos = card.aparatos.map((a) => ({ ...a, probador: [] }));
    return {
      id: r.id,
      device: r.device,
      startedAt: r.started_at,
      closedAt: r.closed_at,
      commit: r.engine_commit,
      branch: r.engine_branch,
      card,
    };
  });
}

/** The first check of the engine's list with no verdict yet on the latest commit. */
export async function next(db: Db): Promise<{ clave: string; titulo: string } | null> {
  const latest = await db
    .prepare('SELECT card FROM qa_sessions ORDER BY started_at DESC LIMIT ?1')
    .bind(1)
    .all<{ card: string }>();
  const first = latest.results[0];
  if (!first) return null;
  const commit = (JSON.parse(first.card) as Sesion).motor.commit;
  const rows = await db
    .prepare('SELECT card FROM qa_sessions WHERE engine_commit = ?1')
    .bind(commit)
    .all<{ card: string }>();
  const done = new Set(
    rows.results.flatMap((r) => [...conVeredicto(JSON.parse(r.card) as Sesion)]),
  );
  const checklist = await db
    .prepare('SELECT key, title FROM qa_checklist ORDER BY position')
    .bind()
    .all<{ key: string; title: string }>();
  return siguiente(
    checklist.results.map((c) => ({ clave: c.key, titulo: c.title })),
    done,
  );
}
