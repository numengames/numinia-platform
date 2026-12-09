/**
 * The timeline shown before a community is closed (D-131, 2026-12-09, Pablo: «when you press
 * destroy, different steps must come that explain what will happen as time goes on […] what
 * happens to each piece of data and why […] and that the process complies with the law»).
 * Pure: no clock, no DOM — the instant is passed in, and the words come in as a parameter
 * (`i18n/community-closure-timeline.ts`).
 *
 * One table: five stages, in order — today, the trash, the night the trash runs out, the locked
 * books, and after. Each stage lists its items; an item says which kinds of data it is about,
 * what happens to them (an effect), which laws it rests on, and whether the code really does it
 * yet. What each item claims is what the till's closure really does today (apps/till
 * `src/db/closures.ts`, header and purge; `src/lib/closures.ts`) and what the store does when it
 * closes (`/api/admin/community-file`). Where the code does not do it yet, `pending` says so.
 *
 * Dates come from the named terms of `community-closure.ts` (TRASH_DAYS, BOOKS_KEPT_YEARS), never
 * from a number of their own. The legal references keep their Spanish names in every language and
 * every one of them is still to be confirmed with the accountant and the lawyer.
 */

import {
  BOOKS_KEPT_YEARS,
  DAY_MS,
  TRASH_DAYS,
  dayWords,
  plusYears,
  withTerms,
} from './community-closure';

/** The stages, in the order they happen. */
export const STAGE_IDS = ['today', 'trash', 'night', 'books', 'after'] as const;
export type StageId = (typeof STAGE_IDS)[number];

/** The kinds of data a community holds, as a person would name them. */
export const KIND_IDS = [
  'page',
  'people',
  'encounters',
  'agents',
  'settings',
  'balance',
  'books',
  'logs',
  'archive',
] as const;
export type KindId = (typeof KIND_IDS)[number];

/** What a stage does to a kind of data. */
export const EFFECT_IDS = [
  'hidden',
  'kept',
  'refused',
  'reversible',
  'erased',
  'refunded',
  'notRefunded',
  'locked',
  'untouched',
  'destroyed',
] as const;
export type EffectId = (typeof EFFECT_IDS)[number];

/** Every line of the timeline: one text each, in every language. */
export const ITEM_IDS = [
  'today.page',
  'today.people',
  'today.balance',
  'trash.restore',
  'trash.balance',
  'night.page',
  'night.people',
  'night.encounters',
  'night.agents',
  'night.settings',
  'night.refund',
  'night.gifts',
  'books.ledger',
  'books.logs',
  'books.archive',
  'after.books',
] as const;
export type ItemId = (typeof ITEM_IDS)[number];

/** The laws the timeline leans on. */
export const LEGAL_IDS = ['rgpd17', 'rgpd5e', 'lopdgdd32', 'comercio30', 'lgt', 'ley21'] as const;
export type LegalId = (typeof LEGAL_IDS)[number];

export interface LegalRef {
  /** The reference as the law is named: Spanish in every language. */
  readonly name: string;
  /** True while it is not even settled that the law applies (the balance as electronic money). */
  readonly open: boolean;
}

/**
 * Every reference is TO BE CONFIRMED with the accountant and the lawyer: the screens say so on
 * each line that shows one.
 */
export const LEGAL_REFS: Readonly<Record<LegalId, LegalRef>> = {
  rgpd17: { name: 'RGPD art. 17 (derecho de supresión)', open: false },
  rgpd5e: { name: 'RGPD art. 5.1.e (limitación del plazo de conservación)', open: false },
  lopdgdd32: { name: 'LOPDGDD art. 32 (bloqueo de datos)', open: false },
  comercio30: {
    name: 'Código de Comercio art. 30 (conservar libros y justificantes seis años)',
    open: false,
  },
  lgt: {
    name: 'Ley General Tributaria arts. 66 y 70 (prescripción de cuatro años y obligación de conservar)',
    open: false,
  },
  ley21: { name: 'Ley 21/2011, de dinero electrónico (reembolso)', open: true },
};

export interface TimelineItem {
  readonly id: ItemId;
  readonly kinds: readonly KindId[];
  readonly effect: EffectId;
  readonly refs: readonly LegalId[];
  /** True when the code does not do it yet, or it is an open question for the lawyer. */
  readonly pending: boolean;
}

