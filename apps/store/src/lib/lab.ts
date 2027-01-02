/**
 * The laboratory's door (admin room «Laboratorio»). A laboratory is a web
 * origin that answers `GET /qa/api/estado` with the state of its test
 * world: whether a session is open, the test world's name and address, and
 * the engine version it runs. The platform knows only that origin (the
 * `LAB_ORIGIN` variable) and reads that one document; this module shapes
 * it. Everything the lab says is untrusted text: a missing field becomes
 * `null`, and an address that is not http(s) never reaches a link.
 */

export interface LabWorld {
  readonly alive: boolean;
  readonly name: string | null;
  readonly address: string | null;
}

export interface LabVersion {
  readonly branch: string | null;
  readonly commit: string | null;
  readonly built: boolean | null;
}

/** The platform's own test twin, when the lab reports one (its QA lives in the lab's «QA de la plataforma» tab). */
export interface LabPlatform {
  readonly alive: boolean;
  readonly name: string | null;
  readonly version: { readonly branch: string | null; readonly commit: string | null } | null;
  /** When the platform QA session now open started; null when none is open. */
  readonly session: string | null;
  /** Where the lab's tab for the platform QA opens. */
  readonly door: string;
}

/** One page of a workshop theme: a tab of the room and what its frame opens. */
export interface LabPage {
  /** The file the workshop serves it as, e.g. `motor.html` (what the framed page reports back). */
  readonly file: string;
  readonly label: string;
  /** The page in its embedded mode (?incrustado=1), on the configured origin. */
  readonly src: string;
}

/** One of the workshop's themes: a button of the room, with a tab for each of its pages. */
export interface LabTheme {
  readonly key: string;
  readonly name: string;
  readonly phrase: string | null;
  /** The page the frame shows when the theme is chosen: its default page (see `pages`). */
  readonly src: string;
  /** Every page of the theme the room may frame, in the lab's order; never empty. */
  readonly pages: readonly LabPage[];
}

export interface LabState {
  /** The laboratory's origin, without a trailing slash. */
  readonly origin: string;
  /** Where the lab's own tool opens. */
  readonly door: string;
  readonly reachable: boolean;
  readonly world: LabWorld | null;
  readonly version: LabVersion | null;
  /** When the session now open started, as the lab wrote it; null when none is open. */
  readonly session: string | null;
  /** The platform's test twin; null when the lab does not report one. */
  readonly platform: LabPlatform | null;
  /** The workshop's themes, one button each; empty when the lab does not list them. */
  readonly themes: readonly LabTheme[];
}

/** What the endpoint answers: no laboratory configured is `lab: null`. */
export interface LabAnswer {
  readonly lab: LabState | null;
}

/** What the room draws: nothing configured, configured but silent, or answering. */
export type LabView = 'none' | 'down' | 'up';

/** How long the platform waits for the lab before calling it silent. */
export const LAB_TIMEOUT_MS = 2000;

export type LabValidation = 'pendiente' | 'validada' | 'devuelta' | 'sin_datos';
export type LabDelivery = 'local' | 'integrada' | 'en_qa' | 'publicada' | 'sin_datos';

export interface LabMission {
  id: string;
  topic: 'plataforma' | 'motor';
  title: string;
  state: string;
  /** The archive mission the lab confirmed (MIS-123), or null. */
  mission: string | null;
  /** Missions the lab only suspects; never shown as confirmed. */
  candidates: string[];
  validation: LabValidation;
  delivery: LabDelivery;
  /** The test adventure (engine) or screen route (platform) to repeat; '' when the lab names none. */
  test: string;
}

const MISSION_ID = /^MIS-\d{3,}$/;
const VALIDATIONS: readonly LabValidation[] = ['pendiente', 'validada', 'devuelta', 'sin_datos'];
const DELIVERIES: readonly LabDelivery[] = [
  'local',
  'integrada',
  'en_qa',
  'publicada',
  'sin_datos',
];

