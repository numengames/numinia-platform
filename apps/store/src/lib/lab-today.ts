/**
 * What the workshop says of today, and its search index, read by the platform's server for an Oracle.
 * A block the workshop could not read is null (not «nothing»), and an address in the index is kept
 * only when it stays on the configured origin.
 */
import type { LabSectionKey } from './lab';
import type { Mission, MissionState } from './lab-missions';

export interface TodayThing {
  readonly id: string;
  readonly title: string;
}
export interface TodayDecision extends TodayThing {
  /** Days it has been waiting. */
  readonly days: number | null;
}
export interface TodayRunning extends TodayThing {
  readonly since: string | null;
  readonly agents: number | null;
}
export interface TodayNews {
  readonly title: string;
  readonly version: string | null;
  readonly when: string | null;
}
export interface LabToday {
  readonly decisions: readonly TodayDecision[] | null;
  readonly changes: readonly TodayThing[] | null;
  readonly validate: readonly TodayThing[] | null;
  /** The services of this computer that do not answer. */
  readonly silent: readonly { readonly name: string; readonly port: number | null }[] | null;
  readonly running: readonly TodayRunning[] | null;
  /** Agents at work without a mission. */
  readonly loose: number;
  readonly news: readonly TodayNews[] | null;
}

export interface LabFound {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly room: LabSectionKey;
  /** The place inside the room, when it is a page of the workshop. */
  readonly place: string | null;
  /** A page of the workshop; a mission is opened by its id on the platform. */
  readonly href: string | null;
  readonly mission: string | null;
  /** Of a mission: how it stands, and its area. */
  readonly state?: MissionState;
  readonly area?: string | null;
}

/** A done mission on its day. */
export interface LabDone {
  readonly id: string;
  readonly title: string;
  readonly area: string | null;
  /** YYYY-MM-DD, in the house's own time. */
  readonly day: string;
}

export const TODAY_TIMEOUT_MS = 6000;
const FOUND_MAX = 24;
const ROOMS: Readonly<Record<string, LabSectionKey>> = {
  Hoy: 'hoy',
  Probar: 'probar',
  Misiones: 'misiones',
  Biblioteca: 'biblioteca',
  Infraestructura: 'infraestructura',
};

type Row = Record<string, unknown>;
const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
const count = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const moment = (value: unknown): string | null => {
  const at = text(value);
  return at !== null && !Number.isNaN(Date.parse(at)) ? at : null;
};
const isRow = (value: unknown): value is Row =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const list = <T>(value: unknown, shape: (row: Row) => T | null): T[] | null =>
  Array.isArray(value)
    ? value
        .filter(isRow)
        .map(shape)
        .filter((item): item is T => item !== null)
    : null;

function thing(row: Row): TodayThing | null {
  const id = text(row['id']);
  const title = text(row['titulo']);
  return id === null || title === null ? null : { id, title };
}

export function shapeToday(raw: unknown): LabToday | null {
  if (!isRow(raw) || raw['ok'] !== true) return null;
  const going = isRow(raw['marcha']) ? raw['marcha'] : null;
  return {
    decisions: list(raw['decisiones'], (row) => {
      const base = thing(row);
      return base && { ...base, days: count(row['dias']) };
    }),
    changes: list(raw['revision'], thing),
    validate: list(raw['validar'], thing),
    silent: list(raw['servicios'], (row) => {
      const name = text(row['nombre']);
      return name === null || row['responde'] !== false
        ? null
        : { name, port: count(row['puerto']) };
    }),
    running: list(going?.['misiones'], (row) => {
      const base = thing(row);
      return (
        base && { ...base, since: moment(row['inicio']), agents: count(row['agentes']) || null }
      );
    }),
    loose: count(going?.['sueltos']) ?? 0,
    news: list(raw['cambios'], (row) => {
      const title = text(row['titulo']);
      return title === null
        ? null
        : { title, version: text(row['version']), when: moment(row['cuando']) };
    }),
  };
}

/** How many things wait for the Oracle's word. */
export function waitingOf(today: LabToday): number {
  return [today.decisions, today.changes, today.validate, today.silent].reduce(
    (total, block) => total + (block?.length ?? 0),
    0,
  );
}

async function ask(url: string, fetcher: typeof fetch): Promise<unknown> {
  try {
    const response = await fetcher(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(TODAY_TIMEOUT_MS),
      cache: 'no-store',
    });
    return response.ok ? ((await response.json()) as unknown) : null;
  } catch {
    return null;
  }
}

export async function readToday(origin: string, fetcher: typeof fetch): Promise<LabToday | null> {
  return shapeToday(await ask(`${origin}/qa/api/hoy`, fetcher));
}

/** Whether the workshop answers at all, for when only «today» fails. */
export async function labAwake(origin: string, fetcher: typeof fetch): Promise<boolean> {
  return (await ask(`${origin}/qa/api/temas`, fetcher)) !== null;
}

/** Lower case, without accents: «Diseño» is found by «diseno». */
const plain = (value: string): string =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Every word asked for must be there; those in the name come first. */
function ranked<T>(items: readonly T[], query: string, read: (item: T) => [string, string]): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const inName: T[] = [];
  const inText: T[] = [];
  for (const item of items) {
    const [name, rest] = read(item).map(plain) as [string, string];
    if (words.every((word) => name.includes(word))) inName.push(item);
    else if (words.every((word) => name.includes(word) || rest.includes(word))) inText.push(item);
  }
  return [...inName, ...inText].slice(0, FOUND_MAX);
}

/** The workshop's own index, as places of the five rooms. */
export function shapeIndex(origin: string, raw: unknown): LabFound[] {
  return (
    list(raw, (row): LabFound | null => {
      const name = text(row['t']);
      const address = text(row['u']);
      const [first = '', ...rest] = (text(row['d']) ?? '').split(' › ');
      const room = ROOMS[first];
      if (name === null || address === null || room === undefined) return null;
      if (!URL.canParse(address, `${origin}/`)) return null;
      const url = new URL(address, `${origin}/`);
      if (url.origin !== origin) return null;
      return {
        id: `page:${address}:${name}`,
        name,
        text: text(row['x']) ?? '',
        room,
        place: rest.join(' › ') || null,
        href: url.href,
        mission: null,
      };
    }) ?? []
  );
}

export async function findPages(
  origin: string,
  query: string,
  fetcher: typeof fetch,
): Promise<LabFound[]> {
  const index = shapeIndex(origin, await ask(`${origin}/buscar.json`, fetcher));
  return ranked(index, query, (item) => [item.name, item.text]);
}

export function findMissions(missions: readonly Mission[], query: string): LabFound[] {
  return ranked(missions, query, (item) => [`${item.title} ${item.id}`, item.text ?? '']).map(
    (item) => ({
      id: `mission:${item.id}`,
      name: item.title,
      text: item.text ?? '',
      room: 'misiones',
      place: null,
      href: null,
      mission: item.id,
      state: item.state,
      area: item.area,
    }),
  );
}

const houseDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** What was done in a month (YYYY-MM), newest first; with words, only what has them all. */
export function doneIn(missions: readonly Mission[], month: string, query: string): LabDone[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return missions.flatMap((item) => {
    if (item.state !== 'done' || item.end === null) return [];
    const day = houseDay.format(new Date(item.end));
    if (!day.startsWith(`${month}-`)) return [];
    const read = plain(`${item.title} ${item.id} ${item.text ?? ''}`);
    return words.every((word) => read.includes(word))
      ? [{ id: item.id, title: item.title, area: item.area, day }]
      : [];
  });
}
