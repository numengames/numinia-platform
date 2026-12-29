/**
 * The laboratory's test sessions, read from the workshop by the platform's server for an Oracle.
 *
 * What was said and recorded is people's data: it only crosses through here. The workshop's address is
 * server configuration (`LAB_ORIGIN`); a browser names a session by its key («platform/<id>») and the
 * key has to be in the workshop's own listing before anything is read. No address and no file path is
 * ever taken from the browser: the photo is a number, and its file is the one the session itself names.
 * Reading only: starting, marking and stopping a session belong to the workshop.
 */
import { LAB_TIMEOUT_MS } from './lab';

export type SessionKind = 'platform' | 'engine';
export type SessionDevice = 'computer' | 'phone' | 'headset';

export interface SessionFinding {
  /** Seconds into the session. */
  readonly at: number | null;
  readonly text: string;
  readonly where: string | null;
  /** How a test of the engine's list went, when the finding is one. */
  readonly verdict: 'partly' | 'fails' | null;
  /** null: the mission board could not be read. */
  readonly mission: 'none' | 'doing' | 'done' | null;
  readonly state: 'open' | 'check' | 'solved' | null;
}

export interface SessionLine {
  readonly at: number | null;
  readonly who: string | null;
  readonly text: string;
}

export interface SessionScreen {
  readonly at: number | null;
  readonly name: string | null;
  /** Its place in `photos`. */
  readonly photo: number;
}

export interface LabSession {
  readonly key: string;
  readonly kind: SessionKind;
  /** Milliseconds since the epoch. */
  readonly start: number | null;
  readonly seconds: number | null;
  readonly who: { readonly name: string; readonly agent: boolean } | null;
  readonly device: SessionDevice | null;
  readonly findings: readonly SessionFinding[];
  readonly said: readonly SessionLine[];
  readonly screens: readonly SessionScreen[];
  /** Files inside the workshop: never sent to the browser. */
  readonly photos: readonly string[];
  readonly voice: string | null;
}

/** A session being recorded or saved right now, as the workshop tells it. */
export interface LiveSession {
  readonly kind: SessionKind;
  readonly phase: 'recording' | 'saving' | 'failed';
  readonly since: string | null;
  readonly tests: readonly { readonly name: string; readonly verdict: string | null }[];
  readonly said: readonly SessionLine[];
}

/** Two saved answers to the same request; which model gave each is told apart. */
export interface AnswerPair {
  readonly asked: string | null;
  readonly answers: readonly { readonly model: string; readonly lines: readonly string[] }[];
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
type Doc = Record<string, unknown>;

const FOLDER: Readonly<Record<SessionKind, string>> = {
  platform: 'qa-plataforma',
  engine: 'qa-motor',
};
const KINDS: readonly SessionKind[] = ['platform', 'engine'];
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
/** A finding and a mission this close (seconds) are the same moment. */
const SAME_MOMENT = 1.5;
/** Sessions asked for at once. */
const AT_ONCE = 12;
const PAIRS = ['actual-0', 'actual-1', 'recibo-0', 'recibo-1'] as const;
const MODELS = ['gpt-6.2-sol', 'gpt-6.3-astra'] as const;
export const PAIR_COUNT = PAIRS.length;

const doc = (value: unknown): Doc =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Doc) : {};
const docs = (value: unknown): Doc[] => (Array.isArray(value) ? value.map(doc) : []);
const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
const seconds = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const moment = (value: unknown): number | null => {
  const at = Date.parse(text(value) ?? '');
  return Number.isNaN(at) ? null : at;
};

async function ask(origin: string, path: string, fetchImpl: Fetch): Promise<Response | null> {
  try {
    const response = await fetchImpl(`${origin}/${path}`, {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(LAB_TIMEOUT_MS * 2),
    });
    return response.ok ? response : null;
  } catch {
    return null;
  }
}

async function askJson(origin: string, path: string, fetchImpl: Fetch): Promise<unknown> {
  try {
    return await (await ask(origin, path, fetchImpl))?.json();
  } catch {
    return undefined;
  }
}

