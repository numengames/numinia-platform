// The engine's QA checklist as an adventure: a judge near where people appear and one step per test (the list is data:
// qa-pruebas.json). Answering «How did it go?» (Passes / Partly / Fails / Skip it) completes the step; the three verdicts carry
// `qa: { prueba, veredicto }` (features/misiones/formato.ts) and the page reports them to the session log, which keeps them only in
// QA mode. No server imports this file: it is the data side of the offline generator (packages/cli/src/qa-catalog.ts), which
// writes these as ordinary world files. Docs: docs/extender/modo-qa.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Textos = Record<"nombre" | "oficio" | "descripcion" | "titulo" | "desc" | "aceptada" | "completada" | "oferta" | "empieza" | "hecho" | "acepto" | "luego" | "repetir" | "ok" | "pregunta" | "pasa" | "en_parte" | "no_pasa" | "omitir", string>;
/** `llegaCon` (optional): a test written ahead of the piece it checks. While it is there the test is NOT on the list (no step, no dialogue entry); the story that
 *  lands the piece deletes this one field and the test is on the list, with no other change. Free text: what it waits for. */
type Prueba = { clave: string; en: string; enAsk: string; es: string; esAsk: string; auto?: true; llegaCon?: string };
type Juez = { id: string; mision: string; cerca: { x: number; z: number }; giro: number; en: Textos; es: Textos };
type Datos = { jueces: Juez[]; pruebas: (Prueba & { juez: string })[] };
type Fichero = { fichero: string; texto: string };

/** How close a person must be to talk to a judge (m): small, so the judges standing together at the spawn do not all offer at once (live QA 2026-12-09). */
const RADIO_JUEZ_M = 3;
export type DatosQA = Datos;
const DATOS: Datos = JSON.parse(readFileSync(new URL("./qa-pruebas.json", import.meta.url), "utf8"));
/** The tests on the list: the ones that wait for something (`llegaCon`) are not here yet. */
const activas = (d: Datos): Datos["pruebas"] => d.pruebas.filter((p) => p.llegaCon === undefined);
/** The test keys of the checklist, in order (the workshop's QA tab names the same keys). */
export const CLAVES_QA: readonly string[] = activas(DATOS).map((p) => p.clave);
/** The tests written ahead of their piece, each with what it waits for (`llegaCon`); they join `CLAVES_QA` when that field is deleted. */
export const PENDIENTES_QA: readonly { clave: string; llegaCon: string }[] = DATOS.pruebas.filter((p) => p.llegaCon !== undefined).map((p) => ({ clave: p.clave, llegaCon: p.llegaCon! }));
/** The judges (people) and their adventures: a person holds at most 16 dialogue entries, so the checklist is split in two. */
export const JUECES_QA: readonly string[] = DATOS.jueces.map((j) => j.id), MISIONES_QA: readonly string[] = DATOS.jueces.map((j) => j.mision);

/** The steps the server ticks by itself when it sees the tester do them (`auto: true` in qa-pruebas.json; the detectors are in qa-auto.ts, keyed by these). */
export const AUTO_QA: readonly string[] = DATOS.pruebas.filter((p) => p.auto === true).map((p) => p.clave);
/** The steps (test keys) of one adventure, in order; [] for an unknown adventure. */
export const pasosDeMision = (mision: string): string[] => {
  const j = DATOS.jueces.find((x) => x.mision === mision);
  return j ? DATOS.pruebas.filter((p) => p.juez === j.id).map((p) => p.clave) : [];
};
/** The adventure a test belongs to, or undefined. */
export const misionDePrueba = (clave: string): string | undefined => {
  const p = DATOS.pruebas.find((x) => x.clave === clave);
  return p ? DATOS.jueces.find((j) => j.id === p.juez)?.mision : undefined;
};
/** A test's short name in `idioma` (the words before the colon: «Walking», «Andar»), or its key. */
export const nombreDePrueba = (clave: string, idioma: string): string => {
  const p = DATOS.pruebas.find((x) => x.clave === clave);
  return p ? (idioma === "es" ? p.es : p.en).split(":")[0] : clave;
};
/** The adventure's title in `idioma` (what the tester reads when it is complete). */
export const tituloDeMision = (mision: string, idioma: string): string => {
  const j = DATOS.jueces.find((x) => x.mision === mision);
  return j ? (idioma === "es" ? j.es : j.en).titulo : mision;
};
/** Where a world stands its judges: absolute spots by judge id (the world file `qa-puestos.json` in its adventure folder). A judge not named
 *  there stands at its default offset from where people appear. */
export type Puestos = Readonly<Record<string, { x: number; z: number; giro?: number }>>;
export const PUESTOS_FICHERO = "qa-puestos.json";
const PUESTOS_MAX_BYTES = 4096;
/** Read the world's `qa-puestos.json` (none, unreadable or malformed = no spots: the default offsets). Only known judges, finite numbers within
 *  ±2000 m; `log` says what was ignored. Never throws. */