/**
 * A local task is only «resuelta» for the archive when a mission is confirmed AND validated;
 * otherwise the row says it is solved locally, pending proof.
 */
export function missionState(task: LabMission): string {
  if (task.state !== 'resuelta') return task.state;
  if (task.validation === 'devuelta') return 'devuelta por QA';
  return task.mission !== null && task.validation === 'validada'
    ? 'resuelta'
    : 'tarjeta hecha, sin validar';
}

/** The acts a piece of work goes through, in the order a person acts on them (the workshop's diaries use the same keys). */
export type LabAct = 'probar' | 'devuelta' | 'entrega' | 'enlazar' | 'trabajo' | 'validada';

/**
 * What the work needs next, in the same words as the workshop's QA diaries. A finished card is
 * never a passed test, and a passed test never closes the mission: the Oracle does.
 */
export function nextAct(task: LabMission): { act: LabAct; text: string } {
  if (task.validation === 'devuelta')
    return { act: 'devuelta', text: 'Devuelta por QA: corregir y repetir la prueba' };
  if (task.mission === null) {
    return {
      act: 'enlazar',
      text: task.candidates.length
        ? 'Falta confirmar su misión'
        : 'Sin misión en el Libro: enlazarla o abrir su ficha',
    };
  }
  if (task.state !== 'resuelta')
    return { act: 'trabajo', text: `En trabajo: tarjeta ${task.state}` };
  if (task.validation === 'validada')
    return { act: 'validada', text: 'Validada en QA · el cierre de la misión es del Oráculo' };
  if (task.delivery === 'en_qa' || task.delivery === 'publicada') {
    return {
      act: 'probar',
      text: `Lista para probar · ${task.delivery === 'publicada' ? 'publicada' : 'en el mundo de QA'}`,
    };
  }
  return {
    act: 'entrega',
    text: 'Tarjeta hecha: falta comprobar que el cambio está en lo que se prueba',
  };
}

