/**
 * «Crear → Un encuentro» for real (cut M, 2026-10-17): encounters
 * («encuentros», code `ritual`) published from the site by someone who runs
 * a community, kept in the till (apps/till migration 0015), shown next to
 * the register's files everywhere the files are shown.
 *
 * - The pure part (top): a till row turned into the same `Ritual` shape the
 *   pages read (`ritualFromTill`), the merge of files and rows
 *   (`allRituals`), the readers of what a browser sends and the words of
 *   the till's refusals. The fixture desk and the pages share these.
 * - The doors (bottom, server only): POST /api/ritual (publish), POST
 *   /api/ritual/cancel, GET /api/rituals?upcoming=1 (public, cached 60 s),
 *   each answered from the till's desk. Who asks is the session's, read
 *   from our own signed cookie, never from a body; the trust model is
 *   lib/accounts-source.ts's.
 */

import { z } from 'zod';
import {
  MEANWHILE,
  type AccountDesk,
  type Asker,
  type DeskRitual,
  type DeskRitualDraft,
  type DeskRitualEdit,
  type DeskRitualMode,
} from './accounts';
import {
  byStart,
  type Community,
  type Localized,
  type Ritual,
  type RitualStatus,
} from './communities';
import { mergedCommunities } from './community-resolve';
import { communityAccountId, readCommunityId } from './community-teams';
import { logEvent } from './telemetry';
import { maySee, ownerRules, sightOf } from './world-owner';
import { answer, ask, bodyOf, lowercase, notBound, type Log } from './worlds-homes';

const RITUAL_MODES = ['in-person', 'online', 'mixed'] as const satisfies readonly DeskRitualMode[];

/** The lengths the till holds too (apps/till lib/rituals.ts). */
export const RITUAL_TITLE_MAX = 120;
export const RITUAL_WHERE_MAX = 200;
export const RITUAL_NOTE_MAX = 600;

const TILL_RITUAL_ID = /^rit_[0-9a-f]{16}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const WORLD_ID = /^[a-z0-9][a-z0-9-]{0,99}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** The till's words for each refusal (apps/till lib/rituals.ts RITUAL_PROBLEMS), which the routes read. */
export const RITUAL_PROBLEMS = {
  draft: 'draft: { communityId, title, start, end?, mode, where, note?, worldId? }',
  ritualId: 'ritualId must be an encounter id of the till (rit_ and 16 hex)',
  notAllowed:
    'only the house or an administrator of the community publishes and cancels its encounters',
  noSuchRitual: 'no such encounter',
  cancelled: 'that encounter is cancelled already',
  noOrganization: 'the organization of that community is not open: nobody runs it yet',
  edit: 'edit: { communityId, ritualId, title, start, end }',
} as const;

/**
 * Over already, as something new: a timed one by its end instant (or its start); a whole day only
 * once it has ended everywhere (UTC-12), since a day carries no zone and nobody's today is refused.
 */
export function isPastDraft(draft: DeskRitualDraft, nowMs: number): boolean {
  const last = draft.end ?? draft.start;
  return last.includes('T')
    ? Date.parse(last) < nowMs
    : Date.parse(`${last}T00:00:00Z`) + 36 * 3_600_000 <= nowMs;
}

/** A till id (`rit_` and 16 hex) tells a till encounter from a file's (a slug). */
export function isTillRitualId(id: string): boolean {
  return TILL_RITUAL_ID.test(id);
}

export function readTillRitualId(value: unknown): string | undefined {
  return typeof value === 'string' && TILL_RITUAL_ID.test(value) ? value : undefined;
}

/** Trimmed text of 1 to `max` characters without control characters, or undefined. */
function readText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string' || CONTROL.test(value)) return undefined;
  const text = value.trim();
  return text.length >= 1 && text.length <= max ? text : undefined;
}

