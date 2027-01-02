// huella: the canonical bytes of the whole state and its fingerprint.
import { fnv1a } from "../../core/src/index.ts";
import type { SimState } from "./estado.ts";

/** Canonical bytes of the whole state: tick, rng, every column of every live entity and, only for entities with
 * some H2 or sim 5 state (`modo`, an impulse or a horizontal velocity: all 0 for a body standing still with no order ever
 * given), a tail `[id, modo, cnt, ix, iz, vx, vz, cy]` per such entity: a world of avatars that never moved gives the same
 * bytes as a plain record, and a run is bit-for-bit repeatable either way. */
export function snapshot(s: SimState): Uint8Array {
  const ids = s.world.query();
  const PER = 9, PER_EXTRA = 8;
  const MODO = s.mo.cols.modo, CNT = s.mo.cols.cnt, IX = s.mo.cols.ix, IZ = s.mo.cols.iz, VX = s.mo.cols.vx, VZ = s.mo.cols.vz, CY = s.mo.cols.cy;
  const extra = ids.filter((id) => MODO[id] !== 0 || IX[id] !== 0 || IZ[id] !== 0 || VX[id] !== 0 || VZ[id] !== 0 || CY[id] !== 0);
  const IMP = s.mo.cols.imp, enfria = ids.filter((id) => IMP[id] !== 0); // sim 10: a second tail [id, imp], only for a body cooling down: with no dash ever made the bytes are what they were
  const PAD = s.mo.cols.pad, sobre = ids.filter((id) => PAD[id] !== 0); // sim 12: a third tail [id, pad], only for a body cooling down from a pad: with no pad ever stepped on the bytes are what they were
  const TRAS = s.mo.cols.tras, helados = ids.filter((id) => TRAS[id] !== 0); // sim 13: a fourth tail [id, tras], only for a body frozen while crawling or swimming
  const buf = new Int32Array(2 + ids.length * PER + extra.length * PER_EXTRA + enfria.length * 2 + sobre.length * 2 + helados.length * 2);
  buf[0] = s.tick; buf[1] = s.rng[0] | 0;
  let o = 2;
  for (const id of ids) {
    buf[o++] = id;
    buf[o++] = s.world.generation[id];
    buf[o++] = s.av.has[id] ? s.av.cols.owner[id] : -1;
    buf[o++] = s.tf.cols.x[id];
    buf[o++] = s.tf.cols.z[id];
    buf[o++] = s.tf.cols.y[id];   // J2
    buf[o++] = s.mo.cols.vy[id];  // J2
    buf[o++] = s.mo.cols.air[id]; // J2
    buf[o++] = s.mo.cols.buf[id]; // J2
  }
  for (const id of extra) {
    buf[o++] = id; buf[o++] = MODO[id]; buf[o++] = CNT[id]; buf[o++] = IX[id]; buf[o++] = IZ[id]; buf[o++] = VX[id]; buf[o++] = VZ[id]; buf[o++] = CY[id];
  }
  for (const id of enfria) { buf[o++] = id; buf[o++] = IMP[id]; }
  for (const id of sobre) { buf[o++] = id; buf[o++] = PAD[id]; }
  for (const id of helados) { buf[o++] = id; buf[o++] = TRAS[id]; }
  return new Uint8Array(buf.buffer);
}

/** The state fingerprint for this tick. A desync names the tick where it started. */
export const stateHash = (s: SimState): number => fnv1a(snapshot(s));
