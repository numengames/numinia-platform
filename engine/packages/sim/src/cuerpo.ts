// cuerpo: one avatar from outside the step: where it appears, its movement state read and written, and its wire counters.
import { fx, fxClamp, rngNext } from "../../core/src/index.ts";
import { BOUND, MODO_PIE, MODO_VOLANDO, MODO_REPTANDO, MODO_NADANDO } from "./constantes.ts";
import type { SimState } from "./estado.ts";
import { groundHeight } from "./suelo.ts";
import { posturaDe } from "./postura.ts";

/** Where new avatars appear (metres): the square of half-side `radio` centred at (x, z). A vertical world (a tower)
 * declares it in its environment file (`aparicion` in entorno@1); none = the house square below. */
export type SpawnArea = { x: number; z: number; radio: number; /** optional height (m) people are put at; the instance applies it after `spawnAvatar` (no RNG draw, no fingerprint change) */ y?: number };
/** The house spawn area: a square of half-side 40 m around the origin (the same draws as before, so the reference
 * fingerprint stands). */
export const SPAWN_RADIO_M = 40;

/** Spawn an avatar at a seeded random spot of the spawn area, standing on the ground; the position comes from the
 * sim's own RNG (two draws, whatever the area, so a world with an area replays exactly like one without). */
export function spawnAvatar(s: SimState, owner: number, area?: SpawnArea | null): number {
  const id = s.world.spawn();
  s.world.add(s.av, id, { owner });
  const span = fx(2 * (area?.radio ?? SPAWN_RADIO_M)); // spawn inside a square 2 × radio wide (80 m by default)
  const cx = area ? fx(area.x) : 0, cz = area ? fx(area.z) : 0;
  s.tf.has[id] = 1;
  s.tf.cols.x[id] = fxClamp((((rngNext(s.rng) % span) - span / 2) | 0) + cx, -BOUND, BOUND);
  s.tf.cols.z[id] = fxClamp((((rngNext(s.rng) % span) - span / 2) | 0) + cz, -BOUND, BOUND);
  s.tf.cols.y[id] = groundHeight(s.tf.cols.x[id], s.tf.cols.z[id]);
  s.world.add(s.mo, id);
  return id;
}

/** J2: everything that decides where an avatar goes next. The server sends it whole to the avatar's owner,
 * so the client's prediction restarts from exactly the server's state. H2's `modo`/`cnt`/`ix`/`iz` (historias 2-4)
 * are NOT here (except `vuela`, below): they ride the wire only once the net package carries them; until then they live in `Motion` only and `getMotionExtra` below reads them for tests/instance. */
export type Body = { x: number; y: number; z: number; vy: number; air: number; buf: number; vuela?: number;
  /** sim 5: horizontal velocity, m/tick (Q16.16). Optional so a state written before it reads as standing still. */ vx?: number; vz?: number;
  /** sim 5: coyote ticks left. */ cy?: number;
  /** sim 10: dash cooldown, applied inputs left (rides in the packed movement counters of the snapshot). */ imp?: number;
  /** sim 12: jump pad cooldown, applied inputs left (rides in bits 8-13 of the packed movement counters). */ pad?: number;
  /** sim 13: MODO_REPTANDO or MODO_NADANDO while the body crawls or swims, absent otherwise (rides in bits 14-15 of the packed movement counters). */ postura?: number;
  /** sim 7: the push still alive (m/tick, Q16.16), carried by the snapshot only while it is not 0: without it the owner's prediction could not follow a dash. */ ix?: number; iz?: number };
/** `vuela` (H2 historia 4): 1 while the avatar's mode is MODO_VOLANDO. It rides the wire (SNAPSHOT flags bit 3) so the owner's
 * prediction flies when the server says so (no gravity, no rubber band); the other modes (frozen, seated) are not carried. */