/** The note: null for nothing or blank, the trimmed text up to 600 clean characters, undefined otherwise. */
export function readRitualNote(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || CONTROL.test(value)) return undefined;
  const note = value.trim();
  if (note.length === 0) return null;
  return note.length <= RITUAL_NOTE_MAX ? note : undefined;
}

function readMode(value: unknown): DeskRitualMode | undefined {
  return RITUAL_MODES.some((mode) => mode === value) ? (value as DeskRitualMode) : undefined;
}

/** A day the calendar has: `2027-02-30` parses, but rolls over to March. */
const realDay = (text: string): boolean => {
  const day = text.slice(0, 10);
  const read = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(read.getTime()) && read.toISOString().startsWith(day);
};

/** When: both days (the end its inclusive last day, absent = the start) or both UTC instants, the end not before the start. */
function readWhen(start: unknown, end: unknown): { start: string; end: string | null } | undefined {
  if (typeof start !== 'string') return undefined;
  if (end !== undefined && end !== null && typeof end !== 'string') return undefined;
  const last = typeof end === 'string' ? end : null;
  const asDay = DAY.test(start);
  if (!asDay && !INSTANT.test(start)) return undefined;
  if (!realDay(start) || (!asDay && Number.isNaN(Date.parse(start)))) return undefined;
  if (last === null) return { start, end: null };
  if (asDay ? !DAY.test(last) : !INSTANT.test(last)) return undefined;
  if (!realDay(last) || (!asDay && Number.isNaN(Date.parse(last))) || last < start)
    return undefined;
  return { start, end: last };
}

/** What a browser sends to publish — `{ communityId, title, start, end?, mode, where, note?, worldId? }` — or null. */
export function readRitualDraft(json: unknown): DeskRitualDraft | null {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return null;
  const record = json as Readonly<Record<string, unknown>>;
  const communityId = readCommunityId(record.communityId);
  const title = readText(record.title, RITUAL_TITLE_MAX);
  const when = readWhen(record.start, record.end);
  const mode = readMode(record.mode);
  const where = readText(record.where, RITUAL_WHERE_MAX);
  const note = readRitualNote(record.note);
  const worldId =
    record.worldId === undefined || record.worldId === null
      ? null
      : typeof record.worldId === 'string' && WORLD_ID.test(record.worldId)
        ? record.worldId
        : undefined;
  const known = ['communityId', 'title', 'start', 'end', 'mode', 'where', 'note', 'worldId'];
  if (
    Object.keys(record).some((key) => !known.includes(key)) ||
    communityId === undefined ||
    title === undefined ||
    when === undefined ||
    mode === undefined ||
    where === undefined ||
    note === undefined ||
    worldId === undefined
  ) {
    return null;
  }
  return { communityId, title, start: when.start, end: when.end, mode, where, note, worldId };
}

/** The same text in every locale: a published title or place is a proper name, as TRG26 is. */
function everywhere(text: string): Localized {
  return { en: text, es: text, ja: text, ko: text, 'pt-br': text };
}

const DAY_MS = 86_400_000;

/** Upcoming until the encounter is over (the day after its last day, or its end instant); held after. */
export function tillStatus(row: Pick<DeskRitual, 'end' | 'allDay'>, nowMs: number): RitualStatus {
  const over = row.allDay ? Date.parse(`${row.end}T00:00:00Z`) + DAY_MS : Date.parse(row.end);
  return nowMs < over ? 'upcoming' : 'held';
}

/**
 * A till row as the pages read a file: title and place in every locale,
 * the note as a note, `source` naming the community (what the page shows
 * under «Leído en»), no programme, no image, never of the whole city.
 */
export function ritualFromTill(row: DeskRitual, communityName: string, nowMs: number): Ritual {
  return {
    id: row.id,
    community: row.communityId,
    title: everywhere(row.title),
    start: row.start,
    end: row.end,
    allDay: row.allDay,
    mode: row.mode,
    status: tillStatus(row, nowMs),
    city: false,
    where: everywhere(row.where),
    programme: undefined,
    note: row.note === null ? undefined : everywhere(row.note),
    source: { name: communityName, date: row.createdAt.slice(0, 10) },
    image: undefined,
  };
}

