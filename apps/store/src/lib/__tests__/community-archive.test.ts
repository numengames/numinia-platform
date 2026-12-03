/**
 * A community's archive by shelves: the page of a community that publishes a
 * machine index of its files (Numen Games, numinia.org) shows its shelves
 * and links every document out to where it is published.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SHELF_ORDER,
  archiveFixtureForced,
  archiveFrom,
  communityArchive,
  fileOf,
  onArchive,
} from '../community-archive';

const doc = { id: 'RPT-001', title: 'A report', url: '/reports/rpt-001', updated: '2026-01-02' };
const file = (shelves: unknown, extra: Record<string, unknown> = {}) => ({
  site: 'https://numinia.org',
  read: '2026-12-03',
  shelves,
  ...extra,
});

describe('archiveFrom', () => {
  it('orders the shelves as a reader walks them, unknown ones last by name', () => {
    const archive = archiveFrom(
      file([
        { series: 'zeta', count: 1, documents: [] },
        { series: 'reports', count: 3, documents: [doc] },
        { series: 'alpha', count: 1, documents: [] },
        { series: 'principles', count: 2, documents: [] },
      ]),
    );
    expect(archive!.shelves.map((shelf) => shelf.series)).toEqual([
      'principles',
      'reports',
      'alpha',
      'zeta',
    ]);
    expect(SHELF_ORDER).toContain('decisions');
  });

  it('counts every document and links each one and each shelf to the archive', () => {
    const archive = archiveFrom(
      file([
        {
          series: 'reports',
          count: 3,
          documents: [doc, { id: 'RPT-002', title: 'B', url: '/reports/b' }],
        },
        { series: 'principles', count: 2, documents: [] },
      ]),
    )!;
    expect(archive.documents).toBe(5);
    expect(archive.host).toBe('numinia.org');
    expect(archive.read).toBe('2026-12-03');
    const reports = archive.shelves[1]!;
    expect(reports.href).toBe('https://numinia.org/reports');
    expect(reports.documents[0]).toEqual({
      id: 'RPT-001',
      title: 'A report',
      href: 'https://numinia.org/reports/rpt-001',
      updated: '2026-01-02',
    });
    expect(reports.documents[1]!.updated).toBeUndefined();
  });

  it.each([
    ['nothing', undefined],
    ['a string', 'x'],
    ['a site that is not https', file([], { site: 'http://numinia.org' })],
    ['a site with a path', file([], { site: 'https://numinia.org/x' })],
    ['no site', file([], { site: 7 })],
    ['no reading day', file([], { read: 7 })],
    ['shelves that are not a list', file('x')],
    ['a shelf that is not an object', file(['x'])],
    ['a shelf with no series', file([{ count: 1, documents: [] }])],
    ['a series that is not a plain name', file([{ series: '../x', count: 1, documents: [] }])],
    ['a shelf with no count', file([{ series: 'reports', documents: [] }])],
    ['a shelf with no documents', file([{ series: 'reports', count: 1 }])],
    ['a document that is not an object', file([{ series: 'reports', count: 1, documents: [1] }])],
    [
      'a document with no id',
      file([{ series: 'reports', count: 1, documents: [{ ...doc, id: 1 }] }]),
    ],
    [
      'a document with no title',
      file([{ series: 'reports', count: 1, documents: [{ ...doc, title: 1 }] }]),
    ],
    [
      'a document with no address',
      file([{ series: 'reports', count: 1, documents: [{ ...doc, url: 1 }] }]),
    ],
    [
      'a document on another host',
      file([{ series: 'reports', count: 1, documents: [{ ...doc, url: '//evil.example/x' }] }]),
    ],
    [
      'a document with a full address',
      file([
        { series: 'reports', count: 1, documents: [{ ...doc, url: 'https://evil.example/x' }] },
      ]),
    ],
  ])('answers null for %s', (_name, raw) => {
    expect(archiveFrom(raw)).toBeNull();
  });
});

describe('archiveFixtureForced', () => {
  it('forces the fixture on hermetic data unless the fetched texts were asked for', () => {
    expect(archiveFixtureForced({ DATA_SOURCE: 'fixture' })).toBe(true);
    expect(archiveFixtureForced({ DATA_SOURCE: 'fixture', CODEX_SOURCE: 'lore' })).toBe(false);
    expect(archiveFixtureForced({ DATA_SOURCE: 'network' })).toBe(false);
    expect(archiveFixtureForced({})).toBe(false);
  });
});

describe('fileOf', () => {
  it('finds a community file by its id and nothing for another', () => {
    const files = {
      '../../fixtures/archive/numen-games.json': 1,
      '../../fixtures/archive/games.json': 2,
    };
    expect(fileOf(files, 'numen-games')).toBe(1);
    expect(fileOf(files, 'games')).toBe(2);
    expect(fileOf(files, 'cps')).toBeUndefined();
  });
});

describe('communityArchive', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reads the committed snapshot of Numen Games on hermetic data', () => {
    vi.stubEnv('DATA_SOURCE', 'fixture');
    vi.stubEnv('CODEX_SOURCE', '');
    const archive = communityArchive('numen-games')!;
    expect(archive.site).toBe('https://numinia.org');
    expect(archive.shelves.map((shelf) => shelf.series)).toEqual([
      'principles',
      'decisions',
      'reports',
    ]);
    expect(archive.documents).toBe(7);
  });

  it('reads an archive when the fetched texts are asked for, fetched or not', () => {
    vi.stubEnv('DATA_SOURCE', 'fixture');
    vi.stubEnv('CODEX_SOURCE', 'lore');
    expect(communityArchive('numen-games')!.site).toBe('https://numinia.org');
  });

  it('answers null for a community that publishes no index', () => {
    expect(communityArchive('cps')).toBeNull();
  });
});

describe('onArchive', () => {
  it('tells a link into the archive from one elsewhere', () => {
    const archive = archiveFrom(file([]))!;
    expect(onArchive(archive, 'https://numinia.org')).toBe(true);
    expect(onArchive(archive, 'https://numinia.org/reports/rpt-019')).toBe(true);
    expect(onArchive(archive, 'https://numinia.org.evil.example/')).toBe(false);
    expect(onArchive(archive, 'https://numen.games/en')).toBe(false);
  });
});
