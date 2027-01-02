/**
 * What one prerendered address under a community's Archivo holds, ready for the
 * one reading page: a transplanted page of numinia.org or a file of a forge
 * repository, and the chapters of their books. Server only, public pages only.
 */
import type { SupportedLocale } from '@numinia/domain';
import { ARCHIVE_LIST_UI } from '../../i18n/archive-list';
import { ARCHIVE_READING_UI } from '../../i18n/archive-reading';
import {
  archivePages,
  demoteHeadings,
  forgeFile,
  leadOf,
  pageHref,
  resolveDocLink,
} from '../../lib/archive-repo';
import { pageAt, titleOf } from '../../lib/archive-repo-page';
import { isManual, routeOf, slugOf } from '../../lib/archive-reader';
import { renderArchive } from '../../lib/archive-render';
import { pageUrl, rewritePage, routes, twinUrl } from '../../lib/archive-site';
import type { Community } from '../../lib/communities';
import { communityRoom } from '../../lib/community-room';
import { isHouse } from '../../lib/house-data';
import { archiveEntries, type ArchiveEntry } from './list-source';
import { repoArchive } from './repo-source';
import { plain, readerFragment } from './reader-fragment';
import { isSumaBook } from './suma-book';
import { transplantOf, transplanted, transplantTwin } from './transplant-source';

/** What a text's own file says of it; absent when there is no such file. */
interface DocumentMeta {
  readonly markdown?: string | undefined;
  readonly source?: string | undefined;
  readonly license?: string | undefined;
}

export interface Chapter extends DocumentMeta {
  readonly key: string;
  readonly title: string;
  readonly html: string;
}

interface Link {
  readonly href: string;
  readonly title: string;
}

export interface Related {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  readonly kind: string;
  readonly text: string;
}

export interface Reading extends DocumentMeta {
  readonly kind: 'reading';
  readonly title: string;
  readonly data: readonly string[];
  readonly html: string;
  readonly textLocale: SupportedLocale;
  readonly back: string;
  readonly prev?: Link | undefined;
  readonly next?: Link | undefined;
  /** Every chapter of the book this text belongs to. */
  readonly chapters?: readonly Link[] | undefined;
  readonly toc?: readonly { id: string; label: string }[] | undefined;
  readonly related: readonly Related[];
  readonly details: readonly (readonly [string, string])[];
}

export interface Book {
  readonly kind: 'book';
  readonly title: string;
  readonly line: string;
  readonly href: string;
  readonly textLocale: SupportedLocale;
  readonly chapters: readonly Chapter[];
}

export type Found =
  | Reading
  | Book
  | { readonly kind: 'suma'; readonly path: string }
  | { readonly kind: 'lexicon'; readonly path: string }
  | { readonly kind: 'repo'; readonly slug: string };

/** Which page an address is: a transplanted `path` or a repository `slug`, and a book's chapter. */
export interface Target {
  readonly path?: string | undefined;
  readonly slug?: string | undefined;
  readonly chapter?: string | undefined;
}

const escape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const paragraphs = (text: string): string =>
  text
    .split(/\n+/)
    .filter(Boolean)
    .map((line) => `<p>${escape(line)}</p>`)
    .join('');
export const minutesOf = (html: string): number =>
  Math.max(1, Math.round(plain(html).split(' ').length / 230));

interface Ctx {
  readonly community: Community;
  readonly locale: SupportedLocale;
  readonly room: string;
  readonly day: (iso: string | undefined) => string | undefined;
}

function contextOf(community: Community, pathname: string): Ctx {
  const { locale, home } = communityRoom(pathname, community.id);
  const format = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return {
    community,
    locale,
    room: `${home}archivo/`,
    day: (iso) => {
      const at = iso ? Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) : Number.NaN;
      return Number.isNaN(at) ? undefined : format.format(at);
    },
  };
}

const card = (ctx: Ctx, entry: ArchiveEntry, label: string): Related => ({
  id: `related-${entry.id}`,
  name: entry.name,
  href: entry.href ?? ctx.room,
  kind: ARCHIVE_LIST_UI[ctx.locale][entry.kind],
  text: label,
});

