/**
 * Everything a community's public archive holds, as one flat list: the
 * transplanted pages of numinia.org, or the files of a forge repository. Server
 * only, and only what those pages already show to anyone. A home keeps its own
 * archive room (components/casa) and is never listed here.
 */
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import type { Community } from '../../lib/communities';
import { archiveFixtureForced } from '../../lib/community-archive';
import { isManual, routeOf, slugOf } from '../../lib/archive-reader';
import { localeHref } from '../../lib/app-nav';
import { CODEX_PATH } from '../../lib/place-menu';
import { COMMUNITY_ARCHIVE_UI } from '../../i18n/community-archive';
import { communityRoom } from '../../lib/community-room';
import { repoArchiveIds } from './repo-list';
import { repoArchive } from './repo-source';
import { transplantOf, transplanted } from './transplant-source';

export type EntryKind = 'doc' | 'book' | 'decision' | 'mission';
export type EntryState =
  'current' | 'draft' | 'todo' | 'doing' | 'review' | 'done' | 'hold' | 'old';

export interface ArchiveEntry {
  readonly id: string;
  readonly name: string;
  readonly kind: EntryKind;
  /** The folder of the repository the document is kept in, as readers know it. */
  readonly series?: string | undefined;
  readonly href?: string | undefined;
  readonly state?: EntryState | undefined;
  readonly date?: string | undefined;
  readonly chapters?: number | undefined;
  readonly minutes?: number | undefined;
  readonly text?: string | undefined;
  /** The language it is written in, when it is known and may not be the reader's. */
  readonly lang?: string | undefined;
  /** Published for anyone. */
  readonly everyone?: boolean | undefined;
  /** A book's place on the archive's own shelf. */
  readonly order?: number | undefined;
  /** Announced on the shelf and not gathered yet: it has no address. */
  readonly soon?: boolean | undefined;
}

const STATES: Readonly<Record<string, EntryState>> = {
  active: 'current',
  accepted: 'current',
  draft: 'draft',
  proposed: 'draft',
  todo: 'todo',
  'in-progress': 'doing',
  doing: 'doing',
  'in-review': 'review',
  done: 'done',
  'on-hold': 'hold',
  ice: 'hold',
  superseded: 'old',
  retired: 'old',
  deprecated: 'old',
};
const stateOf = (value: string | undefined): EntryState | undefined =>
  value === undefined ? undefined : STATES[value.trim().toLowerCase()];
const kindOfSeries = (series: string | undefined): EntryKind => {
  const name = (series ?? '').toLowerCase();
  if (/^(decisions?|decisiones)$/.test(name)) return 'decision';
  if (/^(missions?|misiones)$/.test(name)) return 'mission';
  return 'doc';
};
const minutesOf = (text: string): number =>
  Math.max(1, Math.round(textOf(text, ' ').split(/\s+/).filter(Boolean).length / 230));

const realIndexes = import.meta.glob('../../../.lore/archive-reader/*/index.json', {
  import: 'default',
}) as Record<string, () => Promise<unknown>>;
const fixtureIndexes = import.meta.glob('../../../fixtures/archive-reader/*/index.json', {
  import: 'default',
}) as Record<string, () => Promise<unknown>>;

interface IndexRow {
  readonly url?: string;
  readonly status?: string;
  readonly updated?: string;
}

/** The index's rows by address: the state and the day of each document. */
async function indexOf(id: string): Promise<ReadonlyMap<string, IndexRow>> {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  const forced = archiveFixtureForced({
    DATA_SOURCE: process.env.DATA_SOURCE,
    CODEX_SOURCE: process.env.CODEX_SOURCE,
  });
  const tail = `/archive-reader/${id}/index.json`;
  const read =
    (forced ? undefined : Object.entries(realIndexes).find(([key]) => key.endsWith(tail))?.[1]) ??
    Object.entries(fixtureIndexes).find(([key]) => key.endsWith(tail))?.[1];
  const index = (await read?.()) as { readonly documents?: readonly IndexRow[] } | undefined;
  return new Map((index?.documents ?? []).map((row) => [row.url ?? '', row]));
}

/** Pages that only regroup others (the chains, the lexicon's letters, the manual). */
const REGROUPS = /^\/(core|lexicon|archive|manual)\//;

interface ShelfBook {
  /** The archive's address of the book; absent while it is only announced. */
  readonly path?: string | undefined;
  readonly title: string;
  readonly line: string;
  readonly order: number;
}

function textOf(html: string, separator = ''): string {
  function collect(parent: DefaultTreeAdapterMap['parentNode']): string {
    return parent.childNodes
      .map((node): string => {
        if ('value' in node) return node.value;
        if (!('tagName' in node) || ['script', 'style', 'template'].includes(node.tagName))
          return '';
        return collect(node);
      })
      .join(separator);
  }
  return collect(parseFragment(html)).trim();
}