export function getBody(s: SimState, e: number): Body {
  const postura = posturaDe(s, e);
  return { x: s.tf.cols.x[e], y: s.tf.cols.y[e], z: s.tf.cols.z[e], vy: s.mo.cols.vy[e], air: s.mo.cols.air[e], buf: s.mo.cols.buf[e], vuela: s.mo.cols.modo[e] === MODO_VOLANDO ? 1 : 0, vx: s.mo.cols.vx[e], vz: s.mo.cols.vz[e], cy: s.mo.cols.cy[e], imp: s.mo.cols.imp[e], ix: s.mo.cols.ix[e], iz: s.mo.cols.iz[e], ...(s.mo.cols.pad[e] ? { pad: s.mo.cols.pad[e] } : {}), ...(postura ? { postura } : {}) };
}
export function setBody(s: SimState, e: number, b: Body): void {
  s.tf.cols.x[e] = b.x; s.tf.cols.y[e] = b.y; s.tf.cols.z[e] = b.z;
  s.mo.cols.vy[e] = b.vy; s.mo.cols.air[e] = b.air; s.mo.cols.buf[e] = b.buf;
  s.mo.cols.vx[e] = b.vx ?? 0; s.mo.cols.vz[e] = b.vz ?? 0; s.mo.cols.cy[e] = b.cy ?? 0; s.mo.cols.imp[e] = b.imp ?? 0; s.mo.cols.pad[e] = b.pad ?? 0; s.mo.cols.ix[e] = b.ix ?? 0; s.mo.cols.iz[e] = b.iz ?? 0;
  if (b.vuela !== undefined) { // only flying is carried: it never touches a frozen or seated mode
    const MODO = s.mo.cols.modo;
    if (b.vuela) MODO[e] = MODO_VOLANDO; else if (MODO[e] === MODO_VOLANDO) MODO[e] = MODO_PIE;
  }
  const MODO = s.mo.cols.modo; // like flying, it never touches a frozen or seated mode
  if (b.postura) { if (MODO[e] === MODO_PIE || MODO[e] === MODO_REPTANDO || MODO[e] === MODO_NADANDO) MODO[e] = b.postura; }
  else if (MODO[e] === MODO_REPTANDO || MODO[e] === MODO_NADANDO) MODO[e] = MODO_PIE;
}
export const sameBody = (a: Body, b: Body): boolean =>
  a.x === b.x && a.y === b.y && a.z === b.z && a.vy === b.vy && a.air === b.air && a.buf === b.buf && (a.vuela ?? 0) === (b.vuela ?? 0)
  && (a.vx ?? 0) === (b.vx ?? 0) && (a.vz ?? 0) === (b.vz ?? 0) && (a.cy ?? 0) === (b.cy ?? 0) && (a.imp ?? 0) === (b.imp ?? 0) && (a.pad ?? 0) === (b.pad ?? 0) && (a.postura ?? 0) === (b.postura ?? 0) && (a.ix ?? 0) === (b.ix ?? 0) && (a.iz ?? 0) === (b.iz ?? 0);
/** sim 5: the own movement counters packed in 16 bits for the wire, and back: coyote ticks in bits 0-1; sim 10: the dash cooldown in bits 2-7
 * (an older page reads only the low two bits, so it still decodes the message); sim 12: the jump pad cooldown in bits 8-13; sim 13: the posture in bits 14-15 (1 crawling, 2 swimming). */
export function packMov(s: SimState, e: number): number { return (s.mo.cols.cy[e] & 3) | ((s.mo.cols.imp[e] & 63) << 2) | ((s.mo.cols.pad[e] & 63) << 8) | (codigoPostura(posturaDe(s, e)) << 14); }
/** The posture in two bits, for the wire, and back. */
export const codigoPostura = (p: number): number => (p === MODO_REPTANDO ? 1 : p === MODO_NADANDO ? 2 : 0);
export const posturaDeCodigo = (c: number): number => (c === 1 ? MODO_REPTANDO : c === 2 ? MODO_NADANDO : 0);
export function unpackMov(w: number): Partial<Body> { const b: Partial<Body> = { cy: w & 3, imp: (w >> 2) & 63 }; const pad = (w >> 8) & 63, postura = posturaDeCodigo((w >> 14) & 3); if (pad) b.pad = pad; if (postura) b.postura = postura; return b; } // the pad cooldown and the posture, only when there is one
/** H2 historias 2-4: the extra motion state an order can set, read for tests and the instance (not yet on the
 * wire; `modo` is one of MODO_*). */
export type MotionExtra = { modo: number; cnt: number; ix: number; iz: number };
export function getMotionExtra(s: SimState, e: number): MotionExtra {
  return { modo: s.mo.cols.modo[e], cnt: s.mo.cols.cnt[e], ix: s.mo.cols.ix[e], iz: s.mo.cols.iz[e] };
}
