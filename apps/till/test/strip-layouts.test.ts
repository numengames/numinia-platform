/**
 * The strip of each person (2026-12-03): the order of the squares of their
 * communities and their folders, kept in migration 0029's
 * `wallet_strip_layouts` so it follows the account. The pure rules, the
 * table on the D1 shim, and the account desk as numinia.com's binding calls it.
 */

import { describe, expect, it } from 'vitest';
import { PROBLEMS } from '../src/db/accounts';
import {
  STRIP_FOLDER_NAME_MAX,
  STRIP_KEYS_MAX,
  STRIP_LAYOUT_PROBLEMS,
  readStripLayout,
} from '../src/lib/strip-layouts';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const PABLO = `0x${'ab'.repeat(20)}`;
const MARIA = `0x${'cd'.repeat(20)}`;
const ctx = {} as ExecutionContext;

function scene(): ReturnType<typeof migratedTill> & { readonly desk: AccountDesk } {
  const shim = migratedTill();
  return { ...shim, desk: new AccountDesk(ctx, { TILL_DB: shim.db }) };
}

const LAYOUT = [
  'org_numen',
  { folder: 'f-a1', name: '  Madrid ', items: ['org_merge', 'org_trg'] },
];

describe('the rules of a strip', () => {
  it('reads squares and folders, trimming a folder name', () => {
    expect(readStripLayout(LAYOUT)).toEqual([
      'org_numen',
      { folder: 'f-a1', name: 'Madrid', items: ['org_merge', 'org_trg'] },
    ]);
    expect(readStripLayout([])).toEqual([]);
    expect(readStripLayout([{ folder: 'f-b', name: '', items: ['x'] }])).toEqual([
      { folder: 'f-b', name: '', items: ['x'] },
    ]);
  });

  it('takes 200 squares and no more', () => {
    const keys = (n: number): string[] => Array.from({ length: n }, (_, index) => `k${index}`);
    expect(STRIP_KEYS_MAX).toBe(200);
    expect(readStripLayout(keys(200))).toHaveLength(200);
    expect(readStripLayout(keys(201))).toBeUndefined();
  });

  it('refuses what is out of shape', () => {
    for (const bad of [
      'org_numen',
      null,
      ['org numen'],
      ['a', 'a'],
      ['a', { folder: 'f-a', name: '', items: ['a'] }],
      [{ folder: 'f-a', name: '', items: [] }],
      [{ folder: 'f-a', name: '', items: 'a' }],
      [{ folder: 'F-A', name: '', items: ['a'] }],
      [{ folder: 7, name: '', items: ['a'] }],
      [
        { folder: 'f-a', name: '', items: ['a'] },
        { folder: 'f-a', name: '', items: ['b'] },
      ],
      [{ folder: 'f-a', name: 'x'.repeat(STRIP_FOLDER_NAME_MAX + 1), items: ['a'] }],
      [{ folder: 'f-a', name: 'a\u0007b', items: ['a'] }],
      [{ folder: 'f-a', name: 3, items: ['a'] }],
      [['a']],
      [5],
    ]) {
      expect(readStripLayout(bad)).toBeUndefined();
    }
  });
});

describe('the account desk keeps each wallet its strip', () => {
  it('nothing until the wallet sorts it', async () => {
    const { desk } = scene();
    expect(await desk.stripLayout(PABLO)).toEqual({ ok: true, layout: null });
  });

  it('saves, replaces and reads back its own, and nobody else’s', async () => {
    const { desk, sqlite } = scene();
    const saved = await desk.setStripLayout(PABLO, LAYOUT);
    expect(saved).toEqual({
      ok: true,
      layout: ['org_numen', { folder: 'f-a1', name: 'Madrid', items: ['org_merge', 'org_trg'] }],
    });
    expect(await desk.stripLayout(PABLO)).toEqual(saved);
    expect(await desk.stripLayout(MARIA)).toEqual({ ok: true, layout: null });
    expect(await desk.setStripLayout(PABLO, ['org_trg'])).toEqual({
      ok: true,
      layout: ['org_trg'],
    });
    expect(await desk.stripLayout(PABLO)).toEqual({ ok: true, layout: ['org_trg'] });
    const count = sqlite.prepare('SELECT COUNT(*) AS n FROM wallet_strip_layouts').get();
    expect(Number(count?.['n'])).toBe(1);
  });

  it('a row that no longer reads is as none', async () => {
    const { desk, sqlite } = scene();
    sqlite
      .prepare('INSERT INTO wallet_strip_layouts VALUES (?, ?, ?)')
      .run(PABLO, '["a","a"]', '2026-12-03T20:00:00.000Z');
    expect(await desk.stripLayout(PABLO)).toEqual({ ok: true, layout: null });
  });

  it('refuses a wallet or a layout out of shape, in words', async () => {
    const { desk } = scene();
    expect(await desk.stripLayout('0xABC')).toEqual({ ok: false, problems: [PROBLEMS.wallet] });
    expect(await desk.setStripLayout('0xABC', 'x')).toEqual({
      ok: false,
      problems: [PROBLEMS.wallet, STRIP_LAYOUT_PROBLEMS.layout],
    });
    expect(await desk.setStripLayout(PABLO, ['a', 'a'])).toEqual({
      ok: false,
      problems: [STRIP_LAYOUT_PROBLEMS.layout],
    });
    expect(await desk.setStripLayout('0xABC', [])).toEqual({
      ok: false,
      problems: [PROBLEMS.wallet],
    });
  });

  it('the table refuses what is not a list', () => {
    const { sqlite } = scene();
    expect(() =>
      sqlite
        .prepare('INSERT INTO wallet_strip_layouts VALUES (?, ?, ?)')
        .run(PABLO, '{"a":1}', '2026-12-03T20:00:00.000Z'),
    ).toThrow();
  });
});
