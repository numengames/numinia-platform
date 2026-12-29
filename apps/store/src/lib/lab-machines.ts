/**
 * What answers around the laboratory, how its computer is doing and what is left of each AI, read by the
 * platform's server for an Oracle. Reading only: nothing here starts, stops or restarts anything.
 *
 * The workshop's address is server configuration (`LAB_ORIGIN`); the services are a closed list of ports
 * on that same machine, so no address ever comes from the browser. What leaves is shaped field by field:
 * names of kinds, percentages and moments. Never a process, a command, a path, a key or an amount of money.
 */
import { LAB_TIMEOUT_MS } from './lab';

export type ServiceId = 'platform' | 'workshop' | 'range' | 'tessera' | 'forge';

export interface LabService {
  readonly id: ServiceId;
  readonly port: string;
  readonly up: boolean;
  /** Where it opens; null when the machine is only known by a network address. */
  readonly href: string | null;
}

export type SpenderKind = 'chat' | 'hermes' | 'apps' | 'deck' | 'servers' | 'short' | 'others';

export interface LabLoad {
  /** Milliseconds since the epoch. */
  readonly at: number;
  /** Too old to be today's figure. */
  readonly stale: boolean;
  /** Whole percentages; null when it cannot be read, never 0. */
  readonly cpu: number | null;
  readonly memory: number | null;
  readonly graphics: number | null;
  /** The house's own ceilings. */
  readonly cpuCap: number | null;
  readonly graphicsCap: number | null;
  /** Who spends it, added up by kind. */
  readonly spenders: readonly {
    readonly kind: SpenderKind;
    readonly threads: number;
    readonly memoryGb: number;
  }[];
}

export interface MindWindow {
  readonly span: 'session' | 'week' | 'other';
  readonly left: number | null;
  readonly renews: number | null;
  /** How much of its time has gone by, to tell whether the spending runs ahead of it. */
  readonly expected?: number | null;
  /** Points a day that still fit until it renews. */
  readonly perDay?: number | null;
}

/** What an AI has worked today, counted by the workshop. Calls and tokens, never money. */
export interface MindToday {
  readonly calls: number;
  readonly written: number;
  readonly models: readonly {
    readonly name: string;
    readonly calls: number;
    readonly written: number;
  }[];
}

export interface LabMind {
  readonly id: string;
  readonly name: string;
  readonly readAt: number | null;
  /** `old`: the last reading is no longer worth showing. */
  readonly state: 'read' | 'old' | 'reading' | 'unread';
  readonly windows: readonly MindWindow[];
  /** null: the workshop has no count for it. */
  readonly today?: MindToday | null;
}

/** What is on the cable: nobody has looked, or how many there are. */
export type LabCable = 'not-looked' | number;

export interface LabMachines {
  readonly services: readonly LabService[];
  readonly load: LabLoad | null;
  readonly minds: readonly LabMind[] | null;
  readonly cable: LabCable | null;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
type Doc = Record<string, unknown>;

/** The workshop itself has no port here: it is the configured address. */
const PORTS: readonly (readonly [ServiceId, string | null])[] = [
  ['platform', '4320'],
  ['workshop', null],
  ['range', '8880'],
  ['tessera', '4332'],
  ['forge', '3300'],
];
const FRESH_LOAD_MS = 90_000;
const FRESH_MIND_MS = 600_000;
/** The meter travels inside a long page: it is read until the meter ends, and no further than this. */
const METER_PAGE = 'qa/libro-misiones-v8.html';
const METER_MAX = 12_000_000;
const METER_TIMEOUT_MS = 6000;
const METER_OPEN = '<script type="application/json" id="libro-meta">';
const METER_CLOSE = '</script>';
const MEASURES = 'tabs/maquinas/propiocepcion';
const SPENDERS: Readonly<Record<string, SpenderKind>> = {
  chat: 'chat',
  hermes: 'hermes',
  pablo: 'apps',
  botonera: 'deck',
  suelto: 'servers',
  corto: 'short',
};
const SPANS: Readonly<Record<string, MindWindow['span']>> = {
  'Current session': 'session',
  'Current week': 'week',
  Weekly: 'week',
};

const doc = (value: unknown): Doc =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Doc) : {};
const docs = (value: unknown): Doc[] => (Array.isArray(value) ? value.map(doc) : []);
const figure = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const share = (value: number | null): number | null =>
  value === null ? null : Math.max(0, Math.min(100, Math.round(value)));