/**
 * Every encounter: the register's files and the till's rows of published
 * communities (a row of a community the register lacks is dropped), by
 * start. The pages that cannot ask the till (static ones) pass no rows and
 * fetch them in the browser into their `data-rituals-live` slot.
 */
export function allRituals(
  files: readonly Ritual[],
  rows: readonly DeskRitual[],
  communities: readonly Community[],
  nowMs: number,
): readonly Ritual[] {
  const fromTill = rows.flatMap((row) => {
    const community = communities.find((entry) => entry.id === row.communityId);
    return community === undefined ? [] : [ritualFromTill(row, community.name, nowMs)];
  });
  // One id, one appointment: the first to carry it stays (the files before the till).
  const seen = new Set<string>();
  const once = [...files, ...fromTill].filter((ritual) => {
    if (seen.has(ritual.id)) return false;
    seen.add(ritual.id);
    return true;
  });
  return once.sort(byStart);
}

// ---- The doors (server only) -------------------------------------------------

const refusal = z.object({ ok: z.literal(false), problems: z.array(z.string()) });
const ritual = z.object({
  id: z.string(),
  communityId: z.string(),
  title: z.string(),
  start: z.string(),
  end: z.string(),
  allDay: z.boolean(),
  mode: z.enum(RITUAL_MODES),
  where: z.string(),
  note: z.string().nullable(),
  worldId: z.string().nullable(),
  createdBy: z.string(),
  createdAt: z.string(),
  cancelledAt: z.string().nullable(),
});

const SHAPES = {
  one: z.union([z.object({ ok: z.literal(true), ritual }), refusal]),
  maybe: z.union([z.object({ ok: z.literal(true), ritual: ritual.nullable() }), refusal]),
  list: z.union([z.object({ ok: z.literal(true), rituals: z.array(ritual) }), refusal]),
} as const;

/** The till's refusal as the browser gets it: 403 for the door, 404 for an encounter not there, 409 for one cancelled, else 400. */
function refused(problems: readonly string[]): Response {
  const status =
    problems.includes(RITUAL_PROBLEMS.notAllowed) ||
    problems.includes(RITUAL_PROBLEMS.noOrganization)
      ? 403
      : problems.includes(RITUAL_PROBLEMS.noSuchRitual)
        ? 404
        : problems.includes(RITUAL_PROBLEMS.cancelled)
          ? 409
          : 400;
  return answer({ error: 'refused', problems }, status);
}

/**
 * Why a community takes no writing now, or null when it does. Retired by its
 * card or closed: refused, filed in the register or not. A filed one still in
 * preparation keeps its owners' rules.
 */
async function withdrawn(
  desk: AccountDesk | null,
  register: readonly Community[],
  communityId: string,
  log: Log,
): Promise<Response | null> {
  const now = await mergedCommunities(desk, register, log);
  if (!now.ok) return now.response;
  const writable = [...now.communities, ...(now.preparing ?? [])];
  return writable.some(({ id }) => id === communityId)
    ? null
    : answer({ error: 'no-community' }, 404);
}

/**
 * POST /api/ritual: the signed-in person publishes an encounter of a
 * community they run. 401 with no session; 404 for a community that is neither
 * of the register nor published from the site, or is retired or closed; 400 for a body out of shape; the
 * till's refusals with their status.
 */