/** The ids of one kind's sessions, from the workshop's own listing; null when it cannot be read. */
async function listed(
  origin: string,
  kind: SessionKind,
  fetchImpl: Fetch,
): Promise<string[] | null> {
  const page = await ask(origin, `tabs/${FOLDER[kind]}/sesiones/`, fetchImpl);
  if (!page) return null;
  const names = [...(await page.text()).matchAll(/href="([^"/]+)\.json"/g)];
  return names.map((found) => String(found[1])).filter((id) => ID.test(id));
}

function deviceOf(kind: SessionKind, raw: Doc): SessionDevice | null {
  if (kind === 'platform') {
    const agent = text(doc(raw['navegador'])['ua']);
    if (agent === null) return null;
    return /Mobile|Android/.test(agent) ? 'phone' : 'computer';
  }
  const type = text(doc(raw['aparato'])['tipo'])?.toLowerCase();
  if (type === undefined) return null;
  if (type === 'pc') return 'computer';
  return type.startsWith('gafas') ? 'headset' : 'phone';
}

/** What went wrong in a session, before looking at the missions. */
function rawFindings(
  kind: SessionKind,
  raw: Doc,
): Pick<SessionFinding, 'at' | 'text' | 'where' | 'verdict'>[] {
  if (kind === 'platform') {
    return docs(raw['hallazgos']).map((one) => ({
      at: seconds(one['s']),
      text: text(one['texto']) ?? text(one['tipo']) ?? '—',
      where: text(one['ruta']),
      verdict: null,
    }));
  }
  return docs(raw['pruebas'])
    .filter((one) => one['veredicto'] === 'en_parte' || one['veredicto'] === 'no_pasa')
    .map((one) => ({
      at: seconds(one['desde']),
      text: [text(one['nombre']) ?? text(one['clave']), text(one['nota'])]
        .filter((part) => part !== null)
        .join(' · '),
      where: null,
      verdict: one['veredicto'] === 'en_parte' ? 'partly' : 'fails',
    }));
}

function missionState(
  board: boolean,
  links: readonly Doc[],
): Pick<SessionFinding, 'mission' | 'state'> {
  if (!board) return { mission: null, state: null };
  if (links.length === 0) return { mission: 'none', state: 'open' };
  if (links.some((link) => link['estado'] !== 'resuelta'))
    return { mission: 'doing', state: 'open' };
  const checked = links.every((link) => link['validacion'] === 'validada');
  return { mission: 'done', state: checked ? 'solved' : 'check' };
}

/** The findings with their missions; a mission of a moment nobody marked is a finding too. */
function findingsOf(
  kind: SessionKind,
  id: string,
  raw: Doc,
  links: readonly Doc[] | null,
): SessionFinding[] {
  const board = links !== null;
  const qa = kind === 'platform' ? 'plataforma' : 'motor';
  const mine = (links ?? []).filter((link) => link['qa'] === qa && link['sesion'] === id);
  const used = new Set<Doc>();
  const found: SessionFinding[] = rawFindings(kind, raw).map((one) => {
    const near = mine.filter((link) => {
      const at = seconds(link['seg']);
      return at !== null && one.at !== null && Math.abs(at - one.at) <= SAME_MOMENT;
    });
    for (const link of near) used.add(link);
    return { ...one, ...missionState(board, near) };
  });
  for (const link of mine.filter((one) => !used.has(one))) {
    found.push({
      at: seconds(link['seg']),
      text: text(link['titulo']) ?? '—',
      where: null,
      verdict: null,
      ...missionState(board, [link]),
    });
  }
  const late = Number.MAX_SAFE_INTEGER;
  return found.sort((a, b) => (a.at ?? late) - (b.at ?? late));
}

/** What was said, each line with its second. */
function linesOf(lines: unknown, start: number | null): SessionLine[] {
  return docs(lines).flatMap((line) => {
    const said = text(line['dice']) ?? text(line['texto']);
    if (said === null) return [];
    const at = moment(line['t']);
    const since = at !== null && start !== null ? seconds((at - start) / 1000) : null;
    return [{ at: seconds(line['s']) ?? since, who: text(line['quien']), text: said }];
  });
}

