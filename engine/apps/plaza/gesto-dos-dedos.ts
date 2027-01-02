// Two-finger builder gesture on a touched thing — pure screen arithmetic, no DOM (M22b-2 part 1).
// From where the two fingers were when the gesture began to where they are now it reads ONE of three things:
// turn (the fingers swing around each other), pinch (they spread or close) or lift (both slide up/down together).
// Nothing happens inside the grace radius; the first mode to leave it by the most wins and stays until the fingers lift.
import type { DosDedos } from "./seleccion-caja.ts";

export type ModoDedos = "giro" | "pinza" | "subida";
/** Grace radius (CSS px): until one reading travels this far, the fingers are only resting. */
export const GRACIA_PX = 12;
/** Metres of lift per screen pixel the fingers slide. */
export const M_POR_PX = 0.01;
/** The server's own limits for what the gesture writes (feature `objetos`: y in [-100, 500], scale in [0.05, 50]). */
export const Y_MIN = -100, Y_MAX = 500, ESCALA_MIN = 0.05, ESCALA_MAX = 50;
/** Fingers that start closer than this have no reliable angle or ratio. */
export const SEPARACION_MIN_PX = 24;

export type LecturaDedos = { modo: ModoDedos | null; giro: number; factor: number; subida: number };
const QUIETO: LecturaDedos = { modo: null, giro: 0, factor: 1, subida: 0 };

const envolver = (g: number) => ((((g + 180) % 360) + 360) % 360) - 180;
const dist = (d: DosDedos) => Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
const ang = (d: DosDedos) => Math.atan2(d.b.y - d.a.y, d.b.x - d.a.x);
const medioY = (d: DosDedos) => (d.a.y + d.b.y) / 2;

/** `fijo` is the mode already chosen for this gesture (null = still deciding). Returns null when the fingers started
 * too close (or any number is not finite). `giro` is degrees (clockwise on screen positive), `factor` a ratio of
 * distances (>1 = spread), `subida` metres (up the screen = positive). Only the chosen mode's field moves. */
export function leerDosDedos(inicio: DosDedos, ahora: DosDedos, fijo: ModoDedos | null): LecturaDedos | null {
  const d0 = dist(inicio), d1 = dist(ahora);
  if (!(d0 >= SEPARACION_MIN_PX) || !Number.isFinite(d1) || !Number.isFinite(medioY(ahora))) return null;
  const dAng = ang(ahora) - ang(inicio);
  const dTheta = Math.atan2(Math.sin(dAng), Math.cos(dAng)); // wrapped to [-π, π]
  const arco = (d0 / 2) * Math.abs(dTheta); // how far each finger travelled around the pair's centre
  const abre = Math.abs(d1 - d0);
  const sube = Math.abs(medioY(ahora) - medioY(inicio));
  let modo = fijo;
  if (!modo) {
    const m = Math.max(arco, abre, sube);
    if (m < GRACIA_PX) return QUIETO;
    modo = m === arco ? "giro" : m === abre ? "pinza" : "subida";
  }
  if (modo === "giro") return { ...QUIETO, modo, giro: envolver((dTheta * 180) / Math.PI) };
  if (modo === "pinza") return { ...QUIETO, modo, factor: Math.max(0.05, d1) / d0 };
  return { ...QUIETO, modo, subida: (medioY(inicio) - medioY(ahora)) * M_POR_PX };
}

/** The thing's transform after a reading: yaw down for clockwise fingers (seen from above the thing turns the same way),
 * scales multiplied within the server's limits, height within its limits, wire steps (0.1°, 0.01). */
export function aplicarDosDedos(antes: { ry: number; y: number; sx: number; sy: number; sz: number }, l: LecturaDedos): { ry: number; y: number; sx: number; sy: number; sz: number } {
  const e = (v: number) => Math.round(Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, v * l.factor)) * 100) / 100;
  return {
    ry: Math.round(envolver(antes.ry - l.giro) * 10) / 10,
    y: Math.round(Math.min(Y_MAX, Math.max(Y_MIN, antes.y + l.subida)) * 100) / 100,
    sx: e(antes.sx), sy: e(antes.sy), sz: e(antes.sz),
  };
}