const item = (
  id: ItemId,
  kinds: readonly KindId[],
  effect: EffectId,
  refs: readonly LegalId[] = [],
  pending = false,
): TimelineItem => ({ id, kinds, effect, refs, pending });

/**
 * The table. Read against the code:
 *  - today: the store turns the card's page to house visibility; the till opens the closure and
 *    refuses top-ups; every list hides the account; nothing is erased.
 *  - the trash: the owner or the house may restore until `restore_until`.
 *  - the night: `purgeDue` erases the page, people, encounters and RSVPs, agents and tokens,
 *    settings, terms and placements, and writes one refund order per top-up lot's remainder
 *    (never a gift); the orders stay `due`, nothing sends them to Stripe yet.
 *  - the books: ledger, checkouts, profile name and worlds stay; the logs stay (an open question);
 *    the archive repository in the forge is not touched.
 *  - after: destroying the books is a manual step.
 */
const ITEMS: Readonly<Record<StageId, readonly TimelineItem[]>> = {
  today: [
    item('today.page', ['page'], 'hidden'),
    item('today.people', ['people', 'encounters', 'agents', 'settings'], 'kept'),
    item('today.balance', ['balance'], 'refused'),
  ],
  trash: [
    item('trash.restore', ['page', 'people', 'encounters', 'agents', 'settings'], 'reversible', [
      'rgpd5e',
    ]),
    item('trash.balance', ['balance'], 'kept'),
  ],
  night: [
    item('night.page', ['page'], 'erased', ['rgpd17', 'rgpd5e']),
    item('night.people', ['people'], 'erased', ['rgpd17', 'rgpd5e']),
    item('night.encounters', ['encounters'], 'erased', ['rgpd17', 'rgpd5e']),
    item('night.agents', ['agents'], 'erased', ['rgpd17', 'rgpd5e']),
    item('night.settings', ['settings'], 'erased', ['rgpd17', 'rgpd5e']),
    item('night.refund', ['balance'], 'refunded', ['ley21'], true),
    item('night.gifts', ['balance'], 'notRefunded'),
  ],
  books: [
    item('books.ledger', ['books'], 'locked', ['lopdgdd32', 'comercio30', 'lgt']),
    item('books.logs', ['logs'], 'kept', ['rgpd5e'], true),
    item('books.archive', ['archive'], 'untouched', [], true),
  ],
  after: [item('after.books', ['books', 'logs'], 'destroyed', ['rgpd5e', 'comercio30'], true)],
};

/** The stages that can still be undone. */
const REVERSIBLE: readonly StageId[] = ['today', 'trash'];

/**
 * The hour (UTC) of the till's nightly run, which also purges the closures whose trash ran out.
 * Mirrors the first cron of `apps/till/wrangler.jsonc` («30 0 * * *»).
 */
export const NIGHTLY_RUN_UTC = { hour: 0, minute: 30 } as const;

/**
 * The first nightly run at or after the end of the trash of a community closed at `closedAt`:
 * the till purges a closure whose `restore_until` has passed (`restore_until <= now`).
 */
export function purgeRun(closedAt: Date): Date {
  const until = closedAt.getTime() + TRASH_DAYS * DAY_MS;
  const run = new Date(until);
  run.setUTCHours(NIGHTLY_RUN_UTC.hour, NIGHTLY_RUN_UTC.minute, 0, 0);
  if (run.getTime() < until) run.setUTCDate(run.getUTCDate() + 1);
  return run;
}

export interface TimelineStage {
  readonly id: StageId;
  /**
   * The day the stage is named by, an ISO instant read in UTC: today; the day the trash ends; the
   * evening of the night the run happens in; the day the books' lock ends (also «after» starts).
   */
  readonly date: string;
  /** Whether what the stage does can still be undone. */
  readonly reversible: boolean;
  readonly items: readonly TimelineItem[];
}

/** The five stages of closing a community at `now`, with their dates. */
export function closureTimeline(now: Date): TimelineStage[] {
  const run = purgeRun(now);
  const evening = new Date(run.getTime() - DAY_MS);
  const dates: Record<StageId, string> = {
    today: now.toISOString(),
    trash: new Date(now.getTime() + TRASH_DAYS * DAY_MS).toISOString(),
    night: evening.toISOString(),
    books: plusYears(run, BOOKS_KEPT_YEARS),
    after: plusYears(run, BOOKS_KEPT_YEARS),
  };
  return STAGE_IDS.map((id) => ({
    id,
    date: dates[id],
    reversible: REVERSIBLE.includes(id),
    items: ITEMS[id],
  }));
}