/** One session document, shaped. A missing part is null or empty, never invented. */
export function shapeSession(
  kind: SessionKind,
  id: string,
  value: unknown,
  links: readonly Doc[] | null,
): LabSession {
  const raw = doc(value);
  const start = moment(raw['inicio']);
  const end = moment(raw['fin']);
  const lasted = start !== null && end !== null ? seconds((end - start) / 1000) : null;
  const person = doc(raw['quien']);
  const name = text(person['nombre']);
  // A file is only read from the session's own folder.
  const inside = (path: unknown): string | null => {
    const file = text(path) ?? '';
    const own = file.startsWith(`${FOLDER[kind]}/${id}/`) && /^[A-Za-z0-9_./-]+$/.test(file);
    return own && !file.includes('..') ? file : null;
  };
  const shots =
    kind === 'platform'
      ? docs(raw['pantallas']).map((one) => ({
          at: seconds(one['desde_s']),
          name: text(one['titulo']) ?? text(one['ruta']),
          file: inside(one['foto']),
        }))
      : docs(raw['pantallazos']).map((one) => ({
          at: seconds(one['s']),
          name: null,
          file: inside(one['src']),
        }));
  const photos: string[] = [];
  const screens: SessionScreen[] = [];
  for (const shot of shots) {
    if (shot.file !== null)
      screens.push({ at: shot.at, name: shot.name, photo: photos.push(shot.file) - 1 });
  }
  return {
    key: `${kind}/${id}`,
    kind,
    start,
    seconds: seconds(raw['duracion_s']) ?? lasted,
    who: name === null ? null : { name, agent: person['tipo'] === 'ia' },
    device: deviceOf(kind, raw),
    findings: findingsOf(kind, id, raw, links),
    said: linesOf(raw['probador'], start),
    screens,
    photos,
    voice: inside(doc(raw['voz'])['src']),
  };
}

async function missionLinks(origin: string, fetchImpl: Fetch): Promise<Doc[] | null> {
  const links = doc(await askJson(origin, 'qa/api/misiones', fetchImpl))['enlaces'];
  return Array.isArray(links) ? docs(links) : null;
}

export interface SessionDiary {
  readonly sessions: readonly LabSession[];
  /** false: some session could not be read. */
  readonly complete: boolean;
}

/** Every session of the diary, newest first; null when the workshop does not answer. */
export async function readSessions(origin: string, fetchImpl: Fetch): Promise<SessionDiary | null> {
  const [links, platform, engine] = await Promise.all([
    missionLinks(origin, fetchImpl),
    listed(origin, 'platform', fetchImpl),
    listed(origin, 'engine', fetchImpl),
  ]);
  if (platform === null && engine === null) return null;
  const wanted = [
    ...(platform ?? []).map((id) => ({ kind: 'platform' as const, id })),
    ...(engine ?? []).map((id) => ({ kind: 'engine' as const, id })),
  ];
  const sessions: LabSession[] = [];
  for (let from = 0; from < wanted.length; from += AT_ONCE) {
    const read = await Promise.all(
      wanted.slice(from, from + AT_ONCE).map(async ({ kind, id }) => {
        const raw = await askJson(origin, `tabs/${FOLDER[kind]}/sesiones/${id}.json`, fetchImpl);
        return raw === undefined ? null : shapeSession(kind, id, raw, links);
      }),
    );
    sessions.push(...read.filter((one) => one !== null));
  }
  return {
    sessions: sessions.sort((a, b) => Number(b.start) - Number(a.start)),
    complete: platform !== null && engine !== null && sessions.length === wanted.length,
  };
}

