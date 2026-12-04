/**
 * A community's archive built from the markdown files of a forge repository:
 * reading one file, the series, books and sections, links and text twins.
 */

import { describe, expect, it } from 'vitest';
import {
  FOLDERS,
  ROOT_FILES,
  ROOT_LABEL,
  SECTIONS,
  archivePages,
  bookMarkdown,
  buildArchive,
  demoteHeadings,
  forgeFile,
  frontMatter,
  headerStatus,
  isTemplate,
  leadOf,
  pageHref,
  readFile,
  resolveDocLink,
  sectionId,
  segmentOf,
  seriesMarkdown,
  type Archive,
  type RepoFile,
  type RepoSource,
} from '../archive-repo';

const SOURCE: RepoSource = { forge: 'https://forge.test', repo: 'org-acme/acme', ref: 'main' };

const file = (path: string, raw: string): RepoFile => ({ path, raw });

const FILES: readonly RepoFile[] = [
  file(
    'README.md',
    '<!-- banner -->\n# Acme\n\nAcme makes **things** — see [the canon](canon/C-001-a.md).\n\n- a list\n',
  ),
  file('GOVERNANCE.md', '# Governance\n\n> Status: **Foundational** | v1\n\nWho decides.\n'),
  file('notes.md', 'Just notes, no heading.\n'),
  file('home.md', '# Home note\n\nA root file called home.\n'),
  file('data.json', '{}'),
  file('canon/C-002-vision.md', '# C-002 — Vision\n\n> Status: **Foundational** | x\n\nSee you.\n'),
  file('canon/C-001-mission.md', '<!-- one -->\n<!-- two -->\n# Mission\n\n## Why\n\nBecause.\n'),
  file('canon/_template.md', '# template'),
  file('_drafts/x.md', '# draft'),
  file(
    'protocols/P-001-deploy.md',
    [
      '---',
      'title: Deploy `safely`',
      'id: PRO-001',
      'status: Active',
      'updated: 2026-12-04T10:00:00Z',
      'version: 1.2',
      'license: CC0-1.0',
      'section: knowledge and QUALITY',
      'book: handbook',
      'book_order: 2',
      'tags: [a, b]',
      'empty: ""',
      '---',
      '# Ignored heading',
      '',
      'Body.',
    ].join('\n'),
  ),
  file(
    'protocols/P-002-rollback.md',
    '---\nbook: handbook\nbook_order: 1\nsection: Nowhere\n---\nNo heading here.\n',
  ),
  file('protocols/P-003-other.md', '---\nbook: handbook\nbook_order: soon\n---\n# Other\n'),
  file('protocols/P-004-extra.md', '---\nbook: Field notes\n---\n# Extra\n'),
  file('operations/ops.md', '<!--\n> Status: **Draft** | c\n-->\n# Ops\n'),
  file('Weird Folder/Doc One.md', '# Doc One\n'),
  file('Weird Folder/Alpha.md', '# Alpha\n'),
  file('zeta/z.md', '---\nsection: Finance\n---\n# Z\n'),
  file('beta/b.md', '---\nsection: Finance\n---\n# B\n'),
  file('en/hello.md', '# Hello\n'),
  file('Docs/a.md', '# A upper\n'),
  file('docs/a.md', '# A lower\n'),
  file('worlds/w.MD', '# World\n'),
];

const archive = (files: readonly RepoFile[] = FILES): Archive =>
  buildArchive({ community: 'acme', name: 'Acme', source: SOURCE, files });

describe('tables', () => {
  it('maps every folder and root file to one of the ten sections', () => {
    const names = SECTIONS.map((section) => section.name);
    expect(names).toHaveLength(10);
    for (const folder of Object.values(FOLDERS)) expect(names).toContain(folder.section);
    for (const section of Object.values(ROOT_FILES)) expect(names).toContain(section);
  });
});

describe('frontMatter', () => {
  it('reads plain pairs, lower-cases keys and leaves out lists, maps and blanks', () => {
    const { meta, body } = frontMatter(
      '---\nTitle: Hello\nnum: 3\nlist: [a]\nmap:\n  a: 1\nflag: true\nblank: " "\n---\nBody\n',
    );
    expect(meta).toEqual({ title: 'Hello', num: '3' });
    expect(body).toBe('Body\n');
  });

  it('accepts a BOM, CRLF and a closing line at the end of the file', () => {
    const { meta, body } = frontMatter('\uFEFF---\r\ntitle: A\r\n---');
    expect(meta).toEqual({ title: 'A' });
    expect(body).toBe('');
  });

  it('returns the text untouched (minus a BOM) when there is no header', () => {
    expect(frontMatter('\uFEFF# Hi')).toEqual({ meta: {}, body: '# Hi' });
    expect(frontMatter('plain')).toEqual({ meta: {}, body: 'plain' });
  });

  it('ignores a header that is not valid YAML or not a map', () => {
    expect(frontMatter('---\n: : [\n---\nx').meta).toEqual({});
    expect(frontMatter('---\n- a\n- b\n---\nx')).toEqual({ meta: {}, body: 'x' });
    expect(frontMatter('---\njust text\n---\nx').meta).toEqual({});
    expect(frontMatter('---\n\n---\nx').meta).toEqual({});
  });
});

