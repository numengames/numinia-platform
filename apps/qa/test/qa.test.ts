import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { keep, list, next, type Db } from '../src/desk';
import { aTexto, limpiar, sesion } from '../src/ficha';
import { sign, verify } from '../src/firma';
import worker, { handle, type Env } from '../src/worker';

function memoryDb(): Db {
  const sql = new DatabaseSync(':memory:');
  sql.exec(
    readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), '../migrations/0001_qa_sessions.sql'),
      'utf8',
    ),
  );
  const prepare = (q: string) => ({
    bind: (...v: unknown[]) => ({
      run: async () => sql.prepare(q).run(...(v as never[])),
      all: async <T>() => ({ results: sql.prepare(q).all(...(v as never[])) as T[] }),
      exec: () => sql.prepare(q).run(...(v as never[])),
    }),
  });
  return {
    prepare,
    batch: async (st) => {
      for (const s of st as { exec(): void }[]) s.exec();
    },
  };
}

const lista = [
  { clave: 'andar', titulo: 'Andar' },
  { clave: 'salto', titulo: 'Salto' },
];
const base = {
  id: '2026-12-11-0827',
  inicio: '2026-12-11T08:27:07Z',
  motor: { rama: 'qa/junta-ola', commit: '5570d5e1' },
  lista,
  aparatos: [
    {
      aparato: 'pc-rtx4080',
      mundo: 'Campo de pruebas, http://127.0.0.1:8880/x en /var/home/uruk/a.json',
      pruebas: [{ clave: 'andar', veredicto: 'pasa' as const }],
      probador: [
        { hora: '08:27', t: '2026-12-11T08:27:22Z', dice: 'tiembla la pantalla' },
        { hora: '08:30', t: '2026-12-11T08:30:00Z', dice: 'salta bien', tema: 'salto' },
      ],
    },
  ],
};
const s = sesion.parse(base);

describe('ficha', () => {
  it('cleans paths, local addresses and long text', () => {
    const c = limpiar('a http://localhost:1/x /home/u/f C:\\Users\\p\\f ' + 'z'.repeat(3000));
    expect(c).toContain('[local]');
    expect(c).toContain('[ruta]');
    expect(c).not.toContain('/home/u');
    expect(c.length).toBeLessThanOrEqual(2000);
    expect(s.aparatos[0]?.mundo).not.toContain('127.0.0.1');
  });
  it('writes the card as text, with and without notes, grouped by topic', () => {
    const withNotes = aTexto(s, { notas: true });
    expect(aTexto(s, { notas: true })).toContain('### Notas · Salto');
    expect(aTexto(s, { notas: true })).toContain('### Notas · sin tema');
    expect(aTexto(s, { notas: false })).not.toContain('Notas');
    expect(withNotes).toContain('abierta');
    const empty = sesion.parse({
      ...base,
      cerrada: '2026-12-11T09:00:00Z',
      aparatos: [{ aparato: 'x', pruebas: [], probador: [] }],
    });
    expect(aTexto(empty, { notas: true })).toContain('Sin veredictos todavía.');
    expect(
      aTexto(
        {
          ...s,
          aparatos: [{ ...s.aparatos[0]!, pruebas: [{ clave: 'zz', veredicto: 'no_pasa' }] }],
        },
        { notas: false },
      ),
    ).toContain('zz: no pasa');
  });
});

describe('firma', () => {
  it('accepts a good push and refuses the rest', async () => {
    const now = 1_800_000_000;
    const sig = await sign('k', now, 'body');
    expect(await verify('k', String(now), sig, 'body', now)).toBe('ok');
    expect(await verify(undefined, String(now), sig, 'body', now)).toBe('no-secret');
    expect(await verify('k', null, sig, 'body', now)).toBe('bad-timestamp');
    expect(await verify('k', 'x', sig, 'body', now)).toBe('bad-timestamp');
    expect(await verify('k', String(now - 400), sig, 'body', now)).toBe('stale');
    expect(await verify('k', String(now), sig, 'other', now)).toBe('bad-signature');
    expect(await verify('k', String(now), null, 'body', now)).toBe('bad-signature');
  });
});

describe('desk', () => {
  it('keeps, lists without notes by default, and says what is next', async () => {
    const db = memoryDb();
    expect(await next(db)).toBeNull();
    await keep(db, s, '2026-12-11T09:00:00Z');
    await keep(db, { ...s, cerrada: '2026-12-11T09:30:00Z' }, '2026-12-11T09:31:00Z');
    const quiet = await list(db, { notes: false, limit: 10 });
    expect(quiet).toHaveLength(1);
    expect(quiet[0]?.closedAt).toBe('2026-12-11T09:30:00Z');
    expect(quiet[0]?.card.aparatos[0]?.probador).toEqual([]);
    const loud = await list(db, { notes: true, limit: 10 });
    expect(loud[0]?.card.aparatos[0]?.probador).toHaveLength(2);
    expect(await next(db)).toEqual({ clave: 'salto', titulo: 'Salto' });
  });
});

describe('worker', () => {
  const env = (db: Db, secret?: string): Env =>
    secret ? { DB: db, QA_PUSH_SECRET: secret } : { DB: db };
  const now = 1_800_000_000_000;
  const push = async (body: string, extra: Record<string, string> = {}, secret = 'k') => {
    const ts = Math.floor(now / 1000);
    return new Request('https://qa.test/sesion', {
      method: 'POST',
      body,
      headers: {
        'x-qa-timestamp': String(ts),
        'x-qa-signature': await sign(secret, ts, body),
        ...extra,
      },
    });
  };
  it('answers each case', async () => {
    const db = memoryDb();
    const ok = await handle(await push(JSON.stringify(base)), env(db, 'k'), now);
    expect(ok.status).toBe(200);
    expect((await worker.fetch(new Request('https://qa.test/x'), env(db, 'k'))).status).toBe(404);
    expect((await handle(new Request('https://qa.test/otra'), env(db, 'k'), now)).status).toBe(404);
    expect((await handle(new Request('https://qa.test/sesion'), env(db, 'k'), now)).status).toBe(
      405,
    );
    expect((await handle(await push('x'.repeat(700_000)), env(db, 'k'), now)).status).toBe(413);
    expect((await handle(await push('{}'), env(db), now)).status).toBe(503);
    expect((await handle(await push('{}', {}, 'bad'), env(db, 'k'), now)).status).toBe(401);
    expect((await handle(await push('nope'), env(db, 'k'), now)).status).toBe(400);
    expect((await handle(await push('{}'), env(db, 'k'), now)).status).toBe(422);
  });
});