/** One session by its key; null when the key is not one of the workshop's own sessions. */
export async function readSession(
  origin: string,
  key: string,
  fetchImpl: Fetch,
): Promise<LabSession | null> {
  const kind = KINDS.find((one) => key.startsWith(`${one}/`));
  if (!kind) return null;
  const id = key.slice(kind.length + 1);
  if (!(await listed(origin, kind, fetchImpl))?.includes(id)) return null;
  const [raw, links] = await Promise.all([
    askJson(origin, `tabs/${FOLDER[kind]}/sesiones/${id}.json`, fetchImpl),
    missionLinks(origin, fetchImpl),
  ]);
  return raw === undefined ? null : shapeSession(kind, id, raw, links);
}

/** The voice of a session, or one of its photos by number. */
export async function sessionMedia(
  origin: string,
  key: string,
  what: 'voice' | number,
  fetchImpl: Fetch,
): Promise<{ readonly body: ArrayBuffer; readonly type: string } | null> {
  const session = await readSession(origin, key, fetchImpl);
  const file = what === 'voice' ? session?.voice : session?.photos[what];
  const answer = file ? await ask(origin, file, fetchImpl) : null;
  if (!file || !answer) return null;
  const photo = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return { body: await answer.arrayBuffer(), type: what === 'voice' ? 'audio/ogg' : photo };
}

/** What one kind of session is doing in the workshop now; null when it is idle or cannot be read. */
export function shapeLive(kind: SessionKind, value: unknown): LiveSession | null {
  const raw = doc(value);
  const closing = doc(raw['cierre'])['estado'];
  const running = text(raw['sesion']) !== null ? 'recording' : null;
  const phase = closing === 'cerrando' ? 'saving' : closing === 'error' ? 'failed' : running;
  if (phase === null) return null;
  const since = text(raw['inicio']);
  const device = String(docs(raw['aparatos'])[0]?.['clave']);
  return {
    kind,
    phase,
    since,
    tests: docs(raw['pruebas']).flatMap((test) => {
      const name = text(test['nombre']);
      return name === null ? [] : [{ name, verdict: text(doc(test['hoy'])[device]) }];
    }),
    said: linesOf(raw['notas'], moment(since)),
  };
}

export async function readLive(origin: string, fetchImpl: Fetch): Promise<LiveSession | null> {
  const [platform, engine] = await Promise.all([
    askJson(origin, 'qa/api/plataforma/estado', fetchImpl),
    askJson(origin, 'qa/api/estado', fetchImpl),
  ]);
  return shapeLive('platform', platform) ?? shapeLive('engine', engine);
}

/** The lines of one saved answer: its words and what it chose to do. */
function answerLines(answer: Doc): string[] {
  const words = text(answer['texto']);
  const actions = docs(answer['acciones']).map((action) =>
    [
      String(action['nombre']),
      ...Object.entries(doc(action['entrada'])).map(([key, value]) => `${key} ${String(value)}`),
    ].join(' · '),
  );
  return words === null ? actions : [words, ...actions];
}

/** A saved pair of answers by its number: reading it runs no model. */
export async function readPair(
  origin: string,
  at: number,
  fetchImpl: Fetch,
): Promise<AnswerPair | null> {
  const pair = PAIRS[at];
  if (!pair) return null;
  const folder = 'comparativas/banco/inferencia-v1/pares';
  const saved = await Promise.all(
    MODELS.map(async (model) => {
      const raw = await askJson(origin, `${folder}/${pair}-rectificar-${model}.json`, fetchImpl);
      return raw === undefined ? null : { model, raw: doc(raw) };
    }),
  );
  const both = saved.filter((one) => one !== null);
  if (both.length < MODELS.length) return null;
  const answers = both.map(({ model, raw }) => ({
    model,
    lines: answerLines(doc(raw['respuesta'])),
  }));
  const messages = both.flatMap(({ raw }) => docs(doc(raw['peticion'])['mensajes']));
  const asked = /te dice: «([^»]+)»/.exec(String(messages.at(-1)?.['content']));
  return {
    asked: asked?.[1] ?? null,
    // The order changes from pair to pair, so the letter does not give the model away.
    answers: at % 2 === 0 ? answers : answers.reverse(),
  };
}
