/**
 * The workshop's mission book, read by the platform's server for an Oracle. The book is a page: its
 * missions are the `window.MISIONES=[…]` it carries. A field the book does not give stays null or
 * empty, never invented. The address is always the configured origin's.
 */

export type MissionState = 'waiting' | 'running' | 'review' | 'todo' | 'paused' | 'done' | 'closed';

export interface MissionStep {
  readonly title: string;
  readonly state: string | null;
  readonly agent: string | null;
  /** ISO moment. */
  readonly when: string | null;
}

export interface MissionCheck {
  readonly text: string;
  readonly done: boolean;
}

export interface Mission {
  readonly id: string;
  readonly title: string;
  readonly text: string | null;
  readonly state: MissionState;
  /** What the book says it waits from the Oracle. */
  readonly waits: string | null;
  readonly area: string | null;
  /** Agents at work right now, when the book has checked it. */
  readonly agents: number | null;
  /** ISO moments. */
  readonly start: string | null;
  readonly end: string | null;
  readonly steps: readonly MissionStep[];
  /** The book's own line for when it closes. */
  readonly closes: string | null;
  readonly checks: readonly MissionCheck[];
  readonly findings: readonly string[];
  readonly depends: readonly string[];
  readonly people: readonly string[];
}

export const BOOK_PATH = '/qa/libro-misiones-v8.html';
/** The book is assembled when asked: it takes seconds, not milliseconds. */
export const BOOK_TIMEOUT_MS = 15_000;
const BOOK_KEEP_MS = 60_000;
const MARK = 'window.MISIONES=';

const STATES: Readonly<Record<string, MissionState>> = {
  curso: 'running',
  revision: 'review',
  pendiente: 'todo',
  hacer: 'todo',
  parada: 'paused',
  hecha: 'done',
};
/** What waits for the Oracle first, then what moves, what comes, what stopped and what ended. */
const ORDER: readonly MissionState[] = [
  'waiting',
  'running',
  'review',
  'todo',
  'paused',
  'done',
  'closed',
];

type Row = Record<string, unknown>;
const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
const rowsOf = (value: unknown): Row[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is Row => item !== null && typeof item === 'object' && !Array.isArray(item),
      )
    : [];
const textsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(text).filter((item): item is string => item !== null) : [];
const moment = (value: unknown): string | null => {
  const at = text(value);
  return at !== null && !Number.isNaN(Date.parse(at)) ? at : null;
};

/** The JSON array that follows the mark, closed by its own bracket: strings may hold any other. */
export function bookArray(page: string): unknown {
  const mark = page.indexOf(MARK);
  if (mark < 0) return null;
  const start = mark + MARK.length;
  let depth = 0;
  let quoted = false;
  for (let at = start; at < page.length; at += 1) {
    const char = page[at];
    if (quoted) {
      if (char === '\\') at += 1;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '[') depth += 1;
    else if (char === ']') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(page.slice(start, at + 1)) as unknown;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function shapeMission(row: Row): Mission | null {
  const id = text(row['id']);
  const title = text(row['titulo']);
  if (id === null || title === null) return null;
  const waits = text(row['te_espera']);
  const activity = rowsOf([row['actividad']])[0];
  const agents = activity?.['agentes'];
  const steps = rowsOf(row['pasos']).flatMap((step): MissionStep[] => {
    const name = text(step['titulo']);
    return name === null
      ? []
      : [
          {
            title: name,
            state: text(step['estado']),
            agent: text(step['agente']),
            when: moment(step['hora']),
          },
        ];
  });
  const people = [text(row['dirige']), text(row['ejecuta']), ...steps.map((step) => step.agent)];
  return {
    id,
    title,
    text: text(row['resumen']) ?? text(row['descripcion']),
    state: waits !== null ? 'waiting' : (STATES[String(row['estado'])] ?? 'closed'),
    waits,
    area: text(row['area']),
    agents: typeof agents === 'number' && agents > 0 ? agents : null,
    start: moment(row['inicio']),
    end: moment(row['fin']),
    steps,
    closes: text(row['hecha_cuando']),
    checks: rowsOf(row['criterios_estructurados']).flatMap((check): MissionCheck[] => {
      const words = text(check['texto']);
      return words === null ? [] : [{ text: words, done: check['hecho'] === true }];
    }),
    findings: textsOf(row['hallazgos']),
    depends: textsOf(row['dependencias']),
    people: [...new Set(people.filter((name): name is string => name !== null))],
  };
}

/** The book's missions in reading order; the done ones, newest first. Null when the page is not the book. */
export function shapeBook(page: string): Mission[] | null {
  const raw = bookArray(page);
  if (!Array.isArray(raw)) return null;
  const missions = rowsOf(raw)
    .map(shapeMission)
    .filter((mission): mission is Mission => mission !== null);
  const newest = (a: Mission, b: Mission): number =>
    Date.parse(b.end ?? '1970-01-01') - Date.parse(a.end ?? '1970-01-01');
  return ORDER.flatMap((state) => {
    const group = missions.filter((mission) => mission.state === state);
    return state === 'done' ? group.sort(newest) : group;
  });
}

let kept: { origin: string; at: number; missions: Mission[] } | null = null;

/** The book, kept a minute: it weighs megabytes. Null when the workshop does not give it. */
export async function readBook(
  origin: string,
  fetcher: typeof fetch,
  now: number = Date.now(),
): Promise<readonly Mission[] | null> {
  if (kept !== null && kept.origin === origin && now - kept.at < BOOK_KEEP_MS) return kept.missions;
  try {
    const response = await fetcher(`${origin}${BOOK_PATH}`, {
      redirect: 'error',
      signal: AbortSignal.timeout(BOOK_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const missions = shapeBook(await response.text());
    if (missions !== null) kept = { origin, at: now, missions };
    return missions;
  } catch {
    return null;
  }
}
