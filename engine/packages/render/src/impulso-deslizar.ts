// impulso-deslizar: how a dash LOOKS in time (pure, tested; the page only calls it). The simulation moves the body 6 m in one tick; drawn as it
// is, that is a blink (the body is here, then there) and the avatar never plays a gait. This file spreads the drawn body over the dash: it
// glides from where it was to where it is, eased in and out, over `duracionMs` (about a third of a second for 6 m), and the trail and the
// sound are timed on the same curve. ONLY THE PICTURE changes: the true position (the simulation's, the prediction's, what the server says)
// is never touched, the distance and the cooldown stay the simulation's, and nothing here is part of the state or the fingerprint.
// The avatar reads the drawn position like any other: a body gliding at ~17 m/s plays its fastest gait (the speed is below the teleport
// threshold of avatares-politica.ts), with no clip of its own and nothing added to the avatar code.
import { acotar, suave as curva } from "./mates.ts";

/** Where a body stands: metres, `y` = height of the feet. */
export type Pos = { x: number; y: number; z: number };
/** A dash as the page knows it: where the body was and where the simulation put it. */
export type Tramo = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };

/** The glide takes this many ms per metre of dash (6 m → 360 ms), never less than MIN_MS or more than MAX_MS. */
export const MS_POR_M = 60;
export const MIN_MS = 120;
export const MAX_MS = 420;
/** Others are drawn 150 ms in the past (the client's interpolation): their glide starts this long after the event arrives, between the
 * event and the moment their drawn body would otherwise jump. */
export const RETRASO_AJENO_MS = 100;
/** An unstarted or unfinished glide that never saw its jump is dropped after this long (a dash out of sight, a dropped snapshot). */
export const CADUCA_MS = 2500;


/** How long the drawn body takes for a dash of `m` metres. «Reduce motion» (`quieto`) = 0: the body is drawn at the end at once, as before. */
export const duracionMs = (m: number, quieto = false): number => (quieto || !(m > 0) ? 0 : Math.round(acotar(m * MS_POR_M, MIN_MS, MAX_MS)));

/** Ease in and out (smoothstep): 0 at u = 0, 1 at u = 1, slow at both ends. Its fastest point is 1.5 × the mean speed. */
export const suave = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : curva(u));

/** The inverse of `suave`: the u at which the eased progress is `k` (0..1). The trail uses it to leave each after-image when the body passes it. */
export const inversaSuave = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : 0.5 - Math.sin(Math.asin(1 - 2 * k) / 3));

/** The fastest the drawn body goes during a glide of `m` metres (m/s). It must stay under the avatars' teleport threshold (40 m/s). */
export const picoMs = (m: number, ms = duracionMs(m)): number => (ms > 0 ? (1.5 * m) / (ms / 1000) : 0);

export type Deslizamiento = { tramo: Tramo; desde: number; dur: number };

/**
 * The drawn position of a body that dashed. `real` is where it truly is (interpolated as always). Along the dash's heading the drawn body
 * is at `eased progress × length`, plus whatever the true body has gone beyond the dash's end (so walking on after it just carries on);
 * it never shows the body AHEAD of the true one on the way there (`min`), and it holds at the start until `desde` (so the others, whose
 * true body jumps a moment before their glide, do not blink). Across the heading (and in height, in proportion) it follows the true body.
 * Before `desde` the body is held at the start; at `desde + dur` the glide is over and `real` is returned as it is.
 */
export function desplazar(d: Deslizamiento, real: Pos, ahora: number): Pos {
  const { tramo: t } = d;
  const dx = t.x1 - t.x0, dz = t.z1 - t.z0, L = Math.hypot(dx, dz);
  if (L < 1e-6 || d.dur <= 0) return real;
  const u = (ahora - d.desde) / d.dur;
  if (u >= 1) return real;
  const e = suave(u), ux = dx / L, uz = dz / L;
  const rx = real.x - t.x0, rz = real.z - t.z0;
  const s = rx * ux + rz * uz;
  const sd = s >= L ? e * L + (s - L) : Math.min(s, e * L);
  const px = rx - ux * s, pz = rz - uz * s; // across the heading: the true body's
  const dy = t.y1 - t.y0;
  return { x: t.x0 + ux * sd + px, z: t.z0 + uz * sd + pz, y: real.y + dy * (acotar(sd / L, 0, 1) - acotar(s / L, 0, 1)) };
}

export type Clave = number | "yo";
export type Deslizador = {
  /** A dash of `clave` ("yo" = this page's own body): glide it. `retrasoMs` = wait this long before it starts. `quieto` = «reduce motion»: no glide. */
  poner(clave: Clave, t: Tramo, ahora: number, retrasoMs?: number, quieto?: boolean): void;
  /** Your own drawn body for this frame (the same object when nothing glides). */
  yo<P extends Pos>(real: P | null, ahora: number): P | Pos | null;
  /** The others' drawn bodies for this frame (the same array when nothing glides). */
  otros<P extends Pos & { id: number }>(lista: P[], ahora: number): P[];
  /** Is a glide alive (the page keeps drawing while it is)? */
  activo(): boolean;
};

export function crearDeslizador(): Deslizador {
  const vivos = new Map<Clave, Deslizamiento>();
  const limpiar = (ahora: number): void => { for (const [k, d] of vivos) if (ahora >= d.desde + d.dur || ahora - d.desde > CADUCA_MS) vivos.delete(k); };
  return {
    poner(clave, t, ahora, retrasoMs = 0, quieto = false) {
      const dur = duracionMs(Math.hypot(t.x1 - t.x0, t.z1 - t.z0), quieto);
      if (dur <= 0) { vivos.delete(clave); return; }
      vivos.set(clave, { tramo: t, desde: ahora + Math.max(0, retrasoMs), dur });
    },
    yo(real, ahora) {
      if (vivos.size === 0 || !real) return real;
      limpiar(ahora);
      const d = vivos.get("yo");
      return d ? { ...real, ...desplazar(d, real, ahora) } : real;
    },
    otros(lista, ahora) {
      if (vivos.size === 0) return lista;
      limpiar(ahora);
      if (vivos.size === 0) return lista;
      return lista.map((p) => { const d = vivos.get(p.id); return d ? { ...p, ...desplazar(d, p, ahora) } : p; });
    },
    activo: () => vivos.size > 0,
  };
}