export async function answerCreateRitual(
  desk: AccountDesk | null,
  asker: Asker | null,
  register: readonly Community[],
  request: Request,
  log: Log = logEvent,
  nowMs: number = Date.now(),
): Promise<Response> {
  if (asker === null) return answer({ error: 'sign-in' }, 401);
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const draft = readRitualDraft(body.json);
  if (draft === null) return answer({ error: RITUAL_PROBLEMS.draft }, 400);
  if (isPastDraft(draft, nowMs)) return answer({ error: 'past' }, 400);
  // With no till there are only the files to go by, and nothing to write to.
  if (desk === null) {
    return register.some(({ id }) => id === draft.communityId)
      ? notBound()
      : answer({ error: 'no-community' }, 404);
  }
  const shut = await withdrawn(desk, register, draft.communityId, log);
  if (shut !== null) return shut;
  const asked = await ask(
    log,
    'createRitual',
    () => desk.createRitual(lowercase(asker), draft, asker.house),
    SHAPES.one,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  log({ level: 'info', kind: 'ritual', action: 'created', community: draft.communityId });
  return answer({ ok: true, ritual: asked.value.ritual });
}

/**
 * The rows as `asker` may read them. An encounter in a world keeps that world's id and, as its
 * place, its name: where the asker may not be shown the world (lib/world-owner.ts), the row says
 * whose encounter it is instead of where. A world the till says nothing about counts as private.
 */
export async function withShownPlaces(
  desk: AccountDesk,
  rows: readonly DeskRitual[],
  communities: readonly Community[],
  asker: Asker | null = null,
): Promise<readonly DeskRitual[]> {
  const worlds = [...new Set(rows.flatMap(({ worldId }) => worldId ?? []))];
  if (worlds.length === 0) return rows;
  const rules = await ownerRules(communities, communityAccountId);
  const seen = await Promise.all(
    worlds.map(async (id) => maySee(await sightOf(desk, id, asker, rules))),
  );
  const closed = new Set(worlds.filter((_, index) => seen[index] !== true));
  return rows.map((row) =>
    row.worldId === null || !closed.has(row.worldId)
      ? row
      : {
          ...row,
          worldId: null,
          where: communities.find(({ id }) => id === row.communityId)?.name ?? '',
        },
  );
}

/**
 * A change as a browser sends it — exactly `{ communityId, ritualId, title,
 * start, end }`, with dates the calendar has — or null.
 */
export function readRitualEdit(json: unknown): DeskRitualEdit | null {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return null;
  const record = json as Readonly<Record<string, unknown>>;
  const ritualId = readTillRitualId(record.ritualId);
  const communityId = readCommunityId(record.communityId);
  const title = readText(record.title, RITUAL_TITLE_MAX);
  const when = readWhen(record.start, record.end);
  if (!ritualId || !communityId || !title || !when?.end || Object.keys(record).length !== 5) {
    return null;
  }
  const { start, end } = when;
  // «31 February» parses as a day of March: it must read back as it was written.
  if ([start, end].some((iso) => new Date(iso).toISOString().slice(0, iso.length) !== iso)) {
    return null;
  }
  return { communityId, ritualId, title, start, end };
}

/**
 * PATCH /api/ritual: title and time of a published encounter, by the same
 * people who may cancel it (the till says who), and only while the community
 * takes writing (`withdrawn`). A reply that is not the
 * change asked is not reported as saved.
 */
export async function answerEditRitual(
  desk: AccountDesk | null,
  asker: Asker | null,
  register: readonly Community[],
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null) return answer({ error: 'sign-in' }, 401);
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const edit = readRitualEdit(body.json);
  if (edit === null) return answer({ error: RITUAL_PROBLEMS.edit }, 400);
  if (desk === null) return notBound();
  // The till refuses an encounter of another community, so this id is the one to ask about.
  const shut = await withdrawn(desk, register, edit.communityId, log);
  if (shut !== null) return shut;
  const asked = await ask(
    log,
    'editRitual',
    () => desk.editRitual(lowercase(asker), edit, asker.house),
    SHAPES.one,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) {
    const { problems } = asked.value;
    return problems.includes(MEANWHILE)
      ? answer({ error: 'refused', problems }, 409)
      : refused(problems);
  }
  const row = asked.value.ritual;
  if (
    row.id !== edit.ritualId ||
    row.communityId !== edit.communityId ||
    row.title !== edit.title ||
    row.start !== edit.start ||
    row.end !== edit.end ||
    row.allDay !== DAY.test(edit.start) ||
    row.cancelledAt !== null
  ) {
    return answer({ error: 'unexpected-encounter' }, 502);
  }
  log({ level: 'info', kind: 'ritual', action: 'edited', community: edit.communityId });
  return answer({ ok: true, ritual: row });
}

