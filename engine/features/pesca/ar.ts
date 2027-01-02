// pesca in AR (PES2) — the pure part: where the pond goes on the real floor, how the server's private pond is named and
// reached, and the one line the AR view shows. No engine, no DOM, no three (test/pesca-ar.test.ts).
//
// The idea in one paragraph. In immersive AR the room shows through and the page's world is hidden, so the person
// cannot walk to a pond of the world. Instead the SERVER gives that person a private pond («ar-<entity>») at the
// person's own place in the world (so every rule that needs «near the water» holds) and tells nobody else about it:
// its cast and catch events go to that person only. The AR view draws a pond disc where the person tapped on the real
// floor; casts, bites, fights and catches are the usual ones, decided by the server. Off by default: a world turns it on
// with `"ar": true` in its pesca.json.

import { instruccion } from "./instrucciones.ts";

/** Every private AR pond has an id «ar-<entity>»; a world's own spot may not use that shape (the server skips it). */
export const PREFIJO_AR = "ar-";
/** The pond drawn on the real floor: its radius (m). «A few metres wide»: 3.2 m across. */
export const RADIO_AR_M = 1.6;
/** The private pond's radius on the server (m): the cast needs the person within this plus the usual slack. */
export const RADIO_SERVIDOR_AR_M = 3;
/** How much farther than the radius the person may be before the cast is lost (m). */
export const HOLGURA_AR_M = 2;
/** The steepest slope still read as a floor (the y axis of the hit pose against the vertical: cos). */
export const SUELO_MIN_NORMAL_Y = 0.8;
/** No hit-test on this device: the pond goes this far in front of the eyes (m) and this far below them. */
export const DELANTE_SIN_HIT_M = 2.6, DEBAJO_SIN_HIT_M = 1.4;
/** The pond's NEAR edge is at least this far from the person (m): a pond under your feet is not a place to fish from (headset QA 2026-12-15:
 *  «demasiado cerca, un poquito más delante»). A hit closer than `radio` + this is pushed out along the line from the person. */
export const HUECO_DELANTE_M = 0.9;
/** A surface less than this far below the eyes is a wall's edge or a ceiling, not the floor or a table (m). */
export const DEBAJO_MIN_M = 0.4;

export const idAR = (entidad: number): string => `${PREFIJO_AR}${Math.trunc(entidad)}`;
export const esAR = (id: string): boolean => /^ar-\d{1,6}$/.test(id);

export type Pto = { x: number; z: number };
/** Is the person still near their private pond? (`radio` of the site, metres.) Pure. */
export function cercaAR(sitio: Pto & { radio?: number }, pos: Pto, holgura: number = HOLGURA_AR_M): boolean {
  return Math.hypot(sitio.x - pos.x, sitio.z - pos.z) <= (sitio.radio ?? RADIO_SERVIDOR_AR_M) + holgura;
}

export type Posa = { x: number; y: number; z: number };
export type ResultadoPosa = { ok: true; posa: Posa } | { ok: false; why: string };

/**
 * Where the pond goes. `hit` is the 4×4 pose (column-major, 16 numbers) of the surface under the gaze, or null; `ojo` the eye
 * position in the same space; `dir` the way the person looks (flat, need not be unit); `sinHitTest` the device has no hit-test (some
 * headsets): the pond then goes in front of the person at floor height. Pure; the words are tx-ready pairs [en, es].
 */
export function posaEstanque(hit: ArrayLike<number> | null, ojo: Posa, dir: Pto, sinHitTest: boolean, radio: number = RADIO_AR_M): ResultadoPosa {
  if (hit && hit.length >= 16) {
    const nx = Number(hit[5]), x = Number(hit[12]), y = Number(hit[13]), z = Number(hit[14]);
    if (![nx, x, y, z].every(Number.isFinite)) return { ok: false, why: "no-superficie" };
    if (nx < SUELO_MIN_NORMAL_Y) return { ok: false, why: "no-suelo" };
    if (ojo.y - y < DEBAJO_MIN_M) return { ok: false, why: "no-suelo" };
    return { ok: true, posa: alejar({ x, y, z }, ojo, dir, radio) };
  }
  if (!sinHitTest) return { ok: false, why: "no-superficie" };
  const l = Math.hypot(dir.x, dir.z) || 1;
  const fx = Math.hypot(dir.x, dir.z) < 1e-6 ? 0 : dir.x / l, fz = Math.hypot(dir.x, dir.z) < 1e-6 ? -1 : dir.z / l;
  const lejos = Math.max(DELANTE_SIN_HIT_M, radio + HUECO_DELANTE_M);
  return { ok: true, posa: { x: ojo.x + fx * lejos, y: ojo.y - DEBAJO_SIN_HIT_M, z: ojo.z + fz * lejos } };
}

