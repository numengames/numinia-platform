/**
 * The adventures prepared in the laboratory's QA world, read from the laboratory itself
 * (`GET {LAB_ORIGIN}/qa/api/aventuras`). Only a world on this computer's port 8880 counts: any other
 * address is treated as no answer, so the room never sends anybody into another world. These are the
 * test world's adventures, not the platform's own (`adventure-*`). Everything read is untrusted text.
 */
import { LAB_TIMEOUT_MS } from './lab';

const QA_PORT = '8880';
const QA_HOSTS: readonly string[] = ['127.0.0.1', 'localhost'];
const MAX_ADVENTURES = 100;

export interface QaAdventure {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly steps: number;
}

/** `unavailable`: no usable answer · `stopped`: the QA world is not running · `ready`: it can be entered. */
export type QaCatalog =
  | { readonly state: 'unavailable' }
  | { readonly state: 'stopped' }
  | { readonly state: 'ready'; readonly door: string; readonly adventures: readonly QaAdventure[] };

const UNAVAILABLE: QaCatalog = { state: 'unavailable' };

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const text = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, max) : null;

function qaDoor(value: unknown): string | null {
  const address = text(value, 200);
  if (address === null || !URL.canParse(address)) return null;
  const url = new URL(address);
  const ours = url.protocol === 'http:' && QA_HOSTS.includes(url.hostname) && url.port === QA_PORT;
  return ours ? `${url.origin}/` : null;
}

function adventure(value: unknown): QaAdventure | null {
  const raw = record(value);
  const id = text(raw?.['id'], 80);
  const title = text(raw?.['titulo'], 200);
  if (raw === null || id === null || title === null) return null;
  const steps = raw['pasos'];
  return {
    id,
    title,
    description: text(raw['descripcion'], 600),
    steps: typeof steps === 'number' && Number.isInteger(steps) && steps > 0 ? steps : 0,
  };
}

export function shapeQaCatalog(body: unknown): QaCatalog {
  const raw = record(body);
  const door = qaDoor(raw?.['direccion']);
  if (raw === null || door === null) return UNAVAILABLE;
  if (raw['vivo'] !== true) return { state: 'stopped' };
  const list = raw['aventuras'];
  if (!Array.isArray(list)) return UNAVAILABLE;
  const adventures = list
    .slice(0, MAX_ADVENTURES)
    .map(adventure)
    .filter((one): one is QaAdventure => one !== null);
  return { state: 'ready', door, adventures };
}

export async function readQaCatalog(
  origin: string,
  locale: string,
  fetchImpl: typeof fetch,
  timeoutMs: number = LAB_TIMEOUT_MS,
): Promise<QaCatalog> {
  try {
    const lang = locale === 'es' ? 'es' : 'en';
    const response = await fetchImpl(`${origin}/qa/api/aventuras?lang=${lang}`, {
      headers: { accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok ? shapeQaCatalog(await response.json()) : UNAVAILABLE;
  } catch {
    return UNAVAILABLE;
  }
}
