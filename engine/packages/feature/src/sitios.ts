// sitios: where each screen of the interface sits, in three layers (2026-12-09). Pure and tested in Node; shared by the page
// (apps/plaza), the headset panels (through apps/plaza/xr.ts) and the world's piece (features/interfaz-mundo), which is why it lives here.
//
//   1. the default spot      the engine's own (the frames table, a panel centred, a box beside whoever talks to you)
//   2. the world's spot      the world's owner fixes it for everyone in their world: entorno/interfaz.json, inside the world's folder and zip
//   3. the player's spot     each person drags a screen and «Edit interface» keeps it on their device; it wins over the other two
//
// `componer` picks the top layer that says something; «Reset» removes the player's layer, so the world's spot comes back, and the
// world's «Remove» brings the engine's back. Nothing here throws: what does not read is dropped with the path that failed.
//
//   leerInterfaz(raw)            unknown JSON → Result<InterfazMundo> (the file and the message the server sends)
//   interfazVacia()              a layer that says nothing
//   componer(defecto, mundo?, jugador?)
//   aPixeles(sitio, caja, vista)  a panel's spot (fractions of the free room) → its top-left corner in px
//   aFraccion(x, y, caja, vista)  the other way, after a drag
import type { Issue, Result } from "../../core/src/index.ts";

export const ESQUEMA_INTERFAZ = "numinia-engine/interfaz-mundo@1";

/** A floating panel's spot as a fraction of the room left around it: 0 = against the left/top edge, 1 = the right/bottom, .5 = centred.
 *  A fraction, not pixels, so one spot means the same on a 1280 and a 2560 screen. */
export type SitioPanel = { fx: number; fy: number };
/** A headset panel's spot, measured from the body (the rig), never the head: how far in front (m), its height over the floor (m) and how far
 *  it turns round the body (radians, + = to the left). */
export type SitioVR = { dist: number; alto: number; giro: number };
/** One layer of the interface: frames of the HUD moved by an offset (px, like disposicion.ts), frames hidden, panels and headset panels. */
export type InterfazMundo = {
  marcos: Record<string, [number, number]>;
  ocultos: string[];
  paneles: Record<string, SitioPanel>;
  vr: Record<string, SitioVR>;
};

export const ID_SITIO = /^[a-z0-9][a-z0-9_.-]{0,40}$/; // a frame or panel id: «hud.misiones», «gente», «dialogo», «menu»
export const MAX_SITIOS = 64;                          // per kind; a world needs a dozen
export const DESPLAZAMIENTO_MAX = 4000;                // px, the same limit as disposicion.ts
export const VR_DIST = [0.4, 3] as const, VR_ALTO = [0.3, 2.6] as const, VR_GIRO = Math.PI;

export const interfazVacia = (): InterfazMundo => ({ marcos: {}, ocultos: [], paneles: {}, vr: {} });
export const interfazSinNada = (i: InterfazMundo): boolean =>
  !Object.keys(i.marcos).length && !i.ocultos.length && !Object.keys(i.paneles).length && !Object.keys(i.vr).length;

const finito = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const entre = (v: unknown, lo: number, hi: number): v is number => finito(v) && v >= lo && v <= hi;
const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

