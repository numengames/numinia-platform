/**
 * A world's description, kept in the archive of the community that owns it
 * (decision D-124, 2026-12-04: the archive is the source of truth, one folder
 * per world).
 *
 * Where it lives. The mould's archive is English (`worlds/` is one of its
 * folders, and the Archivo already lists it as the series «Worlds»), so the
 * convention follows it:
 *
 *   worlds/<world-id>/description.md      ← this module
 *   worlds/<world-id>/…                   ← what a world keeps beside it
 *                                           (`mundo.json`, `aventura/`…, and
 *                                           later its missions, the way its
 *                                           settings were left, its weight)
 *
 * One file per kind of document, named for what it is, so a new document of
 * the world is a new file in the same folder and needs no change here.
 *
 * What the file holds. A front matter, then the description in markdown:
 *
 *   ---
 *   title: Active Inference Symposium     ← the world's name when it was written
 *   card:                                 ← the line on the world's card, ≤ 140
 *     es: …
 *     en: …
 *   updated: 2026-12-05
 *   ---
 *
 *   The description, in markdown, in the language its community writes in.
 *
 * Why one body and two card lines: the card is a sentence the lists show in
 * each language (the other locales read the English, as every text of a face
 * does); the description is a document, written once, shown as written in
 * every language. A second language of it, when a community wants one, is a
 * second file in the folder (`description.en.md`) — the Archivo lists it as
 * one more document of the world, with nothing to change here.
 *
 * Anything else a human puts in the front matter (`status`, `section`,
 * `version`…) is kept when the platform rewrites the file.
 *
 * Pure: the reads and writes are lib/world-description-store.ts's.
 */

import { parse, stringify } from 'yaml';
import { z } from 'zod';
import type { Link } from './archive-reader';
import { demoteHeadings } from './archive-repo';
import { renderArchive } from './archive-render';
import { WORLD_LIMITS, type Pair } from './world-description-client';
import { readWorldId } from './worlds-homes';

/** The file name of a world's description inside its folder. */
export const DESCRIPTION_FILE = 'description.md';

/** The folder of a world in its community's archive. */
export function worldFolder(worldId: string): string {
  return `worlds/${worldId}`;
}

/** The path of a world's description in its community's archive. */
export function descriptionPath(worldId: string): string {
  return `${worldFolder(worldId)}/${DESCRIPTION_FILE}`;
}

/** The text in the two languages the card is written in. */
export type CardLines = Pair;

/** A description as the file says it. */
export interface WorldDescription {
  readonly title: string;
  readonly card: CardLines;
  /** `YYYY-MM-DD`, or an empty string when the file does not say. */
  readonly updated: string;
  /** The markdown, trimmed. */
  readonly body: string;
}

const FRONT = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

/** The front matter of a file as an object (empty when there is none or it is not YAML), and what follows it. */
function split(raw: string): {
  readonly data: Readonly<Record<string, unknown>>;
  readonly body: string;
} {
  const found = FRONT.exec(raw);
  if (found === null) return { data: {}, body: raw.replace(/^\uFEFF/, '') };
  let data: unknown;
  try {
    data = parse(found[1] as string);
  } catch {
    data = undefined;
  }
  return { data: isRecord(data) ? data : {}, body: raw.slice(found[0].length) };
}

/** A description file → what it says. Lenient: a hand-edited file never throws. */
export function parseWorldDescription(raw: string): WorldDescription {
  const { data, body } = split(raw);
  const card = isRecord(data['card']) ? data['card'] : {};
  return {
    title: textOf(data['title']),
    card: { es: textOf(card['es']), en: textOf(card['en']) },
    updated: textOf(data['updated']).slice(0, 10),
    body: body.replace(/\r\n?/g, '\n').trim(),
  };
}

/** What is to be written: the card, the description, and the world's name and the day. */
export interface DescriptionWrite {
  readonly title: string;
  readonly card: CardLines;
  readonly body: string;
  /** `YYYY-MM-DD`. */
  readonly updated: string;
}

/**
 * The file's new text. When `existing` is the file as it stands, every other
 * field of its front matter stays, in its place; the three the platform writes
 * (`title`, `card`, `updated`) are set, and the body is replaced.
 */
export function buildWorldDescription(existing: string | null, write: DescriptionWrite): string {
  const kept = existing === null ? {} : split(existing).data;
  const data = { ...kept, title: write.title, card: { ...write.card }, updated: write.updated };
  const head = stringify(data, { lineWidth: 0 });
  return write.body === '' ? `---\n${head}---\n` : `---\n${head}---\n\n${write.body}\n`;
}