const moment = (value: unknown): number | null => {
  const at = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isNaN(at) ? null : at;
};

const request = (ms: number): RequestInit => ({
  redirect: 'manual',
  cache: 'no-store',
  signal: AbortSignal.timeout(ms),
});

/** A name or this same computer opens in the browser; a bare network address is never sent to it. */
function mayTravel(host: string): boolean {
  return host === '127.0.0.1' || host === '[::1]' || !/^(\d+(\.\d+){3}|\[.*\])$/.test(host);
}

/** Whether each service answers; anything that answers is up, whatever it says. */
export async function readServices(origin: string, fetchImpl: Fetch): Promise<LabService[]> {
  return Promise.all(
    PORTS.map(async ([id, port]) => {
      const url = new URL(origin);
      if (port !== null) url.port = port;
      const up = await fetchImpl(url.href, request(LAB_TIMEOUT_MS)).then(
        (response) => {
          void response.body?.cancel().catch(() => undefined);
          return true;
        },
        () => false,
      );
      return { id, port: url.port, up, href: mayTravel(url.hostname) ? url.href : null };
    }),
  );
}

export function shapeLoad(raw: unknown, norm: unknown, now: number): LabLoad | null {
  const at = moment(doc(raw)['cuando']);
  if (at === null) return null;
  const ram = doc(doc(raw)['ram']);
  const total = figure(ram['total_gb']);
  const free = figure(ram['disponible_gb']);
  const sums = new Map<SpenderKind, { threads: number; memoryGb: number }>();
  for (const owner of docs(doc(raw)['duenos'])) {
    const kind = SPENDERS[String(owner['tipo'])] ?? 'others';
    const sum = sums.get(kind) ?? { threads: 0, memoryGb: 0 };
    sum.threads += figure(owner['hilos']) ?? 0;
    sum.memoryGb += figure(owner['ram_gb']) ?? 0;
    sums.set(kind, sum);
  }
  return {
    at,
    stale: now - at > FRESH_LOAD_MS,
    cpu: share(figure(doc(doc(raw)['cpu'])['pct'])),
    memory: total && free !== null ? share(100 * (1 - free / total)) : null,
    graphics: share(figure(docs(doc(raw)['gpu'])[0]?.['uso_pct'])),
    cpuCap: share(figure(doc(norm)['cpu_max_pct'])),
    graphicsCap: share(figure(doc(norm)['gpu_max_pct'])),
    spenders: [...sums]
      .map(([kind, sum]) => ({ kind, ...sum }))
      .filter((sum) => sum.threads >= 0.05 || sum.memoryGb >= 0.3)
      .sort((a, b) => b.threads - a.threads),
  };
}

function shapeSpend(raw: unknown): MindToday | null {
  const calls = figure(doc(raw)['llamadas']);
  if (calls === null) return null;
  return {
    calls,
    written: figure(doc(raw)['salida']) ?? 0,
    models: docs(doc(raw)['modelos'])
      .map((model) => ({
        name: String(model['nombre'] ?? '').slice(0, 60),
        calls: figure(model['llamadas']) ?? 0,
        written: figure(model['salida']) ?? 0,
      }))
      .filter((model) => model.name !== '')
      .sort((a, b) => b.written - a.written),
  };
}