/** POST /api/ritual/cancel `{ ritualId }`: the same people cancel; once. */
export async function answerCancelRitual(
  desk: AccountDesk | null,
  asker: Asker | null,
  request: Request,
  log: Log = logEvent,
): Promise<Response> {
  if (asker === null) return answer({ error: 'sign-in' }, 401);
  const body = await bodyOf(request);
  if (!body.ok) return body.response;
  const record =
    typeof body.json === 'object' && body.json !== null && !Array.isArray(body.json)
      ? (body.json as Readonly<Record<string, unknown>>)
      : {};
  const ritualId = readTillRitualId(record.ritualId);
  if (ritualId === undefined || Object.keys(record).length !== 1) {
    return answer({ error: 'body: { ritualId }' }, 400);
  }
  if (desk === null) return notBound();
  const asked = await ask(
    log,
    'cancelRitual',
    () => desk.cancelRitual(lowercase(asker), ritualId, asker.house),
    SHAPES.one,
  );
  if (!asked.ok) return asked.response;
  if ('problems' in asked.value) return refused(asked.value.problems);
  log({
    level: 'info',
    kind: 'ritual',
    action: 'cancelled',
    community: asked.value.ritual.communityId,
  });
  return answer({ ok: true, ritual: asked.value.ritual });
}

/** The public list is the same for everyone: a minute in any cache. */
const PUBLIC_HEADERS = { 'cache-control': 'public, max-age=60' } as const;

/** What the public list carries: the row without its author's wallet, and the community's name. */
interface PublicRitual extends Omit<DeskRitual, 'createdBy'> {
  readonly communityName: string;
}

/**
 * GET /api/rituals?upcoming=1&comunidad=a,b: the not cancelled encounters of
 * the till for the published communities, soonest first, each with its
 * community's name. The till answers for every community and knows nothing of
 * which are published, so this is the only place that leaves the others out,
 * whatever register it is given: `mergedCommunities` says which are public now.
 * Public, cached a minute (a signed-in asker's own answer is kept nowhere: it may name a private
 * world of theirs); 503 without a till or with one older than the
 * method — the lists then show the files alone.
 */
export async function answerRituals(
  desk: AccountDesk | null,
  communities: readonly Community[],
  url: URL,
  log: Log = logEvent,
  asker: Asker | null = null,
): Promise<Response> {
  const upcoming = url.searchParams.get('upcoming') === '1';
  const asked = url.searchParams.get('comunidad');
  const ids = asked === null ? null : asked.split(',').map(readCommunityId);
  if (ids !== null && ids.some((id) => id === undefined)) {
    return answer({ error: 'comunidad must be community ids' }, 400);
  }
  if (desk === null) return notBound();
  const listed = await ask(
    log,
    'ritualsOf',
    () => desk.ritualsOf(ids as readonly string[] | null, upcoming),
    SHAPES.list,
  );
  if (!listed.ok) return listed.response;
  if ('problems' in listed.value) return refused(listed.value.problems);
  const now = await mergedCommunities(desk, communities, log);
  if (!now.ok) return now.response;
  const rows = await withShownPlaces(desk, listed.value.rituals, now.communities, asker);
  const rituals: PublicRitual[] = rows.flatMap(({ createdBy: _by, ...row }) => {
    const community = now.communities.find((entry) => entry.id === row.communityId);
    return community === undefined ? [] : [{ ...row, communityName: community.name }];
  });
  return Response.json(
    { ok: true, rituals },
    { headers: asker === null ? PUBLIC_HEADERS : { 'cache-control': 'private, no-store' } },
  );
}

