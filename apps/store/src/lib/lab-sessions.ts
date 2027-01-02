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
export type SessionDevice = 'computer' | 'phone' | 'headset' | 'ar';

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
  /** Milliseconds the screen took to be usable; null when nobody measured it. */
  readonly load: number | null;
  /** A picture taken on the clock: it follows the playing and is not a step of the route. */
  readonly periodic?: true;
}

/** A click: when, on which control and where on the window. Never what was typed or written on it. */
export interface SessionClick {
  readonly at: number;
  readonly control: string | null;
  readonly where: string | null;
  /** Fractions of the window, 0 to 1; null when it was not measured. */
  readonly point: { readonly x: number; readonly y: number } | null;
}

/** Steps of closing a test: sound and route saved, pictures ordered, voice written down, learnings. */
export const CLOSING_STEPS = 4;

export interface SessionProcessing {
  readonly phase: 'processing' | 'ready' | 'failed';
  /** Steps finished, 0 to CLOSING_STEPS. */
  readonly done: number;
}

export interface SessionLearning {
  readonly at: number | null;
  readonly text: string;
  readonly where: string | null;
  /** What to check next. */
  readonly check: string | null;
}

/** The device and how it ran, as the session says. */
export interface SessionRig {
  /** Make and model. */
  readonly name: string | null;
  readonly browser: string | null;
  /** The median of the session. */
  readonly fps: number | null;
  /** Milliseconds. */
  readonly worstFrame: number | null;
}

export interface LabSession {
  readonly rig: SessionRig;
  /** The second of the session the voice starts at. */
  readonly voiceFrom: number;
  readonly key: string;
  readonly kind: SessionKind;
  /** Milliseconds since the epoch. */
  readonly start: number | null;
  readonly seconds: number | null;
  readonly who: { readonly name: string; readonly agent: boolean } | null;
  readonly device: SessionDevice | null;
  /** null when the document does not say. */
  readonly gpu: string | null;
  readonly api: 'WebGL2' | 'WebGPU' | null;
  readonly world: string | null;
  readonly findings: readonly SessionFinding[];
  readonly said: readonly SessionLine[];
  readonly screens: readonly SessionScreen[];
  readonly clicks: readonly SessionClick[];
  /** Files inside the workshop: never sent to the browser. */
  readonly photos: readonly string[];
  readonly voice: string | null;
  /** A continuous recording of the screen, and the second of the session it starts at. */
  readonly video: { readonly file: string; readonly from: number } | null;
  readonly processing: SessionProcessing;
  /** null: the document brings none; the findings stand for them. */
  readonly learnings: readonly SessionLearning[] | null;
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
  // AR only when the type says it as a word of its own.
  if (type.split(/[^\p{L}\p{N}]+/u).includes('ar')) return 'ar';
  return type.startsWith('gafas') ? 'headset' : 'phone';
}

const apiOf = (value: unknown): LabSession['api'] =>
  value === 'WebGL2' || value === 'WebGPU' ? value : null;

