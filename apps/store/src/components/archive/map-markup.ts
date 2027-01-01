/**
 * What the Archivo borrows from two built pages of the transplant: the circular map of `/map`
 * (its `.stage`, nothing of the page around it) and the areas and series of the front page.
 * Server only. The HTML may be an installation's own data, so nothing executable passes.
 */
import { pageUrl, rewritePage, stylesheetsOf } from '../../lib/archive-site';
import { transplantOf } from './transplant-source';

/** The whole `<div class="name …">…</div>`, or '' when the page has none. */
function divOf(html: string, name: string): string {
  const start = new RegExp(`<div\\b[^>]*\\bclass="${name}[ "]`).exec(html)?.index;
  if (start === undefined) return '';
  const tags = /<div\b|<\/div\s*>/g;
  tags.lastIndex = start;
  let depth = 0;
  for (let tag = tags.exec(html); tag !== null; tag = tags.exec(html)) {
    depth += tag[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(start, tags.lastIndex);
  }
  return '';
}

const TAG = /<[a-zA-Z][\w:-]*(?:"[^"]*"|'[^']*'|[^'">])*>/g;

function inert(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object)\b[\s\S]*?<\/\1\b[^>]*>/gi, '')
    .replace(
      /<\/?(?:script|style|iframe|object|embed|link|meta|base|form|foreignObject)\b[^>]*>/gi,
      '',
    )
    .replace(TAG, (tag) => {
      const safe = tag
        .replace(/[\s/]on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, ' ')
        .replace(/((?:href|action)\s*=\s*["']?)\s*(?:javascript|data|vbscript):[^"'\s>]*/gi, '$1#');
      return /^<(?:a|button)\b|\sdata-go=/i.test(safe) && !safe.includes('data-metric=')
        ? safe.replace(/^<[\w-]+/, '$& data-metric="archive-map"')
        : safe;
    });
}

export interface MapMarkup {
  readonly stage: string;
  readonly styles: readonly string[];
}

/** The community's circular map, its addresses in the reader's edition (`room`); null without one. */
export async function archiveMapOf(community: string, room: string): Promise<MapMarkup | null> {
  const found = await transplantOf(community);
  const page = found?.site.pages.get('/map');
  if (!found || !page) return null;
  const { site } = found;
  let stage = divOf(rewritePage(site, await found.html(page.file)), 'stage');
  if (stage === '') return null;
  // Its document toolbar and its search shortcut belong to scripts that do not travel.
  const toolbar = divOf(stage, 'doc-toolbar');
  if (toolbar !== '') stage = stage.replace(toolbar, '');
  stage = stage.replace(/,\s*or press\s*<kbd\b[^>]*>\/<\/kbd>\s*to search/, '');
  const original = pageUrl(site, '/');
  stage = inert(stage).replace(TAG, (tag) =>
    tag.replace(/(\shref=")([^"]*)(")/, (all, open: string, href: string, close: string) => {
      if (!href.startsWith(original) || !href.split(/[?#]/, 1)[0]?.endsWith('/')) return all;
      return `${open}${room}${href.slice(original.length)}${close}`;
    }),
  );
  return { stage, styles: stylesheetsOf(site, page) };
}

export interface FrontPlace {
  readonly area: string;
  /** The area's place on the front page. */
  readonly order: number;
  readonly series: string;
}

const textOf = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim();

/** Each record of the front page, by entry id: the area and the series it is listed under. */
export async function frontPlacesOf(community: string): Promise<ReadonlyMap<string, FrontPlace>> {
  const places = new Map<string, FrontPlace>();
  const found = await transplantOf(community);
  const front = found?.site.pages.get('/');
  if (!found || !front) return places;
  const html = await found.html(front.file);
  const areas = html.split(/<section\b(?=[^>]*\bclass="fd-section[ "])/).slice(1);
  areas.forEach((chunk, order) => {
    const area = textOf(/<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(chunk)?.[1] ?? '');
    let series = '';
    const marks = /<h3\b[^>]*>([\s\S]*?)<\/h3>|<a\s[^>]*?href="\/([^"#?]+)"/g;
    for (const [, heading, path] of (chunk.split('</section>')[0] ?? '').matchAll(marks)) {
      if (heading !== undefined) series = textOf(heading);
      else if (path !== undefined && area !== '' && series !== '') {
        const id = path.replace(/\/+$/, '').replace(/\//g, '-');
        if (!places.has(id)) places.set(id, { area, order, series });
      }
    }
  });
  return places;
}