interface Given {
  readonly version?: string | undefined;
  readonly license?: string | undefined;
  readonly author?: string | undefined;
  readonly since?: string | undefined;
}

function details(ctx: Ctx, given: Given): (readonly [string, string])[] {
  const t = ARCHIVE_READING_UI[ctx.locale];
  return [
    [t.version, given.version || '—'],
    [t.license, given.license || '—'],
    [t.author, given.author || '—'],
    [t.audience, t.everyone],
    [t.since, given.since || '—'],
  ];
}

const listed = new Map<string, Promise<readonly ArchiveEntry[]>>();

/** The archive's list, read once per edition: every reading page of a build asks for it. */
function entriesOf(ctx: Ctx): Promise<readonly ArchiveEntry[]> {
  const key = ctx.room;
  const known = listed.get(key) ?? archiveEntries(ctx.community, ctx.room);
  listed.set(key, known);
  return known;
}

/** A book's page, or one of its chapters. */
function bookOr(ctx: Ctx, book: Book, key: string | undefined): Found {
  if (key === undefined) return book;
  const at = book.chapters.findIndex((chapter) => chapter.key === key);
  const chapter = book.chapters[at];
  if (chapter === undefined) throw new Error(`"${book.title}" has no chapter "${key}".`);
  const t = ARCHIVE_READING_UI[ctx.locale];
  const linkTo = (other: Chapter): Link => ({
    href: `${book.href}${other.key}/`,
    title: other.title,
  });
  const link = (other: Chapter | undefined) => other && linkTo(other);
  return {
    kind: 'reading',
    title: chapter.title,
    data: [
      `${t.chapter} ${at + 1}`,
      book.title,
      t.minutes.replace('{n}', String(minutesOf(chapter.html))),
    ],
    html: chapter.html,
    textLocale: book.textLocale,
    back: book.href,
    prev: link(book.chapters[at - 1]),
    next: link(book.chapters[at + 1]),
    chapters: book.chapters.map(linkTo),
    markdown: chapter.markdown,
    source: chapter.source,
    license: chapter.license,
    toc: [...chapter.html.matchAll(/<h[23]\b[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/h[23]>/g)].map(
      (found) => ({ id: found[1] ?? '', label: plain(found[2] ?? '') }),
    ),
    related: [],
    details: [],
  };
}

/** The header of a markdown twin: `key: value` lines between the first two rules. */
function headerOf(markdown: string): Readonly<Record<string, string>> {
  const head = /^---\n([\s\S]*?)\n---/.exec(markdown)?.[1] ?? '';
  return Object.fromEntries(
    [...head.matchAll(/^([a-z_]+):[ \t]*(.+)$/gm)].map((found) => [
      found[1] ?? '',
      (found[2] ?? '').replace(/^["'[]|["'\]]$/g, ''),
    ]),
  );
}

/** The chapters of a transplanted book, as its page marks them; none for any other page. */
const chapterSections = (main: string) =>
  [...main.matchAll(/<section\b[^>]*\sdata-chapter="([\w-]+)"[^>]*>([\s\S]*?)<\/section>/g)].map(
    (match) => ({ key: match[1] ?? '', body: match[2] ?? '' }),
  );

/**
 * Pages that keep their own shape: the Suma's books (SumaPage reads them on the
 * reader), the manual (the Codex's) and the mission book, with its board.
 */
const keepsShape = (path: string): boolean =>
  isSumaBook(path) || isManual(slugOf(path)) || path === '/missions';

async function fromTransplant(ctx: Ctx, path: string, key: string | undefined): Promise<Found> {
  const found = await transplantOf(ctx.community.id);
  const page = found?.site.pages.get(path);
  if (found === null || page === undefined)
    throw new Error(`The archive of ${ctx.community.id} has no page "${path}".`);
  if (/^\/lexicon(\/|$)/.test(path)) return { kind: 'lexicon', path };
  const other: Found = { kind: 'suma', path };
  if (keepsShape(path) || (page.kind !== 'document' && page.kind !== 'book')) return other;
  const t = ARCHIVE_READING_UI[ctx.locale];
  const words = ARCHIVE_LIST_UI[ctx.locale];
  const root = pageUrl(found.site, '/');
  const render = (html: string): string =>
    rewritePage(found.site, readerFragment(html, 'article')).replace(
      /(<a\s[^>]*?href=")([^"]*)"/gi,
      (all: string, open: string, href: string) =>
        href.startsWith(root) && href.split(/[?#]/, 1)[0]?.endsWith('/')
          ? `${open}${ctx.room}${href.slice(root.length)}"`
          : all,
    );
  const main = await found.html(page.file);
  const href = `${ctx.room}${routeOf(slugOf(path))}/`;
  const entries = await entriesOf(ctx);
  const entry = entries.find((item) => item.href === href);
  const title = entry?.name ?? page.title;

  if (page.kind === 'book') {
    const chapters = chapterSections(main).map(({ key: id, body }): Chapter => {
      const heading = /<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(body);
      return {
        key: id,
        title: plain(heading?.[1] ?? id),
        html: render(heading ? body.replace(heading[0], '') : body),
      };
    });
    if (chapters.length === 0) return other;
    return bookOr(
      ctx,
      { kind: 'book', title, line: page.description, href, textLocale: 'en', chapters },
      key,
    );
  }

  const article = /<article\b[^>]*>([\s\S]*)<\/article>/.exec(main)?.[1];
  // A page of several articles is an index of its own: it keeps the archive's shape.
  if (article === undefined || main.split('<article').length !== 2) return other;
  const file = `${path.slice(1)}.md`;
  const twin = (await transplantTwin(ctx.community.id, file)) ?? undefined;
  const meta = headerOf(twin ?? '');
  const related: Related[] = [];
  const relate = (ids: string | undefined, label: string) => {
    for (const record of (ids ?? '').match(/[A-Za-z]+-\d+/g) ?? []) {
      const named = new RegExp(`/${record.toLowerCase()}[-/]`);
      const target = entries.find((item) => item !== entry && named.test(item.href ?? ''));
      if (target && !related.some((item) => item.id === `related-${target.id}`))
        related.push(card(ctx, target, label));
    }
  };
  relate(meta['derived_from'], t.origin);
  relate(meta['related'], t.relatedOne);
  for (const book of [...found.site.pages.values()].filter((item) => item.kind === 'book')) {
    const inside = render(await found.html(book.file)).includes(`href="${href}"`);
    const target = entries.find(
      (item) => item.href === `${ctx.room}${routeOf(slugOf(book.path))}/`,
    );
    if (inside && target) related.push(card(ctx, target, t.partOf));
  }
  return {
    kind: 'reading',
    title,
    data: [
      words[entry?.kind ?? 'doc'],
      ...(entry?.state ? [words[entry.state]] : meta['status'] === 'active' ? [words.current] : []),
      t.minutes.replace('{n}', String(minutesOf(article))),
    ],
    // The page already carries the title: the record's own heading would say it twice.
    html: render(article).replace(
      /<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/,
      (all: string, _level: string, text: string) =>
        plain(text) === plain(page.title) || plain(text) === plain(title) ? '' : all,
    ),
    textLocale: 'en',
    back: ctx.room,
    related,
    markdown: twin,
    source: twin === undefined ? undefined : twinUrl(found.site, file),
    license: meta['license'],
    details: details(ctx, {
      version: meta['version'],
      license: meta['license'],
      author: meta['author'],
      since: ctx.day(meta['updated']) ?? ctx.day(entry?.date),
    }),
  };
}

async function fromRepo(ctx: Ctx, slug: string, key: string | undefined): Promise<Found> {
  const archive = repoArchive(ctx.community.id, ctx.community.name);
  if (archive === null) throw new Error(`${ctx.community.id} keeps no repository archive.`);
  const t = ARCHIVE_READING_UI[ctx.locale];
  const words = ARCHIVE_LIST_UI[ctx.locale];
  const originalRoot = pageHref(ctx.community.id, '');
  const html = (markdown: string, from: string) =>
    renderArchive(markdown, (to) => {
      const link = resolveDocLink(archive, to, from);
      return {
        ...link,
        href: link.href.startsWith(originalRoot)
          ? ctx.room + link.href.slice(originalRoot.length)
          : link.href,
      };
    });
  const page = pageAt(archive, slug);
  if (page === undefined)
    throw new Error(`The archive of ${ctx.community.id} has no page "${slug}".`);
  if (page.kind === 'book')
    return bookOr(
      ctx,
      {
        kind: 'book',
        title: titleOf(archive, page),
        line: page.book.line,
        href: `${ctx.room}${page.book.slug}/`,
        textLocale: 'en',
        chapters: page.book.docs.map((doc, at) => ({
          key: String(at + 1),
          title: doc.title,
          html: html(demoteHeadings(doc.markdown, 1), doc.path),
          markdown: doc.raw,
          source: forgeFile(archive.source, doc.path),
          license: doc.license,
        })),
      },
      key,
    );
  if (page.kind !== 'document') return { kind: 'repo', slug };
  const { doc } = page;
  const entries = await entriesOf(ctx);
  const entry = entries.find((item) => item.href === `${ctx.room}${doc.slug}/`);
  const body = html(doc.markdown, doc.path);
  return {
    kind: 'reading',
    title: doc.title,
    data: [
      words[entry?.kind ?? 'doc'],
      ...(entry?.state ? [words[entry.state]] : []),
      t.minutes.replace('{n}', String(minutesOf(body))),
    ],
    html: body || paragraphs(leadOf(doc.markdown)),
    textLocale: 'en',
    back: ctx.room,
    markdown: doc.raw,
    source: forgeFile(archive.source, doc.path),
    license: doc.license,
    related: archive.books
      .filter((book) => book.docs.some((item) => item.slug === doc.slug))
      .flatMap((book) => {
        const target = entries.find((item) => item.href === `${ctx.room}${book.slug}/`);
        return target ? [card(ctx, target, t.partOf)] : [];
      }),
    details: details(ctx, {
      version: doc.version,
      license: doc.license,
      since: ctx.day(doc.updated),
    }),
  };
}

export function readingOf(community: Community, pathname: string, target: Target): Promise<Found> {
  const ctx = contextOf(community, pathname);
  return target.path === undefined
    ? fromRepo(ctx, target.slug ?? '', target.chapter)
    : fromTransplant(ctx, target.path, target.chapter);
}

/**
 * Every address to prerender: each page of each public archive, then each
 * chapter of its books. A page keeps its address over a chapter's.
 */
export async function readingPaths(communities: readonly Community[]) {
  const moved = transplanted();
  const out = new Map<
    string,
    { params: { id: string; slug: string }; props: Target & { community: Community } }
  >();
  const add = (community: Community, slug: string, target: Target): void => {
    const key = `${community.id}/${slug}`;
    if (!out.has(key))
      out.set(key, { params: { id: community.id, slug }, props: { community, ...target } });
  };
  for (const community of communities.filter((entry) => !isHouse(entry.id))) {
    const found = moved.includes(community.id) ? await transplantOf(community.id) : null;
    if (found !== null) {
      const pages = routes(found.site);
      for (const { slug, path } of pages) add(community, slug, { path });
      for (const { slug, path } of pages) {
        const page = found.site.pages.get(path);
        if (page?.kind !== 'book' || keepsShape(path)) continue;
        for (const { key } of chapterSections(await found.html(page.file)))
          add(community, `${slug}/${key}`, { path, chapter: key });
      }
      continue;
    }
    const archive = repoArchive(community.id, community.name);
    if (archive === null) continue;
    for (const { slug } of archivePages(archive)) add(community, slug, { slug });
    for (const book of archive.books)
      book.docs.forEach((_, at) =>
        add(community, `${book.slug}/${at + 1}`, { slug: book.slug, chapter: String(at + 1) }),
      );
  }
  return [...out.values()];
}
