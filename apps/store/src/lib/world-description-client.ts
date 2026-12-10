/**
 * A world's description, the browser's side (2026-12-05): asking whether the
 * session may write it (and what it holds now), what an editor holds while it
 * is open, what is wrong with it before it goes, and the save. The file and its
 * rules are lib/world-description.ts's; the doors, lib/world-description-api.ts.
 *
 * Pure but for the `fetch` it is handed (a test hands a double); no zod, so a
 * page script may import it. What it reads is untrusted: the server decides who
 * may, this only decides whether a control is drawn.
 */

/** What the card and the description may hold, in characters. The card is the line a list's card shows. */
export const WORLD_LIMITS = { card: 140, description: 4000 } as const;

/** A text in the two languages the editors write; the other three read the English. */
export interface Pair {
  readonly es: string;
  readonly en: string;
}

/** A world's description as the server says it stands. */
export interface DescriptionView {
  readonly world: string;
  readonly community: string;
  /** The world's name, which the document records. */
  readonly title: string;
  readonly card: Pair;
  readonly description: string;
  readonly updated: string;
}

/** What an editor holds: the card as typed and the description as typed. */
export interface DescriptionDraft {
  readonly card: Pair;
  readonly description: string;
}

/** What a save sends. */
export interface DescriptionSave extends DescriptionDraft {
  readonly world: string;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
type Rec = Readonly<Record<string, unknown>>;

const URL_OF = '/api/world-description';

const isRecord = (value: unknown): value is Rec =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';

function pairOf(value: unknown): Pair | undefined {
  return isRecord(value) && isText(value['es']) && isText(value['en'])
    ? { es: value['es'], en: value['en'] }
    : undefined;
}

/** A description as the server says it, or undefined when it is not one. */
export function readView(value: unknown): DescriptionView | undefined {
  if (!isRecord(value)) return undefined;
  const card = pairOf(value['card']);
  const { world, community, title, description, updated } = value;
  if (
    card === undefined ||
    !isText(world) ||
    !isText(community) ||
    !isText(title) ||
    !isText(description) ||
    !isText(updated)
  ) {
    return undefined;
  }
  return { world, community, title, card, description, updated };
}

/**
 * Whether the session may write this world's description — and, only then, what it holds now.
 * Null for anyone who may not, for a failed request and for an answer out of shape.
 */
export async function loadDescription(
  fetcher: Fetcher,
  world: string,
): Promise<DescriptionView | null> {
  try {
    const response = await fetcher(`${URL_OF}?world=${encodeURIComponent(world)}`, {
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return null;
    const json: unknown = await response.json();
    if (!isRecord(json) || json['may'] !== true) return null;
    return readView(json['description']) ?? null;
  } catch {
    return null;
  }
}

/** The card's line for a language: that language's, else the other one's; null when neither is written. */
export function cardLine(card: Pair | null | undefined, locale: string): string | null {
  if (card === null || card === undefined) return null;
  const line = locale === 'es' ? card.es || card.en : card.en || card.es;
  return line === '' ? null : line;
}

/** A line of text: line breaks fold to a space, the ends are trimmed. */
export function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

/** The draft of a description as it stands. */
export function draftOf(view: DescriptionView): DescriptionDraft {
  return { card: { ...view.card }, description: view.description };
}

/** What a save sends of a draft: the card on one line, both texts trimmed. */
export function saveOf(world: string, draft: DescriptionDraft): DescriptionSave {
  return {
    world,
    card: { es: oneLine(draft.card.es), en: oneLine(draft.card.en) },
    description: draft.description.replace(/\r\n?/g, '\n').trim(),
  };
}

/** Whether the draft would save anything different from what was loaded. */
export function changed(view: DescriptionView, draft: DescriptionDraft): boolean {
  return (
    JSON.stringify(saveOf(view.world, draft)) !== JSON.stringify(saveOf(view.world, draftOf(view)))
  );
}

/** What is wrong, by the control it belongs to: `card-es`, `card-en`, `description`. */
export type Problem = 'empty' | 'long';
export type DescriptionProblems = Readonly<Record<string, Problem>>;

/** What is wrong with a draft before it goes: a card or a text too long, or nothing written at all. */
export function problemsOf(draft: DescriptionDraft): DescriptionProblems {
  const sent = saveOf('', draft);
  const found: Record<string, Problem> = {};
  if (sent.card.es.length > WORLD_LIMITS.card) found['card-es'] = 'long';
  if (sent.card.en.length > WORLD_LIMITS.card) found['card-en'] = 'long';
  if (sent.description.length > WORLD_LIMITS.description) found['description'] = 'long';
  if (sent.card.es === '' && sent.card.en === '' && sent.description === '') {
    found['description'] = 'empty';
  }
  return found;
}

/** Why a save did not go, in the browser's terms. */
export type Failure = 'refused' | 'forbidden' | 'not-configured' | 'not-implemented' | 'failed';

export type SaveResult =
  | {
      readonly ok: true;
      readonly view: DescriptionView;
      /** The description as the page draws it: markdown rendered by the server, every character escaped. */
      readonly html: string;
    }
  | { readonly ok: false; readonly problem: Failure };

const FAILURES: Readonly<Record<number, Failure>> = {
  400: 'refused',
  404: 'refused',
  403: 'forbidden',
  501: 'not-implemented',
  503: 'not-configured',
};

/** Saves a description: the answer is the description as it stands now, or why it did not go. */
export async function saveDescription(
  fetcher: Fetcher,
  save: DescriptionSave,
): Promise<SaveResult> {
  try {
    const response = await fetcher(URL_OF, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(save),
    });
    if (!response.ok) return { ok: false, problem: FAILURES[response.status] ?? 'failed' };
    const json: unknown = await response.json();
    const view = isRecord(json) ? readView(json['description']) : undefined;
    const html = isRecord(json) ? json['html'] : undefined;
    return view === undefined || !isText(html)
      ? { ok: false, problem: 'failed' }
      : { ok: true, view, html };
  } catch {
    return { ok: false, problem: 'failed' };
  }
}
