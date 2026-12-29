/**
 * The laboratory's library, read by the platform's server for an Oracle: the studies, the screens and the
 * templates the workshop lists, and one study opened inside the platform. Reading only.
 *
 * The workshop's address is server configuration (`LAB_ORIGIN`). The browser names a study, a screen or a
 * photo's number; the file is always looked up here, in what the workshop itself lists.
 *
 * A study's HTML comes from outside the platform, so none of it is passed on: it is taken apart and only
 * known elements are written again, with their attributes chosen one by one. No script, handler, style,
 * frame, form or drawing gets through, and an unclosed element cannot leave the reading.
 */
import { LAB_TIMEOUT_MS } from './lab';

export type LibraryState = 'in-use' | 'approved' | 'proposed' | 'partial' | 'absent';

export interface LabStudy {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  /** ISO day; null when the study does not say when it was measured. */
  readonly day: string | null;
  readonly minutes: number | null;
}

export interface LabPiece {
  readonly id: string;
  readonly kind: 'screen' | 'template';
  readonly name: string;
  readonly about: string;
  readonly state: LibraryState | null;
  readonly where: 'platform' | 'engine' | null;
  /** The workshop's own page of it, relative to the workshop. */
  readonly page: string;
  readonly image: string | null;
}

export interface LabLibrary {
  readonly studies: readonly LabStudy[];
  readonly pieces: readonly LabPiece[];
}

export interface OpenStudy {
  readonly study: LabStudy;
  readonly html: string;
  readonly toc: readonly { readonly id: string; readonly label: string }[];
  /** The study's pictures, in order: what a photo's number means. */
  readonly images: readonly string[];
}

export interface StudyLinks {
  /** Another study of the library. */
  readonly study: (id: string) => string;
  readonly photo: (id: string, at: number) => string;
}

type Fetch = typeof fetch;