/** What the till says of one encounter. */
export type RitualLookup =
  | { readonly state: 'found'; readonly ritual: DeskRitual }
  | { readonly state: 'missing' }
  | { readonly state: 'unreachable' };

/**
 * One encounter, cancelled or not. «missing» is the till's own word that it
 * has none (or an id no till can hold); without that word (no till, a failed
 * call, a refusal) it is «unreachable», which says nothing about the encounter.
 */
export async function lookUpRitual(
  desk: AccountDesk | null,
  id: string,
  log: Log = logEvent,
): Promise<RitualLookup> {
  if (!isTillRitualId(id)) return { state: 'missing' };
  if (desk === null) return { state: 'unreachable' };
  const asked = await ask(log, 'ritual', () => desk.ritual(id), SHAPES.maybe);
  if (!asked.ok || 'problems' in asked.value) return { state: 'unreachable' };
  const { ritual: found } = asked.value;
  return found === null ? { state: 'missing' } : { state: 'found', ritual: found };
}

/** The row alone, where «not there» and «no answer» come to the same: null. */
export async function tillRitual(
  desk: AccountDesk | null,
  id: string,
  log: Log = logEvent,
): Promise<DeskRitual | null> {
  const looked = await lookUpRitual(desk, id, log);
  return looked.state === 'found' ? looked.ritual : null;
}

const HELD = z.union([
  z.object({ ok: z.literal(true), permissions: z.array(z.string()) }),
  z.object({ ok: z.literal(false), problems: z.array(z.string()) }),
]);

/**
 * Whether this visitor is offered «cancel»: those whose cancel the till takes
 * (apps/till db/rituals.ts `runnerFor`), who hold `administrator` in the
 * organization derived from the community's id — the house only where that
 * organization lets it in; having created the encounter gives nothing. Asked
 * of the desk's `access`; no answer means no offer. Nothing is asked about a
 * cancelled one, as the till logs what the house reads.
 */
export async function mayCancelRitual(
  desk: AccountDesk | null,
  asker: Asker | null,
  ritual: Pick<DeskRitual, 'communityId' | 'cancelledAt'>,
  log: Log = logEvent,
): Promise<boolean> {
  if (desk === null || asker === null || ritual.cancelledAt !== null) return false;
  const account = await communityAccountId(ritual.communityId);
  const asked = await ask(
    log,
    'access',
    () => desk.access(lowercase(asker), account, asker.house),
    HELD,
  );
  return asked.ok && asked.value.ok && asked.value.permissions.includes('administrator');
}

/** The till's rows for a page rendered on demand: empty when the till is not there or refuses. */
export async function tillRituals(
  desk: AccountDesk | null,
  communityIds: readonly string[] | null,
  upcoming: boolean,
  communities: readonly Community[],
  asker: Asker | null = null,
  log: Log = logEvent,
): Promise<readonly DeskRitual[]> {
  if (desk === null) return [];
  return (await readTillRituals(desk, communityIds, upcoming, communities, asker, log)) ?? [];
}

/**
 * The till's rows as `asker` may read them (`withShownPlaces`; a visitor unless said), or null:
 * an exact count must distinguish no encounters from no reliable answer.
 */
export async function readTillRituals(
  desk: AccountDesk,
  communityIds: readonly string[] | null,
  upcoming: boolean,
  communities: readonly Community[],
  asker: Asker | null = null,
  log: Log = logEvent,
): Promise<readonly DeskRitual[] | null> {
  const asked = await ask(
    log,
    'ritualsOf',
    () => desk.ritualsOf(communityIds, upcoming),
    SHAPES.list,
  );
  if (!asked.ok || 'problems' in asked.value) return null;
  return withShownPlaces(desk, asked.value.rituals, communities, asker);
}