export interface StageWords {
  /** The heading; `{date}`, `{trashDays}`, `{years}`. */
  readonly title: string;
  /** One or two words for the progress line. */
  readonly short: string;
  /** When it is; `{date}`, `{trashDays}`, `{years}`. */
  readonly when: string;
  /** One sentence for the compact list. */
  readonly summary: string;
  /** Why the stage exists. */
  readonly why: string;
}

/** Everything the timeline says, in one language. Placeholders: `{date}`, `{trashDays}`, `{years}`, `{refundDays}`. */
export interface ClosureTimelineWords {
  /** `{n}`, `{total}`. */
  readonly stepOf: string;
  readonly back: string;
  readonly next: string;
  /** The accessible name of the progress line. */
  readonly progress: string;
  /** The heading of the compact list of the whole path. */
  readonly allTitle: string;
  /** Said at the last step, before the id is asked. */
  readonly lastLead: string;
  readonly whyLabel: string;
  readonly legalLabel: string;
  /** «por confirmar con gestoría y abogado». */
  readonly toConfirm: string;
  /** After a law that may not even apply. */
  readonly openCondition: string;
  readonly pendingLabel: string;
  readonly reversibleLabel: string;
  readonly finalLabel: string;
  readonly effects: Readonly<Record<EffectId, string>>;
  readonly kinds: Readonly<Record<KindId, string>>;
  readonly stages: Readonly<Record<StageId, StageWords>>;
  readonly items: Readonly<Record<ItemId, string>>;
}

export interface ItemView {
  readonly id: ItemId;
  /** The kinds of data it is about, as one line. */
  readonly kinds: string;
  readonly effect: EffectId;
  readonly effectLabel: string;
  readonly text: string;
  readonly pending: boolean;
  /** The legal line, marked as still to be confirmed; null when the item rests on no law. */
  readonly legal: string | null;
}

export interface StageView {
  readonly id: StageId;
  readonly title: string;
  readonly short: string;
  /** The day in a few characters for the progress line: «8 ene 2027». */
  readonly shortDate: string;
  readonly when: string;
  readonly summary: string;
  readonly why: string;
  readonly reversible: boolean;
  /** True when the heading already says the day, so a list need not repeat it. */
  readonly dated: boolean;
  readonly items: readonly ItemView[];
}

/** A day as a few characters in a person's language: «8 ene 2027». Read in UTC. */
export function shortDay(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

/** The legal line of an item: «Base legal (por confirmar…): …»; null without a law. */
function legalLine(refs: readonly LegalId[], words: ClosureTimelineWords): string | null {
  if (refs.length === 0) return null;
  const names = refs.map((id) => {
    const ref = LEGAL_REFS[id];
    return ref.open ? `${ref.name} — ${words.openCondition}` : ref.name;
  });
  return `${words.legalLabel} (${words.toConfirm}): ${names.join('; ')}`;
}

/** The timeline in words: every text filled with its dates and terms, ready to draw. */
export function describeTimeline(
  stages: readonly TimelineStage[],
  words: ClosureTimelineWords,
  locale: string,
): StageView[] {
  return stages.map((stage) => {
    const text = words.stages[stage.id];
    const fill = (line: string): string =>
      withTerms(line).replaceAll('{date}', dayWords(stage.date, locale));
    return {
      id: stage.id,
      title: fill(text.title),
      short: text.short,
      shortDate: shortDay(stage.date, locale),
      when: fill(text.when),
      summary: fill(text.summary),
      why: fill(text.why),
      reversible: stage.reversible,
      dated: text.title.includes('{date}'),
      items: stage.items.map((entry) => ({
        id: entry.id,
        kinds: entry.kinds.map((kind) => words.kinds[kind]).join(' · '),
        effect: entry.effect,
        effectLabel: words.effects[entry.effect],
        text: fill(words.items[entry.id]),
        pending: entry.pending,
        legal: legalLine(entry.refs, words),
      })),
    };
  });
}
