// sonido — the cue table (event → sound id). A world lists, in `entorno/sonido-cues.json` (`numinia-engine/sonido-cues@1`), which
// of the engine's server events plays which sound: `{ id, evento: "dados.tirada", cuando?: { dados: "3d6" }, sonido, oyen? }`. The
// SERVER reads it (features/sonido/server.ts), listens to each event once and plays the sound when the event arrives and every
// `cuando` field matches: nothing else decides what is played. This file is the pure reader (no imports, no clock, no disk):
// each wrong line is left out WITH its path and how to fix it; the rest is used.
//
// A cue without `evento` is a cue the world DECLARES but the engine cannot fire yet (there is no server event for it): it is kept,
// counted and reported with its `pendiente` reason, never silently dropped (so a table can list a whole sound design and say which
// part is wired and which is waiting for an engine event).
import { recorta, sinInvisibles } from "../../packages/feature/src/plano.ts";
export const CUES_MAX = 128;
/** Who hears it: only the person who caused the event (in the head), the people around that person, the people around the place
 *  the event names (x/z), or everybody. */
export const OYEN = ["quien", "cerca-de-quien", "cerca-del-evento", "todos"] as const;
export type Oyen = (typeof OYEN)[number];
export type Valor = string | number | boolean;
export type Cue = { id: string; evento: string | null; cuando: Record<string, Valor[]>; sonido: string; oyen: Oyen; pendiente: string };
export type Problema = { path: string; message: string };

const PLANTILLA = "{ \"schema\": \"numinia-engine/sonido-cues@1\", \"cues\": [{ \"id\": \"tira-3d6\", \"evento\": \"dados.tirada\", \"cuando\": { \"dados\": \"3d6\" }, \"sonido\": \"dados\" }] }";
const ID_CUE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const ID_SONIDO = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const EVENTO = /^[a-z0-9][a-z0-9-]{0,31}\.[a-z0-9][a-z0-9_-]{0,31}$/;
const CAMPO = /^[a-z0-9_]{1,24}$/;
const esValor = (v: unknown): v is Valor => typeof v === "string" ? v.length <= 40 : typeof v === "number" ? Number.isFinite(v) : typeof v === "boolean";

/** Read entorno/sonido-cues.json. Never throws. */
export function leerCues(crudo: unknown): { valor: Cue[]; problemas: Problema[] } {
  const problemas: Problema[] = [], valor: Cue[] = [];
  if (crudo === undefined || crudo === null) return { valor, problemas };
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor, problemas: [{ path: "sonido-cues", message: `sonido-cues.json es un objeto: ${PLANTILLA}` }] };
  const o = crudo as { schema?: unknown; cues?: unknown };
  if (o.schema !== undefined && o.schema !== "numinia-engine/sonido-cues@1") problemas.push({ path: "sonido-cues.schema", message: "el esquema es \"numinia-engine/sonido-cues@1\"" });
  if (o.cues !== undefined && !Array.isArray(o.cues)) return { valor, problemas: [...problemas, { path: "sonido-cues.cues", message: `una lista de cues: ${PLANTILLA}` }] };
  const vistos = new Set<string>();
  for (const [i, c] of (Array.isArray(o.cues) ? o.cues : []).entries()) {
    const path = `sonido-cues.cues[${i}]`, e = c as Record<string, unknown>;
    if (!e || typeof e !== "object" || Array.isArray(e)) { problemas.push({ path, message: "cada cue es un objeto" }); continue; }
    if (valor.length >= CUES_MAX) { problemas.push({ path, message: `más de ${CUES_MAX} cues: este no entra` }); continue; }
    const id = String(e.id ?? "");
    if (!ID_CUE.test(id)) { problemas.push({ path: `${path}.id`, message: "un id de 1 a 48 caracteres: minúsculas, cifras, guiones y rayas bajas" }); continue; }
    if (vistos.has(id)) { problemas.push({ path: `${path}.id`, message: `«${id}» está repetido` }); continue; }
    const sonido = String(e.sonido ?? "");
    if (!ID_SONIDO.test(sonido)) { problemas.push({ path: `${path}.sonido`, message: `«${sonido.slice(0, 40)}»: el id de un sonido del catálogo (minúsculas, cifras, guiones y rayas bajas, hasta 32)` }); continue; }
    const oyen = e.oyen === undefined ? "cerca-de-quien" : String(e.oyen);
    if (!(OYEN as readonly string[]).includes(oyen)) { problemas.push({ path: `${path}.oyen`, message: `«${oyen.slice(0, 24)}» no es uno de: ${OYEN.join(", ")}` }); continue; }
    const pendiente = recorta(sinInvisibles(String(e.pendiente ?? "")).trim(), 200);
    let evento: string | null = null;
    if (e.evento !== undefined && e.evento !== null) {
      evento = String(e.evento);
      if (!EVENTO.test(evento)) { problemas.push({ path: `${path}.evento`, message: `«${evento.slice(0, 40)}»: se escribe «función.evento», por ejemplo «dados.tirada»` }); continue; }
    } else if (!pendiente) { problemas.push({ path: `${path}.evento`, message: "sin «evento» hay que decir en «pendiente» qué evento del motor falta" }); continue; }
    const cuando: Record<string, Valor[]> = {};
    let malo = false;
    if (e.cuando !== undefined) {
      if (!e.cuando || typeof e.cuando !== "object" || Array.isArray(e.cuando)) { problemas.push({ path: `${path}.cuando`, message: "«cuando» es un objeto: { \"campo\": valor | [valores] }" }); continue; }
      for (const [campo, v] of Object.entries(e.cuando as Record<string, unknown>)) {
        const lista = Array.isArray(v) ? v : [v];
        if (!CAMPO.test(campo) || !lista.length || lista.length > 8 || !lista.every(esValor)) { problemas.push({ path: `${path}.cuando.${campo.slice(0, 24)}`, message: "un campo del evento con un valor (texto, número o sí/no) o una lista de hasta 8" }); malo = true; break; }
        cuando[campo] = lista as Valor[];
      }
    }
    if (malo) continue;
    vistos.add(id);
    valor.push({ id, evento, cuando, sonido, oyen: oyen as Oyen, pendiente });
  }
  return { valor, problemas };
}

/** Does this event message match every `cuando` field? (Compared as text, so `3` and `"3"` are the same.) */
export const coincide = (cue: Cue, msg: Record<string, unknown>): boolean => Object.entries(cue.cuando).every(([campo, valores]) => msg[campo] !== undefined && valores.some((v) => String(v) === String(msg[campo])));

/** The table, grouped by event: the server listens once per key. Cues with no event stay out of it. */
export function porEvento(cues: readonly Cue[]): Map<string, Cue[]> {
  const m = new Map<string, Cue[]>();
  for (const c of cues) if (c.evento) m.set(c.evento, [...(m.get(c.evento) ?? []), c]);
  return m;
}
