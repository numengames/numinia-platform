/**
 * The Suma's books on the one reader: which transplanted pages they are, and
 * what of each page's own HTML the reader takes. The page's head (title, lead)
 * and file toolbar give way to the reader's; everything else, its own scripts
 * included, stays as it came. No content is written here.
 */
import { plain as labelText, readerFragment } from './reader-fragment';
import { pageUrl, type ArchiveSite } from '../../lib/archive-site';

export interface BookLink {
  readonly title: string;
  readonly href: string;
}

export interface SumaBook {
  readonly title: string;
  readonly phrase: string | undefined;
  readonly html: string;
  readonly chapters: readonly BookLink[];
  readonly prev: BookLink | undefined;
  readonly next: BookLink | undefined;
  /** The original of the file, as the page's own toolbar linked it. */
  readonly source: string;
  /** The `.md` twin's name inside the transplant. */
  readonly twin: string;
}

const BOOK = /^\/(?:core(?:\/[^/]+)?|playbook|design|system\/open-books)$/;

export const isSumaBook = (path: string): boolean => BOOK.test(path);

const ATTRS = `(?:"[^"]*"|'[^']*'|[^'">])*`;

const plain = (html: string): string => labelText(html, true);

/** The sections a page names by id, or the rooms it switches between. */
function chaptersWithin(html: string): BookLink[] {
  const markup = readerFragment(html, 'index');
  const rooms = [
    ...markup.matchAll(new RegExp(`<button(\\s${ATTRS})>([\\s\\S]*?)</button>`, 'g')),
  ].flatMap((found) => {
    const room = /\sdata-room="([^"]+)"/.exec(found[1] ?? '')?.[1];
    return room ? [{ title: plain(found[2] ?? ''), href: `#${room}` }] : [];
  });
  if (rooms.length > 0) return rooms;
  const starts = [...markup.matchAll(new RegExp(`<section(\\s${ATTRS})>`, 'g'))].flatMap(
    (found) => {
      const id = /\sid="([^"]+)"/.exec(found[1] ?? '')?.[1];
      return id ? [{ id, at: found.index + found[0].length }] : [];
    },
  );
  return starts.flatMap(({ id, at }, index) => {
    const part = markup.slice(at, starts[index + 1]?.at);
    // A section with no heading of its own is named by its first label.
    const label =
      /<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(part) ?? /<span\b[^>]*>([^<]+)<\/span>/.exec(part);
    const title = plain(label?.[1] ?? '');
    return title ? [{ title, href: `#${id}` }] : [];
  });
}

/** `rewritten` is the page after `rewritePage`; `room` is the reader's Archivo. */
export function sumaBookOf(
  site: ArchiveSite,
  path: string,
  rewritten: string,
  room: string,
): SumaBook {
  const page = site.pages.get(path);
  const local = (to: string): string => room + pageUrl(site, to).split('/archivo/')[1];

  const forge = new RegExp(`<a(?=\\s)${ATTRS}data-metric="archive-doc-source"${ATTRS}>`).exec(
    rewritten,
  )?.[0];
  const source = /\shref="([^"]+)"/.exec(forge ?? '')?.[1] ?? `${site.origin}${path}`;

  let html = readerFragment(rewritten, 'book', site.community);

  let title = page?.title ?? path;
  let phrase: string | undefined;
  html = html.replace(
    /(?:<span\b[^>]*>[^<]*<\/span>\s*)?<h1\b[^>]*>([\s\S]*?)<\/h1>(?:\s*<p\b[^>]*>([\s\S]*?)<\/p>)?/,
    (_all, heading: string, lead: string | undefined) => {
      title = plain(heading) || title;
      phrase = lead === undefined ? undefined : plain(lead);
      return '';
    },
  );
  html = html.replace(/<section\b[^>]*>\s*<div\b[^>]*>\s*<\/div>\s*<\/section>/g, '');

  const core = path === '/core' || path.startsWith('/core/');
  const paths = core
    ? ['/core', ...[...site.pages.keys()].filter((key) => key.startsWith('/core/')).sort()]
    : [];
  const chapters = core
    ? paths.map((to) => ({ title: site.pages.get(to)?.title ?? to, href: local(to) }))
    : chaptersWithin(html);
  const at = paths.indexOf(path);

  return {
    title,
    phrase,
    html,
    chapters,
    prev: at > 0 ? chapters[at - 1] : undefined,
    next: at >= 0 ? chapters[at + 1] : undefined,
    source,
    twin: `${path.slice(1)}.md`,
  };
}