describe('headerStatus', () => {
  it('reads the mould status line', () => {
    expect(headerStatus('> Status: **Foundational** | v1')).toBe('Foundational');
    expect(headerStatus('intro\n> status: Draft')).toBe('Draft');
  });

  it('is undefined when there is none', () => {
    expect(headerStatus('Nothing here')).toBeUndefined();
  });
});

describe('readFile', () => {
  it('drops header, leading comments and the first heading', () => {
    const read = readFile(
      '---\nid: X-1\n---\n<!-- a -->\n<!-- b -->\n\n# `Title` **bold** ##\n\nText\n',
    );
    expect(read.meta).toEqual({ id: 'X-1' });
    expect(read.heading).toBe('Title bold');
    expect(read.markdown).toBe('Text\n');
  });

  it('keeps the text when there is no heading', () => {
    const read = readFile('\n\nNo heading\n## Later\n');
    expect(read.heading).toBeUndefined();
    expect(read.markdown).toBe('No heading\n## Later\n');
  });
});

describe('leadOf', () => {
  it('takes the first paragraph as plain words', () => {
    expect(leadOf('Hello [link](x.md)\n> second  line\n\nOther')).toBe('Hello link second line');
  });

  it('skips headings, fences, tables, rules, lists, html and empty blocks', () => {
    const text = [
      '# Title',
      '```js\ncode\n```',
      '| a | b |',
      '---',
      '- item',
      '1. item',
      '<div>',
      '   ',
      '**',
      'Real paragraph',
    ].join('\n\n');
    expect(leadOf(text)).toBe('Real paragraph');
  });

  it('is empty when nothing qualifies', () => {
    expect(leadOf('')).toBe('');
    expect(leadOf('# Only a heading')).toBe('');
  });
});

describe('small helpers', () => {
  it('isTemplate: a leading underscore on any segment', () => {
    expect(isTemplate('_x.md')).toBe(true);
    expect(isTemplate('a/_b/c.md')).toBe(true);
    expect(isTemplate('a/b_c.md')).toBe(false);
  });

  it('segmentOf: lower case, address characters only, never empty', () => {
    expect(segmentOf('Weird Folder')).toBe('weird-folder');
    expect(segmentOf('..Name--')).toBe('name');
    expect(segmentOf('***')).toBe('x');
  });

  it('sectionId slugs the name', () => {
    expect(sectionId('Strategy and governance')).toBe('strategy-and-governance');
    expect(sectionId('-Hi!-')).toBe('hi');
  });

  it('pageHref and forgeFile', () => {
    expect(pageHref('acme', '')).toBe('/es/communities/acme/archivo/');
    expect(pageHref('acme', 'canon/c-001')).toBe('/es/communities/acme/archivo/canon/c-001/');
    expect(forgeFile(SOURCE, 'a b/é.md')).toBe(
      'https://forge.test/org-acme/acme/src/branch/main/a%20b/%C3%A9.md',
    );
  });
});