/** The zone of the world the walk was in at that second. */
function zoneAt(raw: Doc, at: number | null): string | null {
  if (at === null) return null;
  let zone: string | null = null;
  for (const one of docs(doc(raw['recorrido'])['eventos'])) {
    const when = seconds(one['s']);
    if (when !== null && when <= at) zone = text(one['zona']) ?? zone;
  }
  return zone;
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
      where: zoneAt(raw, seconds(one['desde'])),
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

/** A document without `proceso` was written once everything was done. */
function processingOf(value: unknown): SessionProcessing {
  const raw = doc(value);
  const state = raw['estado'];
  const phase = state === 'en_curso' ? 'processing' : state === 'error' ? 'failed' : 'ready';
  const done = Math.min(CLOSING_STEPS, Math.floor(seconds(raw['hechos']) ?? 0));
  return { phase, done: phase === 'ready' ? CLOSING_STEPS : done };
}

function learningsOf(value: unknown): SessionLearning[] | null {
  if (!Array.isArray(value)) return null;
  return docs(value).flatMap((one) => {
    const words = text(one['titulo']);
    if (words === null) return [];
    return [
      {
        at: seconds(one['s']),
        text: words,
        where: text(one['pantalla']),
        check: text(one['comprobar']),
      },
    ];
  });
}

const share = (value: unknown): number | null => {
  const part = seconds(value);
  return part !== null && part <= 1 ? part : null;
};
const CONTROL = /^[a-z0-9][a-z0-9_.:-]{0,59}$/;

function clicksOf(value: unknown): SessionClick[] {
  return docs(value).flatMap((one) => {
    const at = seconds(one['s']);
    if (at === null) return [];
    const control = text(doc(one['el'])['metric']);
    const path = text(one['ruta'])?.split(/[?#]/)[0] ?? null;
    const x = share(one['px']);
    const y = share(one['py']);
    return [
      {
        at,
        control: control !== null && CONTROL.test(control) ? control : null,
        where: path !== null && /^[A-Za-z0-9/_.:-]{1,200}$/.test(path) ? path : null,
        point: x === null || y === null ? null : { x, y },
      },
    ];
  });
}

function rigOf(raw: Doc): SessionRig {
  const device = doc(raw['aparato']);
  const run = doc(doc(raw['rendimiento'])['en_marcha']);
  const name = [text(device['marca']), text(device['modelo'])].filter((part) => part !== null);
  return {
    name: name.length ? name.join(' ') : null,
    browser: text(device['navegador']),
    fps: seconds(doc(run['fps'])['p50']),
    worstFrame: seconds(run['peor_cuadro_ms']),
  };
}

/** A line this close (seconds) to a moment was said about it. */
const SAID_NEAR = 5;

/** Something that happened at a moment: a finding with where it stands, or a learning. */
export interface SessionEvent {
  readonly kind: 'finding' | 'learning';
  readonly at: number | null;
  readonly text: string;
  readonly where: string | null;
  /** The closest words to the moment; null when nobody spoke then. */
  readonly quote: string | null;
  readonly check: string | null;
  readonly verdict: SessionFinding['verdict'];
  readonly mission: SessionFinding['mission'];
}

/** The findings and the learnings of a session in one list, in time order. */
export function sessionEvents(session: LabSession): SessionEvent[] {
  const quoteAt = (at: number | null): string | null => {
    if (at === null) return null;
    let best: string | null = null;
    let gap = SAID_NEAR;
    for (const line of session.said) {
      if (line.at === null || Math.abs(line.at - at) > gap) continue;
      gap = Math.abs(line.at - at);
      best = line.text;
    }
    return best;
  };
  const events: SessionEvent[] = [
    ...session.findings.map((one) => ({
      kind: 'finding' as const,
      at: one.at,
      text: one.text,
      where: one.where,
      quote: quoteAt(one.at),
      check: null,
      verdict: one.verdict,
      mission: one.mission,
    })),
    ...(session.learnings ?? []).map((one) => ({
      kind: 'learning' as const,
      at: one.at,
      text: one.text,
      where: one.where,
      quote: quoteAt(one.at),
      check: one.check,
      verdict: null,
      mission: null,
    })),
  ];
  const late = Number.MAX_SAFE_INTEGER;
  return events.sort((a, b) => (a.at ?? late) - (b.at ?? late));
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
          load: seconds(one['carga_ms']),
          periodic: false,
        }))
      : docs(raw['pantallazos']).map((one) => ({
          at: seconds(one['s']),
          name: null,
          file: inside(one['src']),
          load: null,
          periodic: false,
        }));
  for (const one of docs(raw['capturas']))
    shots.push({
      at: seconds(one['desde_s']),
      name: text(one['titulo']),
      file: inside(one['foto']),
      load: null,
      periodic: true,
    });
  const photos: string[] = [];
  const screens: SessionScreen[] = [];
  // The playing walks the list in time order; the pictures on the clock come mixed with the route's.
  shots.sort((a, b) => (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER));
  for (const shot of shots) {
    if (shot.file !== null)
      screens.push({
        at: shot.at,
        name: shot.name,
        photo: photos.push(shot.file) - 1,
        load: shot.load,
        ...(shot.periodic ? { periodic: true as const } : {}),
      });
  }
  const video = doc(raw['video']);
  const film = inside(video['src']);
  return {
    key: `${kind}/${id}`,
    kind,
    start,
    seconds: seconds(raw['duracion_s']) ?? lasted,
    who: name === null ? null : { name, agent: person['tipo'] === 'ia' },
    device: deviceOf(kind, raw),
    gpu: text(doc(raw['gpu'])['nombre']),
    api: apiOf(doc(raw['gpu'])['api']),
    world: text(doc(raw['mundo'])['nombre']),
    findings: findingsOf(kind, id, raw, links),
    said: linesOf(raw['probador'], start),
    screens,
    clicks: kind === 'platform' ? clicksOf(raw['clics']) : [],
    photos,
    voice: inside(doc(raw['voz'])['src']),
    voiceFrom: seconds(doc(raw['voz'])['desde_s']) ?? 0,
    rig: rigOf(raw),
    video: film === null ? null : { file: film, from: seconds(video['desde_s']) ?? 0 },
    processing: processingOf(raw['proceso']),
    learnings: learningsOf(raw['aprendizajes']),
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

/** The voice or the video of a session, or one of its photos by number. */
export async function sessionMedia(
  origin: string,
  key: string,
  what: 'voice' | 'video' | number,
  fetchImpl: Fetch,
): Promise<{ readonly body: ArrayBuffer; readonly type: string } | null> {
  const session = await readSession(origin, key, fetchImpl);
  const file =
    what === 'voice'
      ? session?.voice
      : what === 'video'
        ? session?.video?.file
        : session?.photos[what];
  const answer = file ? await ask(origin, file, fetchImpl) : null;
  if (!file || !answer) return null;
  const photo = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const film = file.endsWith('.mp4') ? 'video/mp4' : 'video/webm';
  const type = what === 'voice' ? 'audio/ogg' : what === 'video' ? film : photo;
  return { body: await answer.arrayBuffer(), type };
}

/**
 * The recording as the workshop serves it, handed on as it arrives: the player's range goes along and
 * the file is never held here. The time limit is for the answer to start, not for the film to end.
 */
export async function sessionVideo(
  origin: string,
  key: string,
  range: string | null,
  fetchImpl: Fetch,
): Promise<Response | null> {
  const file = (await readSession(origin, key, fetchImpl))?.video?.file;
  if (!file) return null;
  const waiting = new AbortController();
  const timer = setTimeout(() => waiting.abort(), LAB_TIMEOUT_MS * 2);
  try {
    const answer = await fetchImpl(`${origin}/${file}`, {
      redirect: 'error',
      cache: 'no-store',
      signal: waiting.signal,
      ...(range === null ? {} : { headers: { range } }),
    });
    if (!answer.ok) return null;
    const headers = new Headers({
      'content-type': file.endsWith('.mp4') ? 'video/mp4' : 'video/webm',
      'accept-ranges': 'bytes',
    });
    for (const name of ['content-length', 'content-range']) {
      const value = answer.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    return new Response(answer.body, { status: answer.status, headers });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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
