/**
 * The one door every script link goes through: a path of this origin or nothing.
 */

import { describe, expect, it } from 'vitest';
import { localPath } from '../local-path';

describe('localPath', () => {
  it.each([
    '/',
    '/es/panel/',
    '/ja/panel/?org=acc_t_games',
    '/panel/?org=a%20b',
    '/a//b',
    '/x#frag',
  ])('lets %s through, unchanged', (value) => {
    expect(localPath(value)).toBe(value);
  });

  it.each([
    ['empty', ''],
    ['relative', 'panel/'],
    ['dot-relative', './panel/'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['full URL', 'https://evil.example/panel/'],
    ['protocol-relative', '//evil.example/panel/'],
    ['backslash after the slash', '/\\evil.example/panel/'],
    ['tab hiding a second slash', '/\t/evil.example'],
    ['line break', '/panel/\nx'],
    ['space', '/pa nel/'],
    ['NUL', '/panel/\u0000'],
    ['DEL', '/panel/\u007f'],
    ['leading space', ' /panel/'],
  ])('refuses %s', (_label, value) => {
    expect(localPath(value)).toBeNull();
  });
});