export function leerPuestosQA(dir: string | null, log: (l: string) => void = () => {}): Puestos {
  if (!dir) return {};
  let crudo: string;
  try { crudo = readFileSync(join(dir, PUESTOS_FICHERO), "utf8"); } catch { return {}; }
  if (crudo.length > PUESTOS_MAX_BYTES) { log(`[qa] ${PUESTOS_FICHERO}: más de ${PUESTOS_MAX_BYTES} bytes; no lo leo`); return {}; }
  let v: unknown;
  try { v = JSON.parse(crudo); } catch (e) { log(`[qa] ${PUESTOS_FICHERO}: JSON no válido (${(e as Error).message}); los jueces se quedan donde la gente aparece`); return {}; }
  const out: Record<string, { x: number; z: number; giro?: number }> = {};
  const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 2000;
  if (!v || typeof v !== "object" || Array.isArray(v)) { log(`[qa] ${PUESTOS_FICHERO}: debe ser un objeto { "<juez>": { "x": 0, "z": 0, "giro": 0 } }`); return {}; }
  for (const [id, e] of Object.entries(v as Record<string, unknown>)) {
    const q = e as { x?: unknown; z?: unknown; giro?: unknown } | null;
    if (!JUECES_QA.includes(id)) { log(`[qa] ${PUESTOS_FICHERO}: «${id}» no es un juez (uno de: ${JUECES_QA.join(", ")})`); continue; }
    if (!q || !ok(q.x) || !ok(q.z) || (q.giro !== undefined && !ok(q.giro))) { log(`[qa] ${PUESTOS_FICHERO}: «${id}» necesita x y z (metros) y, si acaso, giro (grados)`); continue; }
    out[id] = q.giro === undefined ? { x: q.x, z: q.z } : { x: q.x, z: q.z, giro: q.giro };
  }
  return out;
}

/** A heading in degrees as the pnj@1 format keeps it, -180…180: a spots file may say 270 (a quarter turn to the right) or -450; the same
 *  direction, wrapped. Without it the person is refused at load («giro: un número entre -180 y 180») and its whole judge goes missing. */
export const giroDePnj = (g: number): number => { const m = ((g % 360) + 360) % 360; return m > 180 ? m - 360 : m; };

/** The adventure: a mision@1 and a pnj@1 per judge, in `idioma` (`es`, else English); the judges stand `cerca` of `centro` (where people appear). */
export function aventuraQA(idioma: string, centro: { x: number; z: number } = { x: 0, z: 0 }, puestos: Puestos = {}): { misiones: Fichero[]; pnj: Fichero[] } {
  return aventuraDe(DATOS, idioma, centro, puestos);
}

/** The same, from any data of the list's shape (what the tests use to check that a test waiting for its piece joins the list by deleting one field). */
export function aventuraDe(datos: Datos, idioma: string, centro: { x: number; z: number } = { x: 0, z: 0 }, puestos: Puestos = {}): { misiones: Fichero[]; pnj: Fichero[] } {
  const es = idioma === "es"; // the two languages the checklist is written in; any other world language reads it in English
  const misiones: Fichero[] = [], pnj: Fichero[] = [];
  for (const J of datos.jueces) {
    const T = es ? J.es : J.en, pruebas = activas(datos).filter((p) => p.juez === J.id);
    const dar = { tipo: "dar_mision", mision: J.mision }, despedir = { tipo: "despedir" }, avanzar = { tipo: "avanzar_paso", mision: J.mision };
    const mision = {
      formato: "mision@1", id: J.mision, titulo: T.titulo, descripcion: T.desc, requisitos: { misiones: [] },
      pasos: pruebas.map((p) => ({ id: p.clave, tipo: "habla_con", texto: es ? p.es : p.en, pnj: J.id })),
      recompensas: [], textos: { aceptada: T.aceptada, completada: T.completada }, repetible: true,
    };
    const nodos: Record<string, unknown> = {
      oferta: { texto: T.oferta, opciones: [{ texto: T.acepto, accion: dar, ir: "empieza" }, { texto: T.luego, accion: despedir }] },
      empieza: { texto: T.empieza, opciones: [{ texto: T.ok, accion: despedir }] },
      hecho: { texto: T.hecho, opciones: [{ texto: T.repetir, accion: dar, ir: "empieza" }, { texto: T.luego, accion: despedir }] },
    };
    for (const p of pruebas) {
      nodos[`prueba-${p.clave}`] = {
        texto: `${es ? p.es : p.en} ${T.pregunta} ${es ? p.esAsk : p.enAsk}`,
        opciones: [
          ...(["pasa", "en_parte", "no_pasa"] as const).map((veredicto) => ({ texto: T[veredicto], accion: avanzar, qa: { prueba: p.clave, veredicto } })),
          { texto: T.omitir, accion: avanzar },
        ],
      };
    }
    misiones.push({ fichero: `misiones/${J.mision}.json`, texto: JSON.stringify(mision) });
    pnj.push({ fichero: `pnj/${J.id}.json`, texto: JSON.stringify({
      formato: "pnj@1", id: J.id, nombre: T.nombre, oficio: T.oficio, descripcion: T.descripcion, apariencia: { escala: 1 },
      posicion: puestos[J.id] ? { x: puestos[J.id].x, z: puestos[J.id].z } : { x: centro.x + J.cerca.x, z: centro.z + J.cerca.z }, giro: giroDePnj(puestos[J.id]?.giro ?? J.giro), radio: RADIO_JUEZ_M,
      dialogo: {
        entradas: [
          ...pruebas.map((p) => ({ si: { mision: J.mision, estado: "activa", paso: p.clave }, nodo: `prueba-${p.clave}` })),
          { si: { mision: J.mision, estado: "hecha" }, nodo: "hecho" },
          { nodo: "oferta" },
        ],
        nodos,
      },
    }) });
  }
  return { misiones, pnj };
}