export function shapeMinds(raw: unknown, now: number): LabMind[] | null {
  const providers = doc(doc(raw)['medidor'])['providers'];
  if (!Array.isArray(providers)) return null;
  const spent = docs(doc(doc(doc(raw)['medidor'])['economia'])['canales']);
  return docs(providers).flatMap((provider): LabMind[] => {
    const id = provider['id'];
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) return [];
    const seconds = figure(provider['utc']);
    const readAt = seconds === null ? null : seconds * 1000;
    const status = provider['status'];
    const old =
      status === 'stale' || (status === 'ok' && (readAt === null || now - readAt > FRESH_MIND_MS));
    const state = old
      ? 'old'
      : status === 'ok'
        ? 'read'
        : status === 'loading'
          ? 'reading'
          : 'unread';
    const windows = docs(state === 'read' ? provider['windows'] : []).map((entry): MindWindow => {
      const used = figure(entry['used_percent']);
      return {
        span: SPANS[String(entry['label'])] ?? 'other',
        left: share(figure(entry['remaining_percent']) ?? (used === null ? null : 100 - used)),
        renews: moment(entry['resets_at']),
        expected: share(figure(entry['reference_percent'])),
        perDay: figure(entry['points_next_24h']),
      };
    });
    const name = typeof provider['name'] === 'string' ? provider['name'].slice(0, 60) : id;
    const today = shapeSpend(spent.find((channel) => channel['id'] === id));
    return [{ id, name, readAt, state, windows, today }];
  });
}

/** What is left of the subscription: the week's figure, or the only one there is. */
export function leftOf(mind: LabMind): number | null {
  const known = mind.windows.filter((window) => window.left !== null);
  return (known.find((window) => window.span === 'week') ?? known[0])?.left ?? null;
}

/** The workshop only looks at the cable while a test is open. */
export function shapeCable(raw: unknown): LabCable | null {
  const list = doc(raw)['cable'];
  if (!Array.isArray(list)) return null;
  return list.length === 0 && !doc(raw)['sesion'] ? 'not-looked' : list.length;
}

async function askJson(url: string, fetchImpl: Fetch): Promise<unknown> {
  try {
    const response = await fetchImpl(url, request(LAB_TIMEOUT_MS * 2));
    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}

async function readMeter(origin: string, fetchImpl: Fetch): Promise<unknown> {
  try {
    const response = await fetchImpl(`${origin}/${METER_PAGE}`, request(METER_TIMEOUT_MS));
    const reader = response.ok ? response.body?.getReader() : undefined;
    if (!reader) return undefined;
    const decoder = new TextDecoder();
    let page = '';
    let from = -1;
    let to = -1;
    while (to < 0 && page.length < METER_MAX) {
      const { done, value } = await reader.read();
      if (done) break;
      // Only the new part is searched, plus what a tag cut in two needs.
      const seen = Math.max(0, page.length - METER_OPEN.length);
      page += decoder.decode(value, { stream: true });
      if (from < 0) from = page.indexOf(METER_OPEN, seen);
      if (from >= 0) to = page.indexOf(METER_CLOSE, Math.max(from, seen));
    }
    void reader.cancel().catch(() => undefined);
    return to < 0 ? undefined : JSON.parse(page.slice(from + METER_OPEN.length, to));
  } catch {
    return undefined;
  }
}

/** Only the AIs: for a screen that shows their spending and nothing else of the machine. */
export async function readMinds(
  origin: string,
  fetchImpl: Fetch,
  now: number,
): Promise<LabMind[] | null> {
  return shapeMinds(await readMeter(origin, fetchImpl), now);
}

/** Everything the room shows, asked for at once. What cannot be read is null. */
export async function readMachines(
  origin: string,
  fetchImpl: Fetch,
  now: number,
): Promise<LabMachines> {
  const [services, load, norm, meter, state] = await Promise.all([
    readServices(origin, fetchImpl),
    askJson(`${origin}/${MEASURES}/ahora.json`, fetchImpl),
    askJson(`${origin}/${MEASURES}/norma.json`, fetchImpl),
    readMeter(origin, fetchImpl),
    askJson(`${origin}/qa/api/estado`, fetchImpl),
  ]);
  return {
    services,
    load: shapeLoad(load, norm, now),
    minds: shapeMinds(meter, now),
    cable: shapeCable(state),
  };
}
