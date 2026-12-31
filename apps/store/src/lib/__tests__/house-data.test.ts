import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { HouseRow } from '../house-data';

// The home files are gitignored and read through a build-time glob, so the test
// writes its own under unlikely names, imports the module fresh and removes them.
const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../data/casa');
const names = ['zz-test-a', 'zz-test-b', 'zz-test-c', 'zz-test-d'];
const team = (id: string, profiles: unknown[], members?: unknown[]) => ({
  team: { id, name: id, ...(members ? { members } : {}) },
  profiles,
  signIns: [],
});
const files: Record<string, unknown> = {
  'zz-test-a': {
    equipo: team(
      'acc-a',
      [
        { name: 'Ana', wallet: '0xABC' },
        { name: 'Bo', wallet: '0xDEF' },
      ],
      [{ wallet: '0x111' }],
    ),
    abiertaPor: 'Ana',
  },
  'zz-test-b': {
    equipo: team('acc-b', [{ name: 'Nobody' }], [{ wallet: '0xAAA' }]),
    abiertaPor: 'Else',
  },
  'zz-test-c': { equipo: team('acc-c', [{ name: 'X', wallet: 5 }]) },
  'zz-test-d': { meta: { a: 'b' } },
};

type HouseData = typeof import('../house-data');
let mod: HouseData;

beforeAll(async () => {
  mkdirSync(dir, { recursive: true });
  for (const n of names) writeFileSync(resolve(dir, `${n}.json`), JSON.stringify(files[n]));
  vi.resetModules();
  mod = await import(`../house-data?zz=${Date.now()}`);
});

afterAll(() => {
  for (const n of names) rmSync(resolve(dir, `${n}.json`), { force: true });
});

describe('house-data', () => {
  it('lists the homes on this machine', () => {
    for (const n of names) {
      expect(mod.HOUSE_IDS).toContain(n);
      expect(mod.isHouse(n)).toBe(true);
    }
    expect(mod.isHouse('nowhere')).toBe(false);
    expect(mod.isHouse('toString')).toBe(false);
  });

  it('returns a home or null, and an empty inventory for a community without one', () => {
    expect(mod.houseOf('zz-test-d')?.meta).toEqual({ a: 'b' });
    expect(mod.houseOf('nowhere')).toBeNull();
    expect(mod.inventoryOf('zz-test-d').meta).toEqual({ a: 'b' });
    expect(mod.inventoryOf('nowhere')).toBe(mod.EMPTY_HOUSE);
  });

  it('collects the teams and the till accounts of the homes with a team', () => {
    expect(mod.HOUSE_TEAMS.map((t) => t.team.id)).toEqual(
      expect.arrayContaining(['acc-a', 'acc-b', 'acc-c']),
    );
    expect(mod.HOUSE_ACCOUNTS['acc-a']).toBe('zz-test-a');
    expect(Object.values(mod.HOUSE_ACCOUNTS)).not.toContain('zz-test-d');
  });

  it('names the till accounts of the given communities only', () => {
    expect(mod.houseAccountsOf([{ id: 'zz-test-a' }, { id: 'zz-test-d' }])).toEqual({
      'acc-a': 'zz-test-a',
    });
    expect(mod.houseAccountsOf([])).toEqual({});
  });

  it('says who opened a home: the named owner, else the first member, else nobody', () => {
    expect(mod.houseOwner('zz-test-a')).toEqual({ wallet: '0xabc', account: 'acc-a' });
    expect(mod.houseOwner('zz-test-b')).toEqual({ wallet: '0xaaa', account: 'acc-b' });
    expect(mod.houseOwner('zz-test-c')).toBeNull();
    expect(mod.houseOwner('zz-test-d')).toBeNull();
    expect(mod.houseOwner('nowhere')).toBeNull();
  });

  it('lets a home be written to only where the home runs', () => {
    vi.stubEnv('DEV', true);
    expect(mod.writableHome('zz-test-a')).toBe(true);
    expect(mod.writableHome('nowhere')).toBe(false);
    vi.stubEnv('DEV', false);
    expect(mod.writableHome('zz-test-a')).toBe(false);
    vi.unstubAllEnvs();
  });

  it('reads a field as text', () => {
    const row: HouseRow = { s: 'a', n: 4, o: {} };
    expect(mod.txt(row, 's')).toBe('a');
    expect(mod.txt(row, 'n')).toBe('4');
    expect(mod.txt(row, 'o')).toBe('');
    expect(mod.txt(row, 'missing')).toBe('');
  });
});