// Reads every entry on its own: `out` only ever holds the ones that read, `issues` says what was dropped and how to fix it.
function leer(raw: unknown): { out: InterfazMundo; issues: Issue[] } {
  const issues: Issue[] = [];
  const out = interfazVacia();
  if (!objeto(raw)) return { out, issues: [{ path: "", message: "expected an object like {\"marcos\":{},\"ocultos\":[],\"paneles\":{},\"vr\":{}}" }] };
  if (raw.schema !== undefined && raw.schema !== ESQUEMA_INTERFAZ) issues.push({ path: "schema", message: `expected "${ESQUEMA_INTERFAZ}" or no schema` });
  const cada = (clave: string, fn: (id: string, v: unknown, path: string) => void): void => {
    const o = raw[clave];
    if (o === undefined) return;
    if (!objeto(o)) { issues.push({ path: clave, message: "expected an object keyed by id" }); return; }
    const ids = Object.keys(o);
    if (ids.length > MAX_SITIOS) issues.push({ path: clave, message: `at most ${MAX_SITIOS} entries; drop the ones you do not need` });
    for (const id of ids.slice(0, MAX_SITIOS)) {
      if (!ID_SITIO.test(id)) { issues.push({ path: `${clave}.${id}`, message: "an id is lowercase letters, digits, «.», «_» or «-» (1-41)" }); continue; }
      fn(id, o[id], `${clave}.${id}`);
    }
  };
  cada("marcos", (id, v, path) => {
    if (Array.isArray(v) && v.length === 2 && entre(v[0], -DESPLAZAMIENTO_MAX, DESPLAZAMIENTO_MAX) && entre(v[1], -DESPLAZAMIENTO_MAX, DESPLAZAMIENTO_MAX)) out.marcos[id] = [Math.round(v[0]), Math.round(v[1])];
    else issues.push({ path, message: `expected [dx, dy] in px, each between -${DESPLAZAMIENTO_MAX} and ${DESPLAZAMIENTO_MAX}` });
  });
  if (raw.ocultos !== undefined) {
    if (!Array.isArray(raw.ocultos)) issues.push({ path: "ocultos", message: "expected a list of frame ids" });
    else for (const [n, id] of raw.ocultos.slice(0, MAX_SITIOS).entries()) {
      if (typeof id === "string" && ID_SITIO.test(id)) { if (!out.ocultos.includes(id)) out.ocultos.push(id); }
      else issues.push({ path: `ocultos.${n}`, message: "a frame id: lowercase letters, digits, «.», «_» or «-»" });
    }
  }
  cada("paneles", (id, v, path) => {
    if (objeto(v) && entre(v.fx, 0, 1) && entre(v.fy, 0, 1)) out.paneles[id] = { fx: v.fx, fy: v.fy };
    else issues.push({ path, message: "expected {\"fx\": 0..1, \"fy\": 0..1} (0 = left/top edge, .5 = centred, 1 = right/bottom)" });
  });
  cada("vr", (id, v, path) => {
    if (objeto(v) && entre(v.dist, VR_DIST[0], VR_DIST[1]) && entre(v.alto, VR_ALTO[0], VR_ALTO[1]) && entre(v.giro, -VR_GIRO, VR_GIRO)) out.vr[id] = { dist: v.dist, alto: v.alto, giro: v.giro };
    else issues.push({ path, message: `expected {"dist": ${VR_DIST[0]}..${VR_DIST[1]} m, "alto": ${VR_ALTO[0]}..${VR_ALTO[1]} m, "giro": -π..π rad}` });
  });
  return { out, issues };
}

/** Reads a layer (the file, the message the server sends). Unknown ids, bad numbers or too many entries are issues with their path. */
export function leerInterfaz(raw: unknown): Result<InterfazMundo> {
  const { out, issues } = leer(raw);
  return issues.length ? { ok: false, issues } : { ok: true, value: out };
}

/** The same layer keeping only what reads (a page must still start when one entry of the world's file is wrong). */
export const leerInterfazTolerante = (raw: unknown): InterfazMundo => leer(raw).out;



/** The spot in effect: the player's, else the world's, else the engine's. `undefined` = that layer says nothing for this screen. */
export const componer = <T>(defecto: T, mundo?: T, jugador?: T): T => jugador ?? mundo ?? defecto;

/** A panel's top-left corner for a spot; a panel bigger than the window sits at 0 on that axis. */
export function aPixeles(s: SitioPanel, caja: { w: number; h: number }, vista: { w: number; h: number }): { x: number; y: number } {
  return { x: Math.round(Math.max(0, vista.w - caja.w) * s.fx), y: Math.round(Math.max(0, vista.h - caja.h) * s.fy) };
}

/** A panel's spot from where it was dropped (clamped to 0..1; an axis with no room left is centred). */
export function aFraccion(x: number, y: number, caja: { w: number; h: number }, vista: { w: number; h: number }): SitioPanel {
  const f = (p: number, libre: number): number => (libre <= 0 ? 0.5 : Math.round(Math.min(1, Math.max(0, p / libre)) * 1000) / 1000);
  return { fx: f(x, vista.w - caja.w), fy: f(y, vista.h - caja.h) };
}