describe('buildArchive', () => {
  const built = archive();
  const doc = (path: string) => {
    const found = built.docs.find((entry) => entry.path === path);
    if (found === undefined) throw new Error(`no doc ${path}`);
    return found;
  };

  it('keeps markdown documents only, skipping templates and the README', () => {
    const paths = built.docs.map((entry) => entry.path);
    expect(paths).not.toContain('README.md');
    expect(paths).not.toContain('data.json');
    expect(paths).not.toContain('canon/_template.md');
    expect(paths).not.toContain('_drafts/x.md');
    expect(built.total).toBe(built.docs.length);
    expect(built.community).toBe('acme');
    expect(built.name).toBe('Acme');
    expect(built.source).toBe(SOURCE);
  });

  it('builds the home from the README', () => {
    expect(built.readme?.path).toBe('README.md');
    expect(built.lead).toBe('Acme makes things — see the canon.');
  });

  it('has no readme and an empty lead without one', () => {
    const none = archive([file('a.md', '# A')]);
    expect(none.readme).toBeUndefined();
    expect(none.lead).toBe('');
  });

  it('reads the header of a document', () => {
    const protocol = doc('protocols/P-001-deploy.md');
    expect(protocol).toMatchObject({
      title: 'Deploy `safely`',
      id: 'PRO-001',
      series: 'protocols',
      status: 'Active',
      updated: '2026-12-04',
      version: '1.2',
      license: 'CC0-1.0',
      section: 'Knowledge and quality',
      book: 'handbook',
      bookOrder: 2,
      slug: 'protocols/p-001-deploy',
      markdown: 'Body.',
    });
  });

  it('falls back: title from heading then file name, id from the name, status from the line', () => {
    expect(doc('canon/C-002-vision.md')).toMatchObject({
      title: 'C-002 — Vision',
      id: 'C-002',
      status: 'Foundational',
      section: 'Strategy and governance',
    });
    expect(doc('protocols/P-002-rollback.md')).toMatchObject({
      title: 'P-002-rollback',
      id: 'P-002',
      status: undefined,
      updated: undefined,
      version: undefined,
      license: undefined,
      section: 'Operations',
      bookOrder: 1,
    });
    expect(doc('notes.md')).toMatchObject({ title: 'notes', id: undefined, series: '' });
  });

  it('takes a status found only in the raw text (inside a comment)', () => {
    expect(doc('operations/ops.md').status).toBe('Draft');
  });

  it('places root files by name, unknown ones nowhere', () => {
    expect(doc('GOVERNANCE.md')).toMatchObject({
      section: 'Strategy and governance',
      status: 'Foundational',
      series: '',
    });
    expect(doc('notes.md').section).toBeUndefined();
  });

  it('ignores a book order that is not a number', () => {
    expect(doc('protocols/P-003-other.md').bookOrder).toBeUndefined();
    expect(doc('protocols/P-004-extra.md').bookOrder).toBeUndefined();
  });

  it('makes addresses unique and safe', () => {
    const slugs = built.docs.map((entry) => entry.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(doc('home.md').slug).toBe('home-2');
    expect(doc('en/hello.md').slug).toBe('_en/hello');
    expect(doc('Weird Folder/Doc One.md').slug).toBe('weird-folder/doc-one');
    expect(doc('worlds/w.MD').slug).toBe('worlds/w');
    // Files are walked in name order: the lower-case folder comes first.
    expect(doc('docs/a.md').slug).toBe('docs/a');
    expect(doc('Docs/a.md').slug).toBe('docs/a-2');
  });

  it('builds the series, in the reader order and then by name', () => {
    expect(built.series.map((entry) => entry.folder)).toEqual([
      'canon',
      'protocols',
      'operations',
      'worlds',
      'en',
      'beta',
      'docs',
      'Docs',
      'Weird Folder',
      'zeta',
    ]);
    const canon = built.series[0];
    expect(canon).toMatchObject({
      slug: 'canon',
      label: 'Canon',
      line: FOLDERS['canon']?.line,
      section: 'Strategy and governance',
    });
    expect(canon?.docs.map((entry) => entry.id)).toEqual(['C-001', 'C-002']);
    const weird = built.series.find((entry) => entry.folder === 'Weird Folder');
    expect(weird).toMatchObject({
      slug: 'weird-folder',
      label: 'Weird Folder',
      line: 'The documents kept in Weird Folder/.',
      section: undefined,
    });
    // Sorted by id, else title, then path.
    expect(weird?.docs.map((entry) => entry.title)).toEqual(['Alpha', 'Doc One']);
    const second = built.series.find((entry) => entry.slug === 'docs-2');
    expect(second?.docs.map((entry) => entry.path)).toEqual(['Docs/a.md']);
  });

  it('builds the canon book first, then the named books by name', () => {
    expect(built.books.map((book) => [book.slug, book.title])).toEqual([
      ['canon-book', 'Canon'],
      ['field-notes-book', 'Field notes'],
      ['handbook-book', 'Handbook'],
    ]);
    expect(built.books[0]?.docs.map((entry) => entry.id)).toEqual(['C-001', 'C-002']);
    // book_order first, unordered ones after, by path.
    expect(built.books[2]?.docs.map((entry) => entry.path)).toEqual([
      'protocols/P-002-rollback.md',
      'protocols/P-001-deploy.md',
      'protocols/P-003-other.md',
    ]);
    expect(built.books[2]?.line).toContain('handbook');
  });

  it('has no canon book without canon files', () => {
    expect(archive([file('x/y.md', '# Y')]).books).toEqual([]);
  });

  it('groups the records of each section by series', () => {
    expect(built.sections.map((section) => section.name)).toEqual(SECTIONS.map((s) => s.name));
    const strategy = built.sections[0];
    expect(strategy?.id).toBe('strategy-and-governance');
    expect(strategy?.count).toBe(3);
    expect(strategy?.groups.map((group) => group.label)).toEqual(['Canon', ROOT_LABEL]);
    expect(strategy?.groups[0]).toMatchObject({
      href: '/es/communities/acme/archivo/canon/',
      records: [
        {
          href: '/es/communities/acme/archivo/canon/c-001-mission/',
          title: 'Mission',
          docId: 'C-001',
        },
        {
          href: '/es/communities/acme/archivo/canon/c-002-vision/',
          title: 'C-002 — Vision',
          docId: 'C-002',
        },
      ],
    });
    expect(strategy?.groups[1]?.href).toBeUndefined();
    // Two series without a rank sort by name.
    const finance = built.sections.find((section) => section.name === 'Finance');
    expect(finance?.groups.map((group) => group.label)).toEqual(['Beta', 'Zeta']);
    // Ranked series come before the others.
    const operations = built.sections.find((section) => section.name === 'Operations');
    expect(operations?.groups.map((group) => group.label)).toEqual(['Protocols', 'Operations']);
  });

  it('lists what no section claims, root files after the series', () => {
    expect(built.unplacedCount).toBe(
      built.docs.filter((entry) => entry.section === undefined).length,
    );
    expect(built.unplaced.at(-1)?.label).toBe(ROOT_LABEL);
    expect(built.unplaced.map((group) => group.label)).toEqual([
      'En',
      'Docs',
      'Docs',
      'Weird Folder',
      ROOT_LABEL,
    ]);
  });

  it('is empty for no files', () => {
    const empty = archive([]);
    expect(empty).toMatchObject({
      total: 0,
      unplacedCount: 0,
      series: [],
      books: [],
      unplaced: [],
    });
    expect(empty.sections).toHaveLength(10);
  });

  it('does not mutate its input', () => {
    const input = [file('b.md', '# B'), file('a.md', '# A')];
    archive(input);
    expect(input.map((entry) => entry.path)).toEqual(['b.md', 'a.md']);
  });
});

describe('archivePages', () => {
  it('lists documents, series and books', () => {
    const built = archive();
    const pages = archivePages(built);
    expect(pages).toHaveLength(built.docs.length + built.series.length + built.books.length);
    expect(pages.filter((page) => page.kind === 'book').map((page) => page.slug)).toContain(
      'canon-book',
    );
    expect(pages.filter((page) => page.kind === 'series').map((page) => page.slug)).toContain(
      'canon',
    );
    expect(pages.filter((page) => page.kind === 'document')).toHaveLength(built.docs.length);
  });
});

describe('resolveDocLink', () => {
  const built = archive();
  const from = 'canon/C-001-mission.md';
  const resolve = (href: string, at = from) => resolveDocLink(built, href, at);

  it('leaves anchors, mail and phone links alone', () => {
    expect(resolve('#why')).toEqual({ href: '#why', external: false });
    expect(resolve('mailto:a@b.c')).toEqual({ href: 'mailto:a@b.c', external: false });
    expect(resolve('TEL:123')).toEqual({ href: 'TEL:123', external: false });
  });

  it('sends absolute and protocol-relative addresses out', () => {
    expect(resolve('https://example.org/x')).toEqual({
      href: 'https://example.org/x',
      external: true,
    });
    expect(resolve('//cdn.test/x')).toEqual({ href: '//cdn.test/x', external: true });
  });

  it('never leaves for GitHub: the same repository, branch and file are the forge’s', () => {
    expect(resolve('https://github.com/acme/engine/blob/main/TRADEMARKS.md')).toEqual({
      href: 'https://forge.test/acme/engine/src/branch/main/TRADEMARKS.md',
      external: true,
    });
    expect(resolve('https://www.github.com/acme/engine/tree/dev/docs?x=1')).toEqual({
      href: 'https://forge.test/acme/engine/src/branch/dev/docs',
      external: true,
    });
    expect(resolve('https://github.com/acme/engine/blob/main/')).toEqual({
      href: 'https://forge.test/acme/engine/src/branch/main/',
      external: true,
    });
    expect(resolve('https://github.com/acme/engine')).toEqual({
      href: 'https://forge.test/acme/engine',
      external: true,
    });
  });

  it('opens a document of the archive in the platform, keeping its anchor', () => {
    expect(resolve('../protocols/P-001-deploy.md#steps?x=1')).toEqual({
      href: '/es/communities/acme/archivo/protocols/p-001-deploy/#steps?x=1',
      external: false,
    });
    expect(resolve('C-002-vision.md?x=1')).toEqual({
      href: '/es/communities/acme/archivo/canon/c-002-vision/',
      external: false,
    });
    expect(resolve('/GOVERNANCE.md')).toEqual({
      href: '/es/communities/acme/archivo/governance/',
      external: false,
    });
  });

  it('resolves from a file at the top and decodes the path', () => {
    expect(resolve('Weird%20Folder/Doc%20One.md', 'notes.md')).toEqual({
      href: '/es/communities/acme/archivo/weird-folder/doc-one/',
      external: false,
    });
  });

  it('keeps a path that cannot be decoded as it is', () => {
    expect(resolve('%E0%A4%A.md', 'notes.md')).toEqual({
      href: 'https://forge.test/org-acme/acme/src/branch/main/%25E0%25A4%25A.md',
      external: true,
    });
  });

  it('opens the home for the README and the root', () => {
    expect(resolve('../README.md#top')).toEqual({
      href: '/es/communities/acme/archivo/#top',
      external: false,
    });
    expect(resolve('../')).toEqual({ href: '/es/communities/acme/archivo/', external: false });
    expect(resolve('.', 'notes.md')).toEqual({
      href: '/es/communities/acme/archivo/',
      external: false,
    });
  });

  it('opens a top folder as its series, not a nested one', () => {
    expect(resolve('../protocols')).toEqual({
      href: '/es/communities/acme/archivo/protocols/',
      external: false,
    });
    expect(resolve('../protocols/sub')).toEqual({
      href: 'https://forge.test/org-acme/acme/src/branch/main/protocols/sub',
      external: true,
    });
  });

  it('sends what the archive does not hold to the forge', () => {
    expect(resolve('../missing.md')).toEqual({
      href: 'https://forge.test/org-acme/acme/src/branch/main/missing.md',
      external: true,
    });
    expect(resolve('../../../x.md')).toEqual({
      href: 'https://forge.test/org-acme/acme/src/branch/main/',
      external: true,
    });
    const bare = archive([file('a.md', '# A')]);
    expect(resolveDocLink(bare, 'README.md', 'a.md')).toEqual({
      href: 'https://forge.test/org-acme/acme/src/branch/main/README.md',
      external: true,
    });
  });
});

describe('demoteHeadings', () => {
  it('shifts headings, caps at six and leaves code fences alone', () => {
    const text = [
      '# A',
      '## B',
      '###### C',
      '```',
      '# not a heading',
      '```',
      '#nospace',
      '~~~',
      '# x',
      '~~~',
      '# D',
    ].join('\n');
    expect(demoteHeadings(text, 1).split('\n')).toEqual([
      '## A',
      '### B',
      '###### C',
      '```',
      '# not a heading',
      '```',
      '#nospace',
      '~~~',
      '# x',
      '~~~',
      '## D',
    ]);
  });
});

describe('text twins', () => {
  const built = archive();

  it('writes a series page as its line and the list of its documents', () => {
    const canon = built.series.find((entry) => entry.slug === 'canon');
    if (canon === undefined) throw new Error('no canon');
    expect(seriesMarkdown(built, canon)).toBe(
      [
        '# Canon',
        '',
        FOLDERS['canon']?.line,
        '',
        '- [Mission](/es/communities/acme/archivo/canon/c-001-mission/) — C-001',
        '- [C-002 — Vision](/es/communities/acme/archivo/canon/c-002-vision/) — C-002',
        '',
      ].join('\n'),
    );
  });

  it('leaves out the id a document does not have', () => {
    const weird = built.series.find((entry) => entry.slug === 'weird-folder');
    if (weird === undefined) throw new Error('no folder');
    expect(seriesMarkdown(built, weird)).toContain(
      '- [Alpha](/es/communities/acme/archivo/weird-folder/alpha/)\n',
    );
  });

  it('writes a book as its chapters one after the other', () => {
    const book = built.books[0];
    if (book === undefined) throw new Error('no book');
    const text = bookMarkdown(book);
    expect(text.startsWith('# Canon\n\n')).toBe(true);
    expect(text).toContain('## Mission\n\n### Why\n\nBecause.');
    expect(text).toContain('## C-002 — Vision\n\n> Status: **Foundational** | x');
    expect(text.endsWith('\n')).toBe(true);
  });
});
