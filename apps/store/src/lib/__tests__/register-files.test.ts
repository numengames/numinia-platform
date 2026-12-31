import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  assertInside,
  communitiesFolder,
  plainFile,
  RefusedPath,
  revisionOf,
  sameOrigin,
  writeSafely,
} from '../register-files';

let root: string;
let folder: string;
const one = () => join(folder, 'one.md');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'register-files-'));
  folder = communitiesFolder(root);
  mkdirSync(folder, { recursive: true });
  writeFileSync(one(), 'one');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('writing the register', () => {
  it('works on the source tree of this process unless told otherwise', () => {
    expect(communitiesFolder()).toBe(join(process.cwd(), 'src/content/communities'));
  });

  it('takes a write only from a page of the same origin', () => {
    const url = new URL('https://numinia.com/api/admin/community-file');
    const from = (origin?: string) =>
      new Request(url, { method: 'POST', headers: origin === undefined ? {} : { origin } });
    expect(sameOrigin(from('https://numinia.com'), url)).toBe(true);
    expect(sameOrigin(from('https://numinia.com.evil.example'), url)).toBe(false);
    expect(sameOrigin(from('null'), url)).toBe(false);
    expect(sameOrigin(from(), url)).toBe(false);
  });

  it('replaces a file whole, and makes the folder a new one needs', () => {
    writeSafely(folder, one(), 'two');
    expect(readFileSync(one(), 'utf8')).toBe('two');
    const fresh = join(folder, 'more', 'new.md');
    writeSafely(folder, fresh, 'new');
    expect(readFileSync(fresh, 'utf8')).toBe('new');
    expect(readdirSync(folder).filter((name) => name.startsWith('.'))).toEqual([]);
    expect(revisionOf('two')).toMatch(/^[0-9a-f]{16}$/);
    expect(revisionOf('two')).not.toBe(revisionOf('three'));
  });

  it('keeps the last good file when the new text does not pass, or cannot be put in place', () => {
    expect(() =>
      writeSafely(folder, one(), 'bad', () => {
        throw new Error('does not parse');
      }),
    ).toThrow('does not parse');
    expect(readFileSync(one(), 'utf8')).toBe('one');
    mkdirSync(join(folder, 'dir.md'));
    expect(() => writeSafely(folder, join(folder, 'dir.md'), 'x')).toThrow(RefusedPath);
    expect(readdirSync(folder).filter((name) => name.startsWith('.'))).toEqual([]);
  });

  it('never writes through a link, or outside the folder', () => {
    const outside = join(root, 'outside');
    mkdirSync(outside);
    writeFileSync(join(outside, 'secret.md'), 'kept');
    symlinkSync(join(outside, 'secret.md'), join(folder, 'link.md'));
    expect(() => writeSafely(folder, join(folder, 'link.md'), 'x')).toThrow(RefusedPath);
    symlinkSync(outside, join(folder, 'out'));
    expect(() => writeSafely(folder, join(folder, 'out', 'a.md'), 'x')).toThrow(RefusedPath);
    expect(() => writeSafely(folder, join(folder, '..', 'a.md'), 'x')).toThrow('leads out');
    expect(readdirSync(outside)).toEqual(['secret.md']);
    expect(readFileSync(join(outside, 'secret.md'), 'utf8')).toBe('kept');
    expect(() => assertInside(folder, folder)).not.toThrow();
    expect(plainFile(one())).toBe(true);
    expect(plainFile(join(folder, 'none.md'))).toBe(false);
  });
});