const TEST_ID = /^[A-Za-z0-9/_.:#,-]{1,120}$/;

/** A diary can link several moments to one task. Never copy session data into the book. */
export function labBook(raw: unknown): LabMission[] {
  const links = record(raw)?.['enlaces'];
  if (!Array.isArray(links)) return [];
  const tasks = new Map<string, LabMission>();
  const states = new Map([
    ['sin_empezar', 'sin empezar'],
    ['en_curso', 'en curso'],
    ['parada', 'parada'],
    ['resuelta', 'resuelta'],
  ]);
  for (const link of links) {
    const row = record(link);
    if (!row) continue;
    const topic = row['qa'];
    const id = text(row['tarea']);
    const title = text(row['titulo']);
    const state = states.get(String(row['estado']));
    if ((topic !== 'plataforma' && topic !== 'motor') || !id || !title || !state) continue;
    const mission = text(row['mision']);
    const candidates = Array.isArray(row['candidatas'])
      ? row['candidatas'].filter((c): c is string => typeof c === 'string' && MISSION_ID.test(c))
      : [];
    const validation = VALIDATIONS.find((v) => v === row['validacion']) ?? 'sin_datos';
    const delivery = DELIVERIES.find((v) => v === row['entrega']) ?? 'sin_datos';
    const named = text(row['prueba']);
    const test = named !== null && TEST_ID.test(named) ? named : '';
    const key = `${topic}:${id}`;
    const previous = tasks.get(key);
    const next: LabMission = {
      id,
      topic,
      title,
      state,
      mission: mission !== null && MISSION_ID.test(mission) ? mission : null,
      candidates: [...new Set(candidates)],
      validation,
      delivery,
      test,
    };
    if (previous) {
      const choices = new Set([...previous.candidates, ...next.candidates]);
      if (previous.mission !== next.mission) {
        if (previous.mission) choices.add(previous.mission);
        if (next.mission) choices.add(next.mission);
        next.mission = null;
      }
      next.candidates = [...choices].sort();
      if (previous.test !== test) next.test = previous.test || test;
      if (previous.delivery !== delivery) next.delivery = 'sin_datos';
      if (previous.validation === 'devuelta' || validation === 'devuelta')
        next.validation = 'devuelta';
      else if (previous.validation !== validation || (!next.mission && validation === 'validada'))
        next.validation = 'pendiente';
    }
    tasks.set(key, next);
  }
  return [...tasks.values()];
}

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** An http(s) address as the URL parser writes it, or null for anything else. */
export function webAddress(raw: unknown): string | null {
  const value = text(raw);
  if (value === null) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** The configured origin (scheme, host, port): null when unset or not http(s). */
export function labOrigin(raw: string | undefined): string | null {
  const address = webAddress(raw);
  return address === null ? null : new URL(address).origin;
}

/** A lab that was configured but did not answer. */
export function silentLab(origin: string): LabState {
  return {
    origin,
    door: `${origin}/`,
    reachable: false,
    world: null,
    version: null,
    session: null,
    platform: null,
    themes: [],
  };
}

/** The platform part of the lab's document; null when the lab says nothing about it. */
function shapePlatform(origin: string, raw: unknown): LabPlatform | null {
  const doc = record(raw);
  if (doc === null) return null;
  const version = record(doc['version']);
  return {
    alive: doc['vivo'] === true,
    name: text(doc['nombre']),
    version:
      version === null ? null : { branch: text(version['rama']), commit: text(version['commit']) },
    session: text(doc['sesion']) === null ? null : text(doc['inicio']),
    door: `${origin}/qa-plataforma.html`,
  };
}

/** The lab's own document, shaped; a missing part is null, never invented. */
export function shapeLab(origin: string, raw: unknown): LabState {
  const doc = record(raw) ?? {};
  const world = record(doc['mundo']);
  const version = record(doc['version']);
  return {
    origin,
    door: `${origin}/`,
    reachable: true,
    world:
      world === null
        ? null
        : {
            alive: world['vivo'] === true,
            name: text(world['nombre']),
            address: webAddress(doc['direccion']),
          },
    version:
      version === null
        ? null
        : {
            branch: text(version['rama']),
            commit: text(version['commit']),
            built: typeof version['construida'] === 'boolean' ? version['construida'] : null,
          },
    session: text(doc['sesion']) === null ? null : text(doc['inicio']),
    platform: shapePlatform(origin, doc['plataforma']),
    themes: [],
  };
}

/** The page a theme opens first: the platform QA when the theme has it, else its first page. */
const DEFAULT_PAGE = 'qa-plataforma.html';

const THEME_ORDER = ['hardware', 'plataforma', 'motor', 'infra'];
const themeRank = (key: string): number => {
  const index = THEME_ORDER.indexOf(key);
  return index < 0 ? THEME_ORDER.length : index;
};

/**
 * The lab's themes (GET /qa/api/temas), one button each with a tab for every page. Only pages the lab
 * itself serves can fill the frame: a page's path is kept and put on the configured origin, so a link
 * to another host or port is never framed, and a theme left with no such page gets no button.
 */
export function shapeThemes(origin: string, raw: unknown): LabTheme[] {
  const list = record(raw)?.['temas'];
  if (!Array.isArray(list)) return [];
  const themes: LabTheme[] = [];
  for (const item of list) {
    const theme = record(item);
    const key = text(theme?.['clave']);
    const name = text(theme?.['nombre']);
    const entries = Array.isArray(theme?.['paginas']) ? (theme['paginas'] as unknown[]) : [];
    const pages: LabPage[] = [];
    for (const entry of entries) {
      const page = record(entry);
      const address = webAddress(page?.['enlace']);
      const path = address === null ? '' : new URL(address).pathname;
      if (!path.endsWith('.html') || !/^\/[\w.-]+$/.test(path)) continue;
      const file = path.slice(1);
      if (pages.some((other) => other.file === file)) continue;
      pages.push({
        file,
        label: text(page?.['nombre']) ?? file,
        src: `${origin}${path}?incrustado=1`,
      });
    }
    const start = pages.find((page) => page.file === DEFAULT_PAGE) ?? pages[0];
    if (key === null || name === null || start === undefined) continue;
    themes.push({ key, name, phrase: text(theme?.['frase']), src: start.src, pages });
  }
  return themes.sort((a, b) => themeRank(a.key) - themeRank(b.key));
}

/** Where the room can be: the five sections, plus the two screens the room draws itself. */
export const LAB_DESTINATIONS = [
  'hoy',
  'probar',
  'misiones',
  'biblioteca',
  'infraestructura',
  'componentes',
  'revisar',
] as const;
export type LabDestination = (typeof LAB_DESTINATIONS)[number];
export type LabSectionKey = 'hoy' | 'probar' | 'misiones' | 'biblioteca' | 'infraestructura';

/** Every workshop page of each section, by file, the section's home first (Misiones has the book instead). */
export const LAB_SECTION_FILES: Readonly<Record<LabSectionKey, readonly string[]>> = {
  hoy: ['index.html', 'seguimiento.html', 'novedades.html'],
  probar: [
    'probar.html',
    'qa-plataforma.html',
    'qa-motor.html',
    'qa-archivistica.html',
    'laboratorio-ia.html',
  ],
  misiones: ['modos.html'],
  biblioteca: [
    'biblioteca.html',
    'mapa-pantallas-v2.html',
    'plantillas.html',
    'transiciones.html',
    'piezas.html',
    'mundos-educativos.html',
    'interfaz.html',
    'listas-mundo.html',
    'efectos.html',
    'movimientos.html',
    'texturas.html',
    'tipografias.html',
    'capsulas.html',
    'cable.html',
    'sistemas.html',
    'motor.html',
    'arranque.html',
    'metricas.html',
    'comparativas.html',
    'benchmark-plataforma.html',
    'benchmark-archivistica.html',
    'archivistica.html',
    'numengames-web.html',
  ],
  infraestructura: [
    'infraestructura.html',
    'local.html',
    'nube.html',
    'maquinas.html',
    'repos.html',
    'botonera.html',
  ],
};

const SECTION_KEYS = Object.keys(LAB_SECTION_FILES) as LabSectionKey[];

/** The section a page belongs to; a page nobody knows belongs to the library. */
export function labSectionOf(file: string): LabSectionKey {
  return SECTION_KEYS.find((key) => LAB_SECTION_FILES[key].includes(file)) ?? 'biblioteca';
}

/**
 * The lab's pages placed in the five sections by their file, whatever theme they came in, the home
 * first. Today's cover (index.html) is served by every workshop, listed or not; other homes are only
 * opened when listed, so an older workshop opens the section's first page instead of a 404.
 */
export function labSections(
  origin: string,
  themes: readonly LabTheme[],
): Readonly<Record<LabSectionKey, readonly LabPage[]>> {
  const cover: LabPage = {
    file: 'index.html',
    label: 'index.html',
    src: `${origin}/index.html?incrustado=1`,
  };
  const seen = new Map<string, LabPage>([[cover.file, cover]]);
  for (const theme of themes) for (const page of theme.pages) seen.set(page.file, page);
  const at = (key: LabSectionKey, file: string): number => {
    const index = LAB_SECTION_FILES[key].indexOf(file);
    return index < 0 ? LAB_SECTION_FILES[key].length : index;
  };
  const of = (key: LabSectionKey): LabPage[] =>
    [...seen.values()]
      .filter((page) => labSectionOf(page.file) === key)
      .sort((a, b) => at(key, a.file) - at(key, b.file));
  return {
    hoy: of('hoy'),
    probar: of('probar'),
    misiones: of('misiones'),
    biblioteca: of('biblioteca'),
    infraestructura: of('infraestructura'),
  };
}

/** The section a destination is drawn under. */
export function labSectionFor(destination: LabDestination): LabSectionKey {
  if (destination === 'componentes') return 'biblioteca';
  return destination === 'revisar' ? 'misiones' : destination;
}

/** A name from the closed list of destinations, or null. */
export function labDestination(value: unknown): LabDestination | null {
  return LAB_DESTINATIONS.find((name) => name === value) ?? null;
}

/** Where a framed workshop page asks the room to go (`laboratorio-ir`): only from the lab's origin. */
export function labGoTo(origin: string, from: string, data: unknown): LabDestination | null {
  if (from !== origin) return null;
  const message = record(data);
  return message?.['type'] === 'laboratorio-ir' ? labDestination(message['destino']) : null;
}

/**
 * The destination an address stands for. A sheet of the catalogue is Componentes and …/noche/ is
 * Revisar (the night room keeps the chosen change in the hash); elsewhere the hash says it, and a
 * reload on the catalogue whose address lost its hash is remembered by the history entry.
 */
export function labPlace(pathname: string, hash: string, onCatalogue: boolean): LabDestination {
  if (pathname.includes('/lap/admin/catalog/')) return 'componentes';
  if (/\/noche\/?$/.test(pathname)) return 'revisar';
  return labDestination(hash.replace(/^#/, '')) ?? (onCatalogue ? 'componentes' : 'hoy');
}

/** The room's address for a destination (the locale's prefix stays), so a reload comes back to it. */
export function labPlaceAddress(pathname: string, destination: LabDestination): string {
  const prefix = pathname.split('/lap/admin/')[0] ?? '';
  return `${prefix}/lap/admin/lab/${destination === 'revisar' ? 'noche/' : ''}#${destination}`;
}

/**
 * What a framed workshop page tells the room (postMessage): its height and its file. Anything that is
 * not from the lab's origin, not that message, or not a sane height is ignored (null).
 */
export interface LabFrameNote {
  readonly height: number;
  readonly file: string | null;
}

/** Tallest a framed page may make its frame: a runaway page cannot stretch the room forever. */
export const LAB_MAX_FRAME_HEIGHT = 40000;

export function frameNote(origin: string, from: string, data: unknown): LabFrameNote | null {
  if (from !== origin) return null;
  const message = record(data);
  const height = message?.['alto'];
  if (message?.['type'] !== 'taller-alto' || typeof height !== 'number') return null;
  if (!Number.isFinite(height) || height < 0 || height > LAB_MAX_FRAME_HEIGHT) return null;
  const file = message['pagina'];
  return { height: Math.ceil(height), file: typeof file === 'string' ? file : null };
}

/**
 * How long a page changed by hand may stay unseen. After it the frame shows whatever it has, so a
 * page that fails, or one that never answers, is never kept out of sight.
 */
export const LAB_FRAME_SHOW_MS = 1000;

export interface LabFrameChange {
  /** A page was asked for by hand: the frame leaves the view until that page is there. */
  start(file: string): void;
  /** The frame reported a page: if it is the one waited for, it comes back. Any other report is the page that is leaving. */
  heard(file: string | null): void;
  /** Bring the frame back now (it finished loading, whatever it loaded). */
  show(): void;
}

/**
 * The change of page inside the room's frame. Setting a new address empties the frame at once and the
 * new page arrives later with another height, which reads as a flash and a jump; so the frame is
 * veiled from the request until the new page has reported its height (already applied by then), or
 * the frame has loaded, or LAB_FRAME_SHOW_MS have passed, whichever comes first.
 * `veil` draws it; `later` runs something after a while and returns how to call that off.
 */
export function frameChange(
  veil: (on: boolean) => void,
  later: (run: () => void, ms: number) => () => void,
): LabFrameChange {
  let waited: string | null = null;
  let callOff: (() => void) | null = null;
  const show = (): void => {
    if (callOff === null) return;
    callOff();
    callOff = null;
    waited = null;
    veil(false);
  };
  return {
    start(file) {
      callOff?.();
      waited = file;
      veil(true);
      callOff = later(show, LAB_FRAME_SHOW_MS);
    },
    heard(file) {
      if (file !== null && file === waited) show();
    },
    show,
  };
}

/** What the room tells the framed workshop page: the look the platform wears (Sistema already resolved to day or night). */
export function modeNote(modo: string | undefined): {
  type: 'plataforma-modo';
  modo: 'diurno' | 'nocturno';
} {
  return { type: 'plataforma-modo', modo: modo === 'diurno' ? 'diurno' : 'nocturno' };
}

/** The platform QA now running in the lab, as its state document says (GET /qa/api/plataforma/estado). */
export interface LabQa {
  readonly running: boolean;
  /** When the session started, as the lab wrote it; null when none is open. */
  readonly since: string | null;
  readonly clicks: number;
  readonly voice: boolean;
  /** Level of the voice being recorded, in dB (0 is the loudest); null when the lab gives none. */
  readonly level: number | null;
  /** The state of the last close: working on it, published, or failed. */
  readonly closing: 'closing' | 'done' | 'error' | null;
  readonly error: string | null;
}

/** The lab's voice level, rounded to whole dB; null when it is missing or not a finite number. */
function qaLevel(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : null;
}

/** Below this level (dB) the voice is too quiet to be of use: the lab's own page warns at the same point. */
export const QA_VOICE_LOW_DB = -50;

/** What is wrong with the voice of a running session: it is not being recorded, or it is too quiet. */
export function qaVoiceWarning(qa: LabQa): 'off' | 'low' | null {
  if (!qa.running) return null;
  if (!qa.voice) return 'off';
  return qa.level !== null && qa.level < QA_VOICE_LOW_DB ? 'low' : null;
}

/** The bar's reading of the lab is stale after this long (ms); the lab is read every 3 s. */
export const QA_BAR_STALE_MS = 8000;

/** What the bar knows about itself when it vouches for the workshop page. */
export interface QaBarHealth {
  readonly stage: LabQaStage;
  /** The text of the last failed stop; empty when none. */
  readonly failure: string;
  /** When the lab was last read successfully (ms epoch); null before the first reading. */
  readonly readAt: number | null;
  readonly now: number;
}

/**
 * True only while the bar is recording, has a fresh reading of the lab and its last stop did not fail: then its stop button
 * works and the workshop page may leave Terminar, the level and the voice warning to it. Any doubt is false.
 */
export function qaBarCanStop(health: QaBarHealth): boolean {
  return (
    health.stage === 'recording' &&
    health.failure === '' &&
    health.readAt !== null &&
    health.now - health.readAt <= QA_BAR_STALE_MS
  );
}

/** The few facts about an element the stop check reads; a real `HTMLElement` fits, so does a plain object in a test. */
export interface QaBarBox {
  readonly hidden: boolean;
  readonly inert?: boolean;
  readonly isConnected: boolean;
  readonly parentElement: QaBarBox | null;
}

/** The stop button: a box that can also be disabled. */
export interface QaBarStopBox extends QaBarBox {
  readonly disabled: boolean;
}

/** The computed style values the stop check reads (`getComputedStyle`). */
export interface QaBarPaint {
  readonly display: string;
  readonly visibility: string;
  readonly pointerEvents: string;
  readonly opacity: string;
}

/**
 * True only when the bar's stop button can really be pressed by a person: it exists, is in the page, is enabled, takes clicks,
 * has a size, and neither it nor any ancestor is hidden (attribute, `inert`, `display:none`, `visibility`, zero opacity).
 * The workshop page drops its own Terminar only on this; any doubt is false.
 */
export function qaBarStopReachable(
  stop: QaBarStopBox | null,
  paint: (box: QaBarBox) => QaBarPaint,
  size: { readonly width: number; readonly height: number },
): boolean {
  if (stop === null || !stop.isConnected || stop.disabled) return false;
  if (!(size.width > 0 && size.height > 0)) return false;
  const own = paint(stop);
  if (own.pointerEvents === 'none' || own.visibility === 'hidden' || own.visibility === 'collapse')
    return false;
  for (let box: QaBarBox | null = stop; box !== null; box = box.parentElement) {
    if (box.hidden || box.inert === true) return false;
    const style = box === stop ? own : paint(box);
    if (style.display === 'none' || Number(style.opacity) === 0) return false;
  }
  return true;
}

/** A frame as the bar sees it: its address and the window to talk to. */
export interface QaBarFrame {
  readonly src: string;
  readonly contentWindow: { postMessage(message: unknown, origin: string): void } | null;
}

/** Post `note` to every frame served from `origin` (the lab); returns how many were told. A frame without a readable address is skipped. */
export function qaBarBeat(
  frames: Iterable<QaBarFrame>,
  origin: string,
  note: ReturnType<typeof qaBarNote>,
): number {
  let told = 0;
  for (const frame of frames) {
    try {
      if (frame.contentWindow && new URL(frame.src).origin === origin) {
        frame.contentWindow.postMessage(note, origin);
        told += 1;
      }
    } catch {
      /* a frame without a readable address is not the workshop */
    }
  }
  return told;
}

/** The message the bar posts to the workshop frame: it is on screen (`presente`) and can stop the session (`parar`). */
export function qaBarNote(
  presente: boolean,
  parar: boolean,
): { type: 'qa-barra'; presente: boolean; parar: boolean } {
  return { type: 'qa-barra', presente, parar: presente && parar };
}

export function shapeQa(raw: unknown): LabQa | null {
  const doc = record(raw);
  if (doc === null || !('sesion' in doc)) return null;
  const closing = record(doc['cierre']);
  const state = closing?.['estado'];
  const clicks = doc['clics'];
  return {
    running: text(doc['sesion']) !== null,
    since: text(doc['inicio']),
    clicks:
      typeof clicks === 'number' && Number.isFinite(clicks) && clicks > 0 ? Math.floor(clicks) : 0,
    voice: record(doc['voz'])?.['grabando'] === true,
    level: qaLevel(record(doc['voz'])?.['nivel_db']),
    closing:
      state === 'cerrando'
        ? 'closing'
        : state === 'hecho'
          ? 'done'
          : state === 'error'
            ? 'error'
            : null,
    error: text(closing?.['error']),
  };
}

/** What the room's QA bar shows. */
export type LabQaStage = 'hidden' | 'recording' | 'closing' | 'done' | 'error';

/**
 * Which stage the QA bar is in. A close left over from an earlier session (`done`/`error`) is shown
 * only after this room pressed «stop» (`pressed`); a close under way is always shown.
 */
export function qaStage(qa: LabQa, pressed: boolean): LabQaStage {
  if (qa.closing === 'closing') return 'closing';
  if (pressed && qa.closing === 'error') return 'error';
  if (qa.running) return 'recording';
  if (!pressed) return 'hidden';
  return qa.closing === 'done' ? 'done' : 'closing';
}

/** The words the QA bar needs to say what it shows (a subset of the lab's words). */
export interface QaBarWords {
  readonly recording: string;
  readonly closing: string;
  readonly done: string;
  readonly failed: string;
  readonly voiceLost: string;
  readonly voiceLow: string;
}

/** What the QA bar shows for one reading: the status words, the clock, whether the stop button is on, and the warning line. */
export interface QaBarView {
  /** The status words: read aloud while recording (the red dot says it to the eye), visible while closing or done. */
  readonly state: string;
  /** The running time m:ss; empty while closing or done. */
  readonly clock: string;
  readonly stop: boolean;
  /** The line under the bar: the failed stop, the lab's own error, or a voice warning. Empty when all is well. */
  readonly message: string;
}

/** The minimal QA bar: no clicks and no voice level, only a failure or a voice warning when there is one. */
export function qaBarView(
  stage: Exclude<LabQaStage, 'hidden'>,
  qa: LabQa,
  now: number,
  failure: string,
  w: QaBarWords,
): QaBarView {
  const live = stage === 'recording' || stage === 'error';
  const warning = stage === 'recording' ? qaVoiceWarning(qa) : null;
  return {
    state: live ? w.recording : stage === 'closing' ? w.closing : w.done,
    clock: live ? qaClock(qa.since, now) : '',
    stop: live,
    message:
      stage === 'error'
        ? `${w.failed} ${qa.error ?? ''}`.trim()
        : failure || (warning === 'off' ? w.voiceLost : warning === 'low' ? w.voiceLow : ''),
  };
}

/** Time since the session began, as m:ss (h:mm:ss from an hour on); `0:00` when the start is unknown. */
export function qaClock(since: string | null, now: number): string {
  const start = since === null ? Number.NaN : Date.parse(since);
  const total = Number.isNaN(start) ? 0 : Math.max(0, Math.floor((now - start) / 1000));
  const seconds = String(total % 60).padStart(2, '0');
  const minutes = Math.floor(total / 60);
  return minutes < 60
    ? `${minutes}:${seconds}`
    : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${seconds}`;
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** Ask the lab for its state. A lab that is down, slow or answers nonsense is silent, not an error. */
export async function readLab(
  origin: string,
  fetchImpl: Fetch,
  timeoutMs: number = LAB_TIMEOUT_MS,
): Promise<LabState> {
  const ask = async (path: string): Promise<Response> =>
    fetchImpl(`${origin}${path}`, {
      headers: { accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  try {
    const [response, themes] = await Promise.all([
      ask('/qa/api/estado'),
      ask('/qa/api/temas')
        .then((answer) => (answer.ok ? answer.json() : null))
        .catch(() => null),
    ]);
    if (!response.ok) return silentLab(origin);
    return { ...shapeLab(origin, await response.json()), themes: shapeThemes(origin, themes) };
  } catch {
    return silentLab(origin);
  }
}

/** The endpoint's answer for an environment value: no laboratory when it is unset. */
export async function labAnswer(
  rawOrigin: string | undefined,
  fetchImpl: Fetch,
  timeoutMs: number = LAB_TIMEOUT_MS,
): Promise<LabAnswer> {
  const origin = labOrigin(rawOrigin);
  return { lab: origin === null ? null : await readLab(origin, fetchImpl, timeoutMs) };
}

/** Which of the room's three states an answer calls for. */
export function labView(answer: LabAnswer): LabView {
  if (answer.lab === null) return 'none';
  return answer.lab.reachable ? 'up' : 'down';
}

/** The policy with that one origin in `connect-src`, once; a policy without the directive is left as it is. */
export function allowLabConnect(policy: string, origin: string): string {
  return policy.replace(/(^|;\s*)connect-src ([^;]*)/, (found, _lead, sources: string) =>
    sources.split(' ').includes(origin) ? found : `${found} ${origin}`,
  );
}

/**
 * The room embeds the workshop and talks to the lab (the QA bar reads its state and presses its stop),
 * so its page may frame and connect to the configured lab and nothing else: the policy gains that one
 * origin in `frame-src`, and in `connect-src` (added to the directive when the policy has one, as a
 * second directive would be ignored), on the room's addresses only. Every card and old alias of the
 * catalogue is one of them: each loads the same room, and the policy of the document that was loaded is
 * the one that stays while cards are opened and closed with no new request.
 */
export function allowLabFrame(
  policy: string,
  pathname: string,
  env: Readonly<Record<string, string | undefined>>,
): string {
  if (
    !/^\/(es\/|ja\/|ko\/|pt-br\/)?lap\/admin\/(lab(\/(noche\/?)?)?|catalog\/[^/]+\/?)$/.test(
      pathname,
    )
  )
    return policy;
  const origin = labOrigin(env['LAB_ORIGIN']);
  if (origin === null) return policy;
  const framed = `${policy}; frame-src ${origin}`;
  return /(^|;\s*)connect-src\s/.test(framed)
    ? framed.replace(/(^|;\s*)connect-src\s/, (found) => `${found}${origin} `)
    : `${framed}; connect-src ${origin}`;
}
