// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 Numen Games S.L.
import { describe, expect, it } from 'vitest';
import {
  MAX_RESTORE_EPOCH,
  NO_CLOSURE_LOG,
  closureKey,
  closureLogFor,
  kvClosureLog,
  parseRestoreEpoch,
  restoreStatus,
  sessionGeneration,
  sha256Hex,
  type Closure,
  type ClosureStore,
} from '../src/lib/restore';

const hash = 'a'.repeat(64);
const at = '2026-12-19T13:00:00.000Z';
const closures: Closure[] = [
  { kind: 'erasure', walletHash: hash, at },
  { kind: 'token-revoked', accountId: 'acc_1', agentId: 'bot', at },
  { kind: 'member-removed', accountId: 'acc_1', walletHash: hash, at },
  { kind: 'invitation-accepted', invitationId: 'inv_1', at },
  { kind: 'invitation-revoked', invitationId: 'inv_2', at },
];

/** A KV namespace in memory that pages by `size` and keeps what `put` was given. */
function memoryStore(size: number, bad?: { name: string; metadata: unknown }) {
  const entries = new Map<string, unknown>();
  const store: ClosureStore = {
    async put(key, _value, options) {
      entries.set(key, options.metadata);
    },
    async list(options) {
      const names = [...entries.keys()].sort();
      if (bad !== undefined) names.push(bad.name);
      const start = options.cursor === undefined ? 0 : Number(options.cursor);
      const page = names.slice(start, start + size);
      const done = start + size >= names.length;
      return {
        keys: page.map((name) => ({
          name,
          metadata: name === bad?.name ? bad.metadata : entries.get(name),
        })),
        list_complete: done,
        ...(done ? {} : { cursor: String(start + size) }),
      };
    },
  };
  return { store, entries };
}

describe('parseRestoreEpoch', () => {
  it('is 0 when unset or empty, and the whole number otherwise', () => {
    expect(parseRestoreEpoch(undefined)).toBe(0);
    expect(parseRestoreEpoch('')).toBe(0);
    expect(parseRestoreEpoch('0')).toBe(0);
    expect(parseRestoreEpoch('7')).toBe(7);
    expect(parseRestoreEpoch(7)).toBe(7);
    expect(parseRestoreEpoch(String(MAX_RESTORE_EPOCH))).toBe(MAX_RESTORE_EPOCH);
  });

  it('fails closed on anything else', () => {
    for (const bad of [
      'abc',
      '-1',
      '1.5',
      '01',
      '+1',
      ' 1',
      '1 ',
      '1e3',
      '2147483648',
      '99999999999',
      -1,
      1.5,
      MAX_RESTORE_EPOCH + 1,
      Number.NaN,
      null,
      true,
      {},
      [],
    ]) {
      expect(() => parseRestoreEpoch(bad)).toThrow('RESTORE_EPOCH');
    }
  });
});

describe('sessionGeneration', () => {
  const stored = 'b'.repeat(40);

  it('shows the stored generation under epoch 0', async () => {
    expect(await sessionGeneration(stored, 0)).toBe(stored);
  });

  it('shows another 40-hex value under a later epoch, different for each epoch', async () => {
    const one = await sessionGeneration(stored, 1);
    const two = await sessionGeneration(stored, 2);
    expect(one).toMatch(/^[0-9a-f]{40}$/);
    expect(new Set([stored, one, two]).size).toBe(3);
    expect(await sessionGeneration(stored, 1)).toBe(one);
  });
});

describe('sha256Hex', () => {
  it('is the SHA-256 of the text', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('closureKey', () => {
  it('isolates distinct erasure cutoffs, but not retries of the same cutoff', () => {
    expect(closures.map(closureKey)).toEqual([
      `closure:erasure:${hash}:${at}`,
      'closure:token:acc_1:bot',
      `closure:member:acc_1:${hash}`,
      'closure:invitation:inv_1',
      'closure:invitation:inv_2',
    ]);
    expect(closureKey({ kind: 'invitation-accepted', invitationId: 'inv_1', at: 'later' })).toBe(
      closureKey({ kind: 'invitation-revoked', invitationId: 'inv_1', at }),
    );
  });
});

describe('the closure log', () => {
  it('keeps nothing without a binding', async () => {
    expect(closureLogFor({})).toBe(NO_CLOSURE_LOG);
    expect(NO_CLOSURE_LOG.enabled).toBe(false);
    await NO_CLOSURE_LOG.record(closures[0] as Closure);
    expect(await NO_CLOSURE_LOG.list()).toEqual([]);
  });

  it('keeps each closure once and lists them all across pages', async () => {
    const { store, entries } = memoryStore(2);
    const log = closureLogFor({ CLOSURES: store });
    expect(log.enabled).toBe(true);
    for (const closure of closures) await log.record(closure);
    await log.record(closures[0] as Closure);
    expect(entries.size).toBe(5);
    const listed = await log.list();
    expect(listed).toHaveLength(5);
    expect(listed).toEqual(expect.arrayContaining(closures));
  });

  it('lists one page when the namespace answers it whole', async () => {
    const { store } = memoryStore(10);
    const log = kvClosureLog(store);
    await log.record(closures[3] as Closure);
    expect(await log.list()).toEqual([closures[3]]);
  });

  it('stops on a record it does not understand, rather than skip it', async () => {
    for (const metadata of [
      undefined,
      null,
      { kind: 'erasure' },
      { kind: 'other', at },
      { ...closures[0], wallet: '0x1' },
    ]) {
      const { store } = memoryStore(10, { name: 'closure:zzz', metadata });
      await expect(kvClosureLog(store).list()).rejects.toThrow('unreadable record closure:zzz');
    }
  });

  it('still reads an existing erasure under its original subject key', async () => {
    const { store } = memoryStore(10, { name: `closure:erasure:${hash}`, metadata: closures[0] });
    expect(await kvClosureLog(store).list()).toEqual([closures[0]]);
  });

  it('rejects a mismatched key and a malformed cutoff', async () => {
    for (const metadata of [closures[0], { ...closures[0], at: 'invalid' }]) {
      const { store } = memoryStore(10, { name: `closure:erasure:${hash}:invalid`, metadata });
      await expect(kvClosureLog(store).list()).rejects.toThrow('unreadable');
    }
  });

  it('rejects incomplete pagination without a cursor', async () => {
    const store: ClosureStore = {
      put: async () => undefined,
      list: async () => ({ keys: [], list_complete: false }),
    };
    await expect(kvClosureLog(store).list()).rejects.toThrow('incomplete');
  });

  it('stops at a repeated cursor rather than accepting or looping over partial results', async () => {
    let calls = 0;
    const store: ClosureStore = {
      put: async () => undefined,
      list: async () => ({ keys: [], list_complete: ++calls > 2, cursor: 'again' }),
    };
    await expect(kvClosureLog(store).list()).rejects.toThrow('incomplete');
    expect(calls).toBe(2);
  });
});

describe('restoreStatus', () => {
  it('says the epoch and whether a log is bound; an invalid epoch is named, not hidden', () => {
    const { store } = memoryStore(1);
    expect(restoreStatus({})).toEqual({ restoreEpoch: 0, closures: 'none' });
    expect(restoreStatus({ RESTORE_EPOCH: '4', CLOSURES: store })).toEqual({
      restoreEpoch: 4,
      closures: 'kv',
    });
    expect(restoreStatus({ RESTORE_EPOCH: 'x' })).toEqual({
      restoreEpoch: 'invalid',
      closures: 'none',
    });
  });
});