/** Where a link of a description goes: https and mail as written, a page of the site, an anchor; nothing else. */
export function descriptionLink(href: string): Link {
  if (/^https?:\/\//i.test(href)) return { href, external: true };
  if (/^mailto:/i.test(href) || /^\/(?!\/)/.test(href) || href.startsWith('#')) {
    return { href, external: false };
  }
  return { href: '#', external: false };
}

/** The description's markdown → the HTML a page shows (every character escaped but the tags drawn), its headings one level down. */
export function descriptionHtml(body: string): string {
  return renderArchive(demoteHeadings(body, 1), descriptionLink);
}

// ---- The descriptions an install holds ---------------------------------------

/** `<community>/<world>` → the description its community keeps for it. */
export type Descriptions = ReadonlyMap<string, WorldDescription>;

/** The key of a world's description in `Descriptions`. */
export const descriptionKey = (community: string, world: string): string => `${community}/${world}`;

const PLACED = /\/archive-repo\/([^/]+)\/files\/worlds\/([^/]+)\/description\.md$/;

/** The globbed texts of the archives (`<…>/archive-repo/<community>/files/worlds/<world>/description.md`) → the descriptions, by key. */
export function descriptionsFrom(texts: Readonly<Record<string, string>>): Descriptions {
  const found = new Map<string, WorldDescription>();
  for (const [path, raw] of Object.entries(texts)) {
    const at = PLACED.exec(path);
    if (at !== null)
      found.set(descriptionKey(at[1] as string, at[2] as string), parseWorldDescription(raw));
  }
  return found;
}

/** A world's description among the fetched ones and the snapshot's (the snapshot alone when forced), or null. */
export function pickDescription(
  community: string,
  world: string,
  forced: boolean,
  real: Descriptions,
  fixture: Descriptions,
): WorldDescription | null {
  const key = descriptionKey(community, world);
  return (forced ? undefined : real.get(key)) ?? fixture.get(key) ?? null;
}

// ---- What a save sends ------------------------------------------------------

/** The words the routes answer with. */
export const DESCRIPTION_PROBLEMS = {
  world: 'world must be a world id: lowercase letters, digits and single hyphens',
  card: `card must be { es, en }, each a line of at most ${WORLD_LIMITS.card} characters or empty`,
  description: `description must be text of at most ${WORLD_LIMITS.description} characters or empty`,
  empty: 'write the card or the description: both are empty',
  unknown: 'no such world',
  notYours: 'only whoever runs the community that keeps a world writes its description',
  noArchive: 'this community keeps no archive repository to write in',
  notConfigured: 'this install has no archive forge to write the description in',
  notImplemented: 'writing a description is not available on this install yet',
  failed: 'the archive could not be written',
} as const;

// eslint-disable-next-line no-control-regex -- deliberately matches control characters to remove them
const CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

/** One line: line breaks fold to a space, control characters go, the ends are trimmed. */
const oneLine = (text: string): string =>
  text
    .replace(CONTROLS, '')
    .replace(/\s*[\r\n]+\s*/g, ' ')
    .trim();

/** A document's text: one kind of line break, control characters gone, the ends trimmed. */
const document = (text: string): string =>
  text.replace(/\r\n?/g, '\n').replace(CONTROLS, '').trim();

const card = z.string().transform(oneLine).pipe(z.string().max(WORLD_LIMITS.card));

const writeBody = z
  .object({
    world: z.string().refine((value) => readWorldId(value) !== undefined),
    card: z.object({ es: card, en: card }).strict(),
    description: z.string().transform(document).pipe(z.string().max(WORLD_LIMITS.description)),
  })
  .strict();

export interface WorldDescriptionBody {
  readonly world: string;
  readonly card: CardLines;
  readonly description: string;
}

/** The body of a save, read in words: the description to write, or every problem. */
export function readDescriptionBody(
  json: unknown,
):
  | { readonly ok: true; readonly value: WorldDescriptionBody }
  | { readonly ok: false; readonly problems: readonly string[] } {
  const parsed = writeBody.safeParse(json);
  if (!parsed.success) {
    const where = new Set(parsed.error.issues.map((issue) => issue.path[0]));
    const named: readonly (readonly [string, string])[] = [
      ['world', DESCRIPTION_PROBLEMS.world],
      ['card', DESCRIPTION_PROBLEMS.card],
      ['description', DESCRIPTION_PROBLEMS.description],
    ];
    const problems = named.filter(([key]) => where.has(key)).map(([, words]) => words);
    // A body of another shape (an extra key, not an object) is none of the four.
    return { ok: false, problems: problems.length > 0 ? problems : [DESCRIPTION_PROBLEMS.card] };
  }
  const { card: lines, description } = parsed.data;
  if (lines.es === '' && lines.en === '' && description === '') {
    return { ok: false, problems: [DESCRIPTION_PROBLEMS.empty] };
  }
  return { ok: true, value: parsed.data };
}
