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
}

/** What the endpoint answers: no laboratory configured is `lab: null`. */
export interface LabAnswer {
  readonly lab: LabState | null;
}

/** What the room draws: nothing configured, configured but silent, or answering. */
export type LabView = 'none' | 'down' | 'up';

/** How long the platform waits for the lab before calling it silent. */
export const LAB_TIMEOUT_MS = 2000;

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
  };
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** Ask the lab for its state. A lab that is down, slow or answers nonsense is silent, not an error. */
export async function readLab(
  origin: string,
  fetchImpl: Fetch,
  timeoutMs: number = LAB_TIMEOUT_MS,
): Promise<LabState> {
  try {
    const response = await fetchImpl(`${origin}/qa/api/estado`, {
      headers: { accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return silentLab(origin);
    return shapeLab(origin, await response.json());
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