/** The books the archive's own front page shelves, in its order. */
function shelvedBooks(html: string): ShelfBook[] {
  const span = (card: string, name: string): string => {
    const found = new RegExp(`<span\\b[^>]*class="${name}"[^>]*>([\\s\\S]*?)</span>`).exec(card);
    return textOf(found?.[1] ?? '');
  };
  const cards = html.matchAll(/<(a|div)\b([^>]*\bclass="book-card[^"]*"[^>]*)>([\s\S]*?)<\/\1>/g);
  return [...cards]
    .map(([, , attributes = '', card = ''], order): ShelfBook => ({
      path: /\bdata-book="([^"]+)"/.exec(attributes)?.[1],
      title: span(card, 'book-title').replace(/\s*(?:→|· soon)$/, ''),
      line: span(card, 'book-line'),
      order,
    }))
    .filter((book) => book.title !== '');
}

async function fromTransplant(id: string, room: string): Promise<ArchiveEntry[]> {
  const found = await transplantOf(id);
  if (found === null) return [];
  const index = await indexOf(id);
  const { locale } = communityRoom(room, '');
  const shelves = COMMUNITY_ARCHIVE_UI[locale].shelves;
  const front = found.site.pages.get('/');
  const shelf = front ? shelvedBooks(await found.html(front.file)) : [];
  const shelved = new Map(shelf.flatMap((book) => (book.path ? [[book.path, book] as const] : [])));
  // Books with no page of their own here: the manual is the Codex, and the announced ones.
  const beside = shelf.flatMap((book): ArchiveEntry[] => {
    const common = { name: book.title, kind: 'book' as const, order: book.order, everyone: true };
    if (book.path === undefined)
      return [{ ...common, id: `soon-${book.order}`, text: book.line, lang: 'en', soon: true }];
    return isManual(slugOf(book.path))
      ? [{ ...common, id: 'codex', href: localeHref(locale, CODEX_PATH) }]
      : [];
  });
  const pages = [...found.site.pages.values()]
    // A shelved book stays whatever its class: the mission book is the series with the board.
    .filter((page) =>
      shelved.has(page.path)
        ? !isManual(slugOf(page.path))
        : page.kind !== 'home' && page.kind !== 'series' && !REGROUPS.test(page.path),
    )
    .map((page): ArchiveEntry => {
      const book = shelved.get(page.path);
      const row = index.get(page.path);
      // A record titled by its identifier alone says its real name in the description.
      const bare = /^[A-Z]+-\d+$/.test(page.title) && page.description !== '';
      // A document's address starts with its folder; other pages only when they sit inside one.
      const [, folder = '', inside] = page.path.split('/');
      const series = page.kind === 'document' || inside !== undefined ? shelves[folder] : undefined;
      return {
        series,
        id: page.path.slice(1).replace(/\//g, '-'),
        order: book?.order,
        name: book?.title ?? (bare ? page.description : page.title),
        kind:
          book !== undefined || page.kind === 'book'
            ? 'book'
            : page.kind === 'document'
              ? kindOfSeries(page.path.split('/')[1])
              : 'doc',
        href: `${room}${routeOf(slugOf(page.path))}/`,
        state: stateOf(row?.status),
        date: row?.updated?.slice(0, 10),
        text:
          book?.line || (bare || page.description === page.title ? undefined : page.description),
        // As the reading page says of the document itself.
        lang: 'en',
        everyone: true,
      };
    });
  return [...pages, ...beside];
}

function fromRepo(community: Community, room: string): ArchiveEntry[] {
  const archive = repoArchive(community.id, community.name);
  if (archive === null) return [];
  const shelves = COMMUNITY_ARCHIVE_UI[communityRoom(room, '').locale].shelves;
  const seriesNames = new Map(
    archive.series.map((series) => [
      series.slug,
      shelves[series.folder.toLowerCase()] ?? series.label,
    ]),
  );
  return [
    ...archive.books.map((book): ArchiveEntry => ({
      id: `book-${book.slug.replace(/\//g, '-')}`,
      name: book.title,
      kind: 'book',
      href: `${room}${book.slug}/`,
      chapters: book.docs.length,
      text: book.line,
      everyone: true,
    })),
    ...archive.docs.map((doc): ArchiveEntry => ({
      id: doc.slug.replace(/\//g, '-'),
      name: doc.title,
      series: seriesNames.get(doc.series),
      kind: kindOfSeries(doc.path.includes('/') ? doc.path.split('/')[0] : undefined),
      href: `${room}${doc.slug}/`,
      state: stateOf(doc.status),
      date: doc.updated,
      minutes: minutesOf(doc.markdown),
      everyone: true,
    })),
  ];
}

/** The whole archive, latest first; `room` is the archive's localized address. */
export async function archiveEntries(community: Community, room: string): Promise<ArchiveEntry[]> {
  const entries = transplanted().includes(community.id)
    ? await fromTransplant(community.id, room)
    : repoArchiveIds().includes(community.id)
      ? fromRepo(community, room)
      : [];
  return entries.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