/** Keep the pond's near edge `HUECO_DELANTE_M` away from the person: a centre closer than `radio` + that goes out along the line from the
 *  person (straight ahead if the person stands on it). The height is the surface's own. Pure. */
export function alejar(p: Posa, ojo: Posa, dir: Pto, radio: number = RADIO_AR_M): Posa {
  const min = radio + HUECO_DELANTE_M, dx = p.x - ojo.x, dz = p.z - ojo.z, l = Math.hypot(dx, dz);
  if (l >= min) return p;
  if (l > 1e-3) return { x: ojo.x + (dx / l) * min, y: p.y, z: ojo.z + (dz / l) * min };
  const dl = Math.hypot(dir.x, dir.z), fx = dl < 1e-6 ? 0 : dir.x / dl, fz = dl < 1e-6 ? -1 : dir.z / dl;
  return { x: ojo.x + fx * min, y: p.y, z: ojo.z + fz * min };
}

/** Where the float rests on the pond: a little toward the person from the pond's centre, so it is near and clear. Pure. */
export function puntoFlotador(centro: Posa, ojo: Posa, radio: number = RADIO_AR_M): Posa {
  const dx = ojo.x - centro.x, dz = ojo.z - centro.z, l = Math.hypot(dx, dz);
  if (l < 1e-6) return { x: centro.x, y: centro.y, z: centro.z };
  const k = Math.min(0.35 * radio, l * 0.5) / l;
  return { x: centro.x + dx * k, y: centro.y, z: centro.z + dz * k };
}

/** What a press of the trigger (or a tap) does, from the phase. Pure: the view and the tests share it. */
export type Fase = "nada" | "espera" | "mordisqueo" | "picada" | "pelea";
export type Orden = "lanzar" | "recoger" | "nada";
export function ordenDePulsar(fase: Fase): Orden { return fase === "nada" ? "lanzar" : fase === "picada" || fase === "pelea" ? "recoger" : "nada"; }

/** The AR line (the pond's little card: a headset has no page). In the active language `en` or `es`; unknown = English. */
const LINEAS: Record<string, Record<string, string>> = {
  en: { buscar: "Look at the floor: a ring shows where the pond goes", no_suelo: "That is not the floor: look down at it", colocar: "Pull the trigger (or tap) to put the pond here", sinpesca: "Fishing is not available right now", salir: "Touch «Back to the table» to leave" },
  es: { buscar: "Mira al suelo: un aro enseña dónde irá el estanque", no_suelo: "Eso no es el suelo: mira hacia abajo", colocar: "Aprieta el gatillo (o toca) para poner aquí el estanque", sinpesca: "Ahora no se puede pescar", salir: "Toca «Volver a la mesa» para salir" },
};
export type EntradaLinea = { colocado: boolean; fase: Fase; tension: number; arrancada: "no" | "aviso" | "si"; capturado?: boolean; porqueNo?: string; apagada?: boolean };
export function lineaAR(e: EntradaLinea, idioma: string = "es"): string {
  const T = LINEAS[idioma] ?? LINEAS.en;
  if (e.apagada) return T.sinpesca;
  if (!e.colocado) return e.porqueNo === "no-suelo" ? T.no_suelo : e.porqueNo === "listo" ? T.colocar : T.buscar;
  // once the pond is down the line is the VR one, word for word: the rod, the cast and the reel are the same in both modes (instrucciones.ts)
  const t = instruccion({ fase: e.fase, tension: e.tension, arrancada: e.arrancada, capturado: e.capturado }, idioma);
  // at rest, say how to leave: the button floating by your hand (ar-mesa-volver.ts), touched with a finger or pressed with a ray
  return e.fase === "nada" ? `${t} · ${idioma === "es" ? T.salir : (LINEAS.en.salir)}` : t;
}
