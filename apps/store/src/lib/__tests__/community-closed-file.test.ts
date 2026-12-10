/**
 * `closed.json` (D-131, local trial): read and written next to the register, in a folder of the
 * test's own. Absent or broken, it reads as nothing; with no entries, no file is left.
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readClosedFile, writeClosedFile } from '../community-closed-file';

let dir = '';
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'closed-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('readClosedFile', () => {
  it('reads nothing from a folder with no file, and nothing from a file that is not JSON', async () => {
    expect(await readClosedFile(join(dir, 'absent'))).toEqual({});
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'closed.json'), 'not json');
    expect(await readClosedFile(dir)).toEqual({});
  });

  it('reads the entries by shape', async () => {
    await writeFile(
      join(dir, 'closed.json'),
      JSON.stringify({ vic: { published: true, requestedAt: '2026-12-09T10:00:00.000Z' }, bad: 1 }),
    );
    expect(await readClosedFile(dir)).toEqual({
      vic: { published: true, requestedAt: '2026-12-09T10:00:00.000Z' },
    });
  });
});

describe('writeClosedFile', () => {
  it('writes the entries sorted by id, and reads them back', async () => {
    await writeClosedFile(dir, { vic: { published: false }, adigital: { published: true } });
    const text = await readFile(join(dir, 'closed.json'), 'utf8');
    expect(Object.keys(JSON.parse(text) as object)).toEqual(['adigital', 'vic']);
    expect(text.endsWith('\n')).toBe(true);
    expect(await readClosedFile(dir)).toEqual({
      adigital: { published: true },
      vic: { published: false },
    });
  });

  it('leaves no file when there is nothing to remember, absent or not', async () => {
    await writeClosedFile(dir, {});
    await writeClosedFile(dir, { vic: { published: true } });
    await writeClosedFile(dir, {});
    expect(await readClosedFile(dir)).toEqual({});
    await expect(readFile(join(dir, 'closed.json'), 'utf8')).rejects.toThrow();
  });
});