const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};
const decode = (text: string): string =>
  text.replace(
    /&(?:#(\d{1,6})|#x([\da-f]{1,5})|([a-z]+));/gi,
    (whole, ten?: string, hex?: string, name?: string) => {
      if (name) return NAMED[name.toLowerCase()] ?? whole;
      const code = ten ? Number(ten) : parseInt(hex as string, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    },
  );
const encode = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
/** A folder of the laboratory's computer written in a text says nothing to a reader. */
const withoutPaths = (text: string): string =>
  text.replace(/(?:file:\/\/|(?<![\w.-]))\/(?:home|root|var|tmp|run|mnt|media)\/[^\s"'<>)]*/g, '…');
const plain = (html: string): string =>
  withoutPaths(decode(html.replace(/<[^>]*>/g, ' ')))
    .replace(/\s+/g, ' ')
    .trim();

const STATES: Readonly<Record<string, LibraryState>> = {
  hay: 'in-use',
  aprobado: 'approved',
  propuesta: 'proposed',
  'a medias': 'partial',
  'no hay': 'absent',
};
const IMAGE = /^[\w-]+(?:\/[\w-][\w.-]*)*\.(jpg|jpeg|png|webp)$/i;
const PAGE = /^(mapa-pantallas-v2|interfaz|plantillas)\.html(?:#[\w-]*)?$/;
const slug = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const first = (html: string, found: RegExp): string => found.exec(html)?.[1] ?? '';
const linesOf = (html: string): readonly string[] =>
  html.match(/<li\b[^>]*>\s*<a\b[\s\S]*?<\/li>/g) ?? [];

/** The workshop's list, field by field; null when the page is not the library. */
export function shapeLibrary(html: string): LabLibrary | null {
  const from = html.indexOf('id="bib-estudios"');
  if (from < 0) return null;
  const until = html.indexOf('</ul>', from);
  const studies = linesOf(html.slice(from, until < 0 ? undefined : until)).flatMap(
    (line): LabStudy[] => {
      const id = first(line, /href="([a-z0-9-]+)\.html"/);
      const name = plain(first(line, /<b>([\s\S]*?)<\/b>/));
      if (!id || !name) return [];
      const day = first(line, /data-date="(\d{4}-\d{2}-\d{2})"/);
      const minutes = first(line, /(\d+) min/);
      return [
        {
          id,
          name,
          about: plain(first(line, /class="bib-linea">([\s\S]*?)<\/span>/)),
          day: day || null,
          minutes: minutes ? Number(minutes) : null,
        },
      ];
    },
  );
  const taken = new Set<string>();
  const pieces = linesOf(html).flatMap((line): LabPiece[] => {
    const kind = /data-kind="Pantallas"/.test(line)
      ? 'screen'
      : /data-kind="Plantillas"/.test(line)
        ? 'template'
        : null;
    const name = plain(first(line, /<b>([\s\S]*?)<\/b>/));
    const page = first(line, /href="([^"]*)"/);
    if (!kind || !name || !PAGE.test(page)) return [];
    const base = `${kind}-${slug(name) || 'x'}`;
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${String(n)}`;
    taken.add(id);
    const image = first(line, /<img src="([^"]*)"/);
    return [
      {
        id,
        kind,
        name,
        page,
        about: plain(first(line, /class="bib-linea">([\s\S]*?)<\/span>/)),
        state: STATES[first(line, /data-state="([^"]*)"/).toLowerCase()] ?? null,
        where: page.startsWith('interfaz') ? 'engine' : page.startsWith('mapa') ? 'platform' : null,
        image: IMAGE.test(image) ? image : null,
      },
    ];
  });
  return { studies, pieces };
}

/** Written again as they are, without attributes. */
const KEPT = new Set(
  'p div section article header footer h2 h3 h4 h5 h6 ul ol li dl dt dd b strong em i small span code pre blockquote figure figcaption table thead tbody tfoot tr th td caption details summary time sub sup mark a br hr img'.split(
    ' ',
  ),
);
const VOID = new Set([
  'br',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
  'col',
  'base',
  'embed',
  'area',
  'param',
]);
/** Gone with everything inside. */
const GONE = new Set(
  'script style svg math iframe frame frameset object template noscript form button select textarea input nav title h1 audio video canvas map portal dialog'.split(
    ' ',
  ),
);
const TOKEN =
  /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>|[^<]+|</gi;

function attributesOf(raw: string): ReadonlyMap<string, string> {
  const all = new Map<string, string>();
  for (const [, name, two, one, bare] of raw.matchAll(
    /([a-z][\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/gi,
  )) {
    const key = (name as string).toLowerCase();
    if (!all.has(key)) all.set(key, decode(two ?? one ?? bare ?? ''));
  }
  return all;
}

/** Where a link of a study may lead: another study, a place of its own, or the public web. */
function hrefOf(href: string, studies: ReadonlySet<string>, links: StudyLinks): string | null {
  const own = /^#([\w-]+)$/.exec(href)?.[1];
  if (own) return `#e-${own}`;
  const other = /^([a-z0-9-]+)\.html(?:#.*)?$/.exec(href)?.[1];
  if (other) return studies.has(other) ? links.study(other) : null;
  return /^https:\/\/(?!\d+\.|localhost)[a-z0-9.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(href)
    ? href
    : null;
}

export function cleanStudy(
  html: string,
  study: LabStudy,
  studies: ReadonlySet<string>,
  links: StudyLinks,
): Omit<OpenStudy, 'study'> {
  const out: string[] = [];
  const open: { readonly name: string; readonly written: string }[] = [];
  const images: string[] = [];
  const toc: { id: string; label: string }[] = [];
  let heading: { id: string; words: string } | null = null;
  let gone: { name: string; depth: number } | null = null;
  const close = (last: { readonly name: string; readonly written: string }): void => {
    out.push(last.written);
    if (last.name === 'h2' && heading) {
      const label = heading.words.replace(/\s+/g, ' ').trim();
      if (label) toc.push({ id: heading.id, label });
      heading = null;
    }
  };
  for (const [token, slash, rawName, rawAttributes = ''] of html.matchAll(TOKEN)) {
    if (token.startsWith('<!--')) continue;
    const name = rawName?.toLowerCase();
    if (gone) {
      if (name === gone.name && !VOID.has(name)) gone.depth += slash ? -1 : 1;
      if (gone.depth === 0) gone = null;
      continue;
    }
    if (!name) {
      const text = withoutPaths(decode(token));
      if (heading) heading.words += text;
      out.push(encode(text));
      continue;
    }
    if (slash) {
      // Only what is open is closed, and whatever was left open inside goes with it.
      const at = open.map((one) => one.name).lastIndexOf(name);
      if (at >= 0) open.splice(at).reverse().forEach(close);
      continue;
    }
    const given = attributesOf(rawAttributes);
    if (GONE.has(name) || /\bspeech-player\b/.test(given.get('class') ?? '')) {
      const said = name === 'svg' ? given.get('aria-label') : undefined;
      if (said) out.push(`<span class="estudio-figura">${encode(withoutPaths(said))}</span>`);
      if (!VOID.has(name) && !/\/\s*$/.test(rawAttributes)) gone = { name, depth: 1 };
      continue;
    }
    if (!KEPT.has(name)) continue;
    if (name === 'img') {
      const src = given.get('src') ?? '';
      if (!IMAGE.test(src)) continue;
      images.push(src);
      out.push(
        `<img src="${encode(links.photo(study.id, images.length - 1))}" alt="${encode(withoutPaths(given.get('alt') ?? ''))}" loading="lazy" decoding="async">`,
      );
      continue;
    }
    if (VOID.has(name)) {
      out.push(`<${name}>`);
      continue;
    }
    let attributes = given.has('data-sp-skip') ? ' data-sp-skip' : '';
    let id = /^[\w-]+$/.test(given.get('id') ?? '') ? `e-${given.get('id') as string}` : '';
    if (name === 'h2') {
      id ||= `e-parte-${String(toc.length + 1)}`;
      heading = { id, words: '' };
    }
    if (id) attributes += ` id="${id}"`;
    if (name === 'a') {
      const href = hrefOf(given.get('href') ?? '', studies, links);
      // A link that leads nowhere we know keeps its words.
      if (href === null) continue;
      attributes += ` href="${encode(href)}" data-metric="lab-study-link"`;
      if (href.startsWith('https:')) attributes += ' target="_blank" rel="noopener noreferrer"';
    }
    if (name === 'summary') attributes += ' data-metric="lab-study-more"';
    if (name === 'td' || name === 'th')
      for (const span of ['colspan', 'rowspan'])
        if (/^\d{1,2}$/.test(given.get(span) ?? ''))
          attributes += ` ${span}="${given.get(span) as string}"`;
    // The workshop's own styles set a name apart from its line; here a space does, on screen and in the voice.
    const before = out[out.length - 1] ?? '';
    const glued =
      name === 'small' ? /[^\s>]$|<\/(b|strong|span|a)>$/ : /<\/(b|strong|span|small|a)>$/;
    if (
      /^(small|span|b|strong|a)$/.test(name) &&
      glued.test(before) &&
      !open.some((one) => one.name === 'pre' || one.name === 'code')
    )
      out.push(' ');
    const table = name === 'table';
    out.push(`${table ? '<div class="estudio-tabla" tabindex="0">' : ''}<${name}${attributes}>`);
    open.push({ name, written: `</${name}>${table ? '</div>' : ''}` });
  }
  open.reverse().forEach(close);
  return { html: out.join(''), toc, images };
}

/** The workshop builds these pages now and then: a page of the platform asks for the same one many times. */
const KEEP_MS = 60_000;
const kept = new Map<string, { readonly at: number; readonly text: string }>();

async function pageText(url: string, fetchImpl: Fetch, now: number): Promise<string | null> {
  const before = kept.get(url);
  if (before && now - before.at < KEEP_MS) return before.text;
  try {
    const response = await fetchImpl(url, {
      signal: AbortSignal.timeout(LAB_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!response.ok) return null;
    const text = await response.text();
    kept.set(url, { at: now, text });
    return text;
  } catch {
    return null;
  }
}

export async function readLibrary(
  origin: string,
  fetchImpl: Fetch,
  now: number,
): Promise<LabLibrary | null> {
  const html = await pageText(`${origin}/biblioteca.html`, fetchImpl, now);
  return html === null ? null : shapeLibrary(html);
}

/** `null`: the library does not list it, or its page does not answer. */
export async function readStudy(
  origin: string,
  library: LabLibrary,
  id: string,
  links: StudyLinks,
  fetchImpl: Fetch,
  now: number,
): Promise<OpenStudy | null> {
  const study = library.studies.find((one) => one.id === id);
  if (!study) return null;
  const html = await pageText(`${origin}/${study.id}.html`, fetchImpl, now);
  const from = html?.indexOf('<article id="relato"') ?? -1;
  if (html === null || from < 0) return null;
  const until = html.lastIndexOf('</article>');
  const body = html.slice(from, until < from ? undefined : until);
  return {
    study,
    ...cleanStudy(body, study, new Set(library.studies.map((one) => one.id)), links),
  };
}

export interface LibraryImage {
  readonly body: ArrayBuffer;
  readonly type: string;
}

const NO_LINKS: StudyLinks = { study: () => '#', photo: () => '#' };

/** A picture by the thing it belongs to: the browser never says a file. */
export async function libraryImage(
  origin: string,
  of: { readonly study: string; readonly photo: number } | { readonly piece: string },
  fetchImpl: Fetch,
  now: number,
): Promise<LibraryImage | null> {
  const library = await readLibrary(origin, fetchImpl, now);
  if (!library) return null;
  const path =
    'piece' in of
      ? library.pieces.find((one) => one.id === of.piece)?.image
      : (await readStudy(origin, library, of.study, NO_LINKS, fetchImpl, now))?.images[of.photo];
  if (!path) return null;
  const ending = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  try {
    const response = await fetchImpl(`${origin}/${path}`, {
      signal: AbortSignal.timeout(LAB_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!response.ok) return null;
    return {
      body: await response.arrayBuffer(),
      type: `image/${ending === 'jpg' ? 'jpeg' : ending}`,
    };
  } catch {
    return null;
  }
}
