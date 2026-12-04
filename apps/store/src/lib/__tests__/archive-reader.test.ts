/**
 * A community's archive read inside the platform: the index and its files →
 * pages, links that stay in the platform, the Codex or the forge, and texts
 * cleaned for reading.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CODEX_HOME,
  archiveCommunities,
  archiveReader,
  coverLink,
  communitiesOf,
  forgeHref,
  isManual,
  joinPath,
  pageHref,
  pickTree,
  routeOf,
  readerFrom,
  resolveLink,
  slugOf,
  treesFrom,
  type ArchiveReader,
  type ArchiveTree,
} from '../archive-reader';

const SOURCE = {
  site: 'https://numinia.org',
  forge: 'http://127.0.0.1:3300',
  repo: 'numengames/numinia-archive',
  ref: 'main',
};

const INDEX = {
  documents: [
    {
      kind: 'document',
      url: '/standards/std-009-which-rule-wins',
      title: 'Which rule wins',
      id: 'STD-009',
      series: 'standards',
      status: 'draft',
      updated: '2026-10-12',
      license: 'CC0-1.0',
      source: 'standards/STD-009-which-rule-wins.md',
    },
    {
      kind: 'document',
      url: '/agents',
      title: 'Agents — Index',
      series: 'agents',
      source: 'agents/INDEX.md',
    },
    {
      kind: 'document',
      url: '/objects/check',
      id: 'OBJ-1',
      series: 'objects',
      source: 'objects/check.md',
    },
    {
      kind: 'document',
      url: '/manual/00-introduction',
      title: 'Intro',
      source: 'lore/manual/00.md',
    },
    {
      kind: 'document',
      url: '/lore/codex/en/glossary',
      title: 'Glossary',
      source: 'lore/codex/en/glossary.md',
    },
  ],
  views: [
    { kind: 'view', url: '/', sources: ['standards/STD-009-which-rule-wins.md'] },
    {
      kind: 'view',
      url: '/core',
      sources: ['standards/', 'standards/STD-009-which-rule-wins.md', 3],
    },
    { kind: 'view', url: '/core/pri-001-welcome' },
    { kind: 'view', url: '/standards', sources: [] },
    { kind: 'view', url: '/manual' },
    { kind: 'view', url: '/manual/00-introduction' },
  ],
};

const TEXTS: Record<string, string> = {
  'docs/standards/std-009-which-rule-wins':
    '---\nid: STD-009\n---\n\n<!--\nSPDX\n-->\n\n# Which rule wins\n\nBody [a](/core).\n',
  'docs/agents': '# Agents\n',
  'views/index':
    '<!-- generated -->\n\n> Generated from `x`.\n\n# The archive, by section\n\nHello.\n',
  'views/core': '# The core\n\nText.\n',
  'views/core/pri-001-welcome': '# Welcome\n',
  'views/standards': '# Standards\n',
};

const tree = (over: Partial<ArchiveTree> & { index?: unknown } = {}): ArchiveTree => ({
  index: INDEX,
  source: SOURCE,
  texts: Object.fromEntries(
    Object.entries(TEXTS).map(([key, body]) => [key, () => Promise.resolve(body)]),
  ),
  ...over,
});

const reader = (): ArchiveReader => {
  const made = readerFrom('numen-games', tree());
  if (made === null) throw new Error('the test archive must read');
  return made;
};

describe('addresses', () => {
  it('names a page by its slug: the home is empty, the manual is the Codex’s', () => {
    expect(slugOf('/')).toBe('');
    expect(slugOf('/home.md')).toBe('');
    expect(slugOf('/missions/mis-161.md')).toBe('missions/mis-161');
    expect(slugOf('/core/')).toBe('core');
    expect(isManual('manual')).toBe(true);
    expect(isManual('manual/00-introduction')).toBe(true);
    expect(isManual('manuals')).toBe(false);
  });

  it('draws the platform’s and the forge’s addresses', () => {
    const r = reader();
    expect(pageHref(r, '')).toBe('/es/communities/numen-games/archivo/');
    expect(pageHref(r, 'core')).toBe('/es/communities/numen-games/archivo/core/');
    // A locale's code never sits in an address as it is: the routing would take it for a locale.
    expect(routeOf('lore/codex/en/glossary')).toBe('lore/codex/_en/glossary');
    expect(routeOf('pt-br/x')).toBe('_pt-br/x');
    expect(routeOf('en')).toBe('_en');
    expect(routeOf('lore/english/en-gb')).toBe('lore/english/en-gb');
    expect(pageHref(r, 'lore/codex/en/glossary')).toBe(
      '/es/communities/numen-games/archivo/lore/codex/_en/glossary/',
    );
    expect(forgeHref(r, 'lore/a b.md')).toBe(
      'http://127.0.0.1:3300/numengames/numinia-archive/src/branch/main/lore/a%20b.md',
    );
    expect(joinPath('a/b', '../c.md')).toBe('a/c.md');
    expect(joinPath('', './x//y')).toBe('x/y');
    expect(joinPath('a', '../../c.md')).toBeUndefined();
  });
});

describe('readerFrom', () => {
  it('reads the pages: documents and views, the manual left to the Codex', () => {
    const r = reader();
    expect([...r.pages.keys()].filter((slug) => slug !== '').sort()).toEqual([
      'agents',
      'core',
      'core/pri-001-welcome',
      'lore/codex/en/glossary',
      'objects/check',
      'standards',
      'standards/std-009-which-rule-wins',
    ]);
    expect(r.pages.get('objects/check')).toMatchObject({ title: 'OBJ-1', kind: 'document' });
    expect(r.pages.get('agents')).toMatchObject({ id: undefined, status: undefined });
    expect(r.pages.get('core')).toMatchObject({
      kind: 'view',
      sources: ['standards/', 'standards/STD-009-which-rule-wins.md'],
    });
    expect(r.pages.get('core/pri-001-welcome')).toMatchObject({ sources: [] });
    expect(r.source).toEqual(SOURCE);
    expect(r.bySource.get('agents/INDEX.md')).toBe('agents');
  });

  it('names a document by its slug when the row says nothing', () => {
    const lone = { ...INDEX, documents: [{ url: '/x/y', source: 'x/y.md' }] };
    expect(readerFrom('c', tree({ index: lone }))?.pages.get('x/y')).toMatchObject({
      title: 'x/y',
    });
  });

  it('refuses what is malformed', () => {
    const bad = (index: unknown, source: unknown = SOURCE) =>
      readerFrom('c', tree({ index, source }));
    expect(bad(null)).toBeNull();
    expect(bad(INDEX, null)).toBeNull();
    expect(bad(INDEX, { ...SOURCE, site: 'http://numinia.org' })).toBeNull();
    expect(bad(INDEX, { ...SOURCE, site: 'https://numinia.org/' })).toBeNull();
    expect(bad(INDEX, { ...SOURCE, forge: 'ftp://x' })).toBeNull();
    expect(bad(INDEX, { ...SOURCE, repo: 'one' })).toBeNull();
    expect(bad(INDEX, { ...SOURCE, ref: 'a b' })).toBeNull();
    expect(bad({ documents: [] })).toBeNull();
    expect(bad({ views: [] })).toBeNull();
    expect(bad({ documents: [], views: [] })).toBeNull();
    expect(bad({ documents: ['x'], views })).toBeNull();
    expect(bad({ documents: [{ url: 'x', source: 'x.md' }], views })).toBeNull();
    expect(bad({ documents: [{ url: '/x' }], views })).toBeNull();
    expect(bad({ documents: [{ url: '/', source: 'x.md' }], views })).toBeNull();
    expect(bad({ documents: [{ url: '/a b', source: 'x.md' }], views })).toBeNull();
    expect(
      bad({
        documents: [
          { url: '/x', source: 'x.md' },
          { url: '/x', source: 'y.md' },
        ],
        views,
      }),
    ).toBeNull();
    expect(bad({ documents: [], views: ['x'] })).toBeNull();
    expect(bad({ documents: [], views: [{ url: 'x' }] })).toBeNull();
    expect(bad({ documents: [], views: [{ url: '/' }, { url: '/a b' }] })).toBeNull();
    expect(
      bad({ documents: [{ url: '/x', source: 'x.md' }], views: [{ url: '/' }, { url: '/x' }] }),
    ).toBeNull();
  });
});

const views = [{ url: '/' }];

describe('resolveLink', () => {
  const r = reader();
  const go = (href: string, from?: string) => resolveLink(r, href, from);

  it('keeps an anchor and a mail address as they are', () => {
    expect(go('#strategy')).toEqual({ href: '#strategy', external: false });
    expect(go('mailto:hola@x.com')).toEqual({ href: 'mailto:hola@x.com', external: false });
  });

  it('opens a page of the archive in the platform, however it is written', () => {
    const here = '/es/communities/numen-games/archivo/core/';
    expect(go('/core')).toEqual({ href: here, external: false });
    expect(go('/core/')).toEqual({ href: here, external: false });
    expect(go('/core.md')).toEqual({ href: here, external: false });
    expect(go('https://numinia.org/core#a')).toEqual({ href: `${here}#a`, external: false });
    expect(go('/core?x=1#a')).toEqual({ href: `${here}#a`, external: false });
    expect(go('/')).toEqual({ href: '/es/communities/numen-games/archivo/', external: false });
    expect(go('/home.md')).toEqual({
      href: '/es/communities/numen-games/archivo/',
      external: false,
    });
    expect(go('https://numinia.org')).toEqual({
      href: '/es/communities/numen-games/archivo/',
      external: false,
    });
  });

  it('sends the role-playing manual to the Codex', () => {
    expect(go('/manual')).toEqual({ href: CODEX_HOME, external: false });
    expect(go('/manual/03-character-creation.md')).toEqual({ href: CODEX_HOME, external: false });
  });

  it('leaves an unknown page of the site where it is, for a new tab', () => {
    expect(go('/updates/')).toEqual({ href: 'https://numinia.org/updates/', external: true });
    expect(go('https://numinia.org/corpus/x?y=1')).toEqual({
      href: 'https://numinia.org/corpus/x?y=1',
      external: true,
    });
  });

  it('leaves another site where it is', () => {
    expect(go('https://www.iso.org/standard/1.html')).toEqual({
      href: 'https://www.iso.org/standard/1.html',
      external: true,
    });
    expect(go('//cdn.example.com/x')).toEqual({ href: '//cdn.example.com/x', external: true });
    expect(go('https://github.com/OpenChain-Project/x')).toEqual({
      href: 'https://github.com/OpenChain-Project/x',
      external: true,
    });
  });

  it('turns a file of the archive’s repository on GitHub into its page or the forge', () => {
    const base = 'https://github.com/numengames/numinia-archive';
    expect(go(`${base}/blob/main/standards/STD-009-which-rule-wins.md#a`)).toEqual({
      href: '/es/communities/numen-games/archivo/standards/std-009-which-rule-wins/#a',
      external: false,
    });
    expect(go(`${base}/tree/main/machine/checks`)).toEqual({
      href: 'http://127.0.0.1:3300/numengames/numinia-archive/src/branch/main/machine/checks',
      external: true,
    });
    expect(go(`${base}/blob/main/lore/a%20b.md?plain=1`).href).toBe(
      'http://127.0.0.1:3300/numengames/numinia-archive/src/branch/main/lore/a%20b.md',
    );
    expect(go(`${base}/blob/main/lore/%E0.md`).href).toContain('/src/branch/main/lore/');
    expect(go(base)).toEqual({
      href: 'http://127.0.0.1:3300/numengames/numinia-archive',
      external: true,
    });
    expect(go(`${base}/issues/3`)).toEqual({
      href: 'http://127.0.0.1:3300/numengames/numinia-archive',
      external: true,
    });
  });

  it('resolves a relative link against the file it is written in', () => {
    expect(go('../standards/STD-009-which-rule-wins.md', 'agents/INDEX.md')).toEqual({
      href: '/es/communities/numen-games/archivo/standards/std-009-which-rule-wins/',
      external: false,
    });
    expect(go('pablo/PERSON.md', 'agents/INDEX.md')).toEqual({
      href: 'http://127.0.0.1:3300/numengames/numinia-archive/src/branch/main/agents/pablo/PERSON.md',
      external: true,
    });
    expect(go('x.md#a', 'top.md').href).toBe(
      'http://127.0.0.1:3300/numengames/numinia-archive/src/branch/main/x.md',
    );
    expect(go('../../x.md', 'agents/INDEX.md')).toEqual({ href: '../../x.md', external: true });
    // A view has no file: a relative address is read as an address of the site.
    expect(go('core')).toEqual({
      href: '/es/communities/numen-games/archivo/core/',
      external: false,
    });
  });
});

describe('an archive kept only in the forge', () => {
  const FORGE_ONLY = {
    forge: 'http://127.0.0.1:3300',
    repo: 'numen-games-nwos-orgs/org-vic',
    ref: 'main',
  };
  const index = {
    documents: [
      { url: '/canon/c-001', title: 'Mission', series: 'canon', source: 'canon/C-001.md' },
    ],
    views: [{ url: '/' }, { url: '/canon', sources: ['canon/'] }],
  };
  const made = readerFrom('vic', tree({ index, source: FORGE_ONLY }));
  if (made === null) throw new Error('the forge-only archive must read');

  it('reads with no site of its own', () => {
    expect(made.source.site).toBeUndefined();
    expect(made.pages.get('canon/c-001')).toMatchObject({ kind: 'document', series: 'canon' });
  });

  it('sends an unknown address to the file in the forge, and opens the pages it has', () => {
    expect(resolveLink(made, '/canon/c-001')).toEqual({
      href: '/es/communities/vic/archivo/canon/c-001/',
      external: false,
    });
    expect(resolveLink(made, '/worlds/vic/mundo.json')).toEqual({
      href: 'http://127.0.0.1:3300/numen-games-nwos-orgs/org-vic/src/branch/main/worlds/vic/mundo.json',
      external: true,
    });
    expect(resolveLink(made, 'C-002.md', 'canon/C-001.md').href).toBe(
      'http://127.0.0.1:3300/numen-games-nwos-orgs/org-vic/src/branch/main/canon/C-002.md',
    );
  });

  it('still refuses a site that is not one', () => {
    expect(readerFrom('vic', tree({ index, source: { ...FORGE_ONLY, site: 3 } }))).toBeNull();
  });
});

describe('the cover’s links', () => {
  it('opens a line of the cover on its page here, or where it points', () => {
    const r = reader();
    expect(coverLink(r, 'https://numinia.org/core')).toEqual({
      href: '/es/communities/numen-games/archivo/core/',
      external: false,
    });
    expect(coverLink(r, 'https://numinia.org/missions/mis-1')).toEqual({
      href: 'https://numinia.org/missions/mis-1',
      external: true,
    });
    expect(coverLink(null, 'https://numinia.org/core')).toEqual({
      href: 'https://numinia.org/core',
      external: true,
    });
  });
});

describe('the files', () => {
  const load = () => Promise.resolve('x');

  it('gathers each community’s index, source and texts', async () => {
    const trees = treesFrom(
      {
        '../../fixtures/archive-reader/a/index.json': { i: 1 },
        '../../fixtures/archive-reader/a/source.json': { s: 1 },
        '../../fixtures/archive-reader/b/index.json': { i: 2 },
        '../../fixtures/archive-reader/a/notes.json': { n: 1 },
        '../../elsewhere/index.json': 1,
      },
      {
        '../../fixtures/archive-reader/a/docs/x/y.md': load,
        '../../fixtures/archive-reader/a/views/index.md': load,
        '../../fixtures/archive-reader/c/docs/z.md': load,
        '../../fixtures/archive-reader/a/readme.md': load,
      },
    );
    expect([...trees.keys()].sort()).toEqual(['a', 'b', 'c']);
    expect(trees.get('a')).toMatchObject({ index: { i: 1 }, source: { s: 1 } });
    expect(Object.keys(trees.get('a')?.texts ?? {}).sort()).toEqual(['docs/x/y', 'views/index']);
    expect(trees.get('b')?.texts).toEqual({});
    expect(await trees.get('a')?.texts['docs/x/y']?.()).toBe('x');
  });

  it('prefers the fetched archive, unless the snapshot is forced', () => {
    const real = new Map([
      ['a', tree({ index: 'real' })],
      ['r', tree()],
    ]);
    const fixture = new Map([
      ['a', tree({ index: 'fixture' })],
      ['f', tree()],
    ]);
    expect(pickTree('a', false, real, fixture)?.index).toBe('real');
    expect(pickTree('a', true, real, fixture)?.index).toBe('fixture');
    expect(pickTree('r', false, real, fixture)).toBeDefined();
    expect(pickTree('r', true, real, fixture)).toBeUndefined();
    expect(pickTree('f', false, real, fixture)).toBeDefined();
    expect(pickTree('x', false, real, fixture)).toBeUndefined();
    expect(communitiesOf(false, real, fixture)).toEqual(['a', 'f', 'r']);
    expect(communitiesOf(true, real, fixture)).toEqual(['a', 'f']);
  });
});

describe('the committed snapshot', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reads Numen Games’ archive, and no archive for a community with none', () => {
    vi.stubEnv('DATA_SOURCE', 'fixture');
    vi.stubEnv('CODEX_SOURCE', '');
    expect(archiveCommunities()).toEqual(['numen-games']);
    const r = archiveReader('numen-games');
    expect(r).not.toBeNull();
    expect(archiveReader('numen-games')).toBe(r);
    expect(archiveReader('active-inference')).toBeNull();
    expect(archiveReader('active-inference')).toBeNull();
    // The cover's reader holds no texts.
    expect(Object.keys((r as ArchiveReader).texts)).toEqual([]);
    // The snapshot's home and a document of it are there, and its links resolve.
    expect((r as ArchiveReader).pages.get('')).toMatchObject({ kind: 'view' });
    expect((r as ArchiveReader).pages.get('standards/std-009-which-rule-wins')).toMatchObject({
      kind: 'document',
      title: 'Which rule wins',
    });
    expect(coverLink(r, 'https://numinia.org/standards/std-009-which-rule-wins')).toEqual({
      href: '/es/communities/numen-games/archivo/standards/std-009-which-rule-wins/',
      external: false,
    });
  });

  it('reads the fetched archive too when the desk asks for it', () => {
    vi.stubEnv('DATA_SOURCE', 'fixture');
    vi.stubEnv('CODEX_SOURCE', 'lore');
    expect(archiveCommunities()).toContain('numen-games');
    const r = archiveReader('numen-games');
    expect(r).not.toBeNull();
    // Fetched or not (CI has no .lore), the home is there.
    expect(r?.pages.has('')).toBe(true);
  });
});
