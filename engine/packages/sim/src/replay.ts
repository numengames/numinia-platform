// replay: a recording (seed and per-tick inputs) run again, and the reference recording the fingerprint is pinned on.
import { rngNext, fnv1a } from "../../core/src/index.ts";
import { INPUT_STRIDE, NO_ORDERS, BTN_JUMP, BTN_RUN } from "./constantes.ts";
import { createSim } from "./estado.ts";
import { spawnAvatar } from "./cuerpo.ts";
import { step } from "./paso.ts";
import { stateHash } from "./huella.ts";

// ---- Replay: initial seed + per-tick inputs reproduces the run exactly ----
export type Recording = { seed: number; capacity: number; spawns: number[]; ticks: Int32Array[];
  /** D-045: the orders of each tick (same index as `ticks`; none or empty = no order that tick). */
  orders?: (Int32Array | undefined)[] };

export function replay(r: Recording): number[] {
  const s = createSim(r.capacity, r.seed);
  for (const owner of r.spawns) spawnAvatar(s, owner);
  const hashes: number[] = [];
  r.ticks.forEach((inputs, t) => { step(s, inputs, r.orders?.[t] ?? NO_ORDERS); hashes.push(stateHash(s)); });
  return hashes;
}

// ---- Reference run: the same recording replayed in the browser and in Node must give the same
// fingerprint (the hash of all 10,000 per-tick hashes). Little-endian byte order is assumed; every
// target platform (x86-64, ARM64 phones and headsets) is little-endian.
export const REFERENCE = { seed: 1234, ticks: 10000, n: 20 };

export function referenceRecording(seed: number, ticks: number, n: number): Recording {
  const r = new Uint32Array([(seed ^ 0xabcdef) >>> 0]);
  const rec: Recording = { seed, capacity: n + 1, spawns: Array.from({ length: n }, (_, i) => i), ticks: [] };
  for (let t = 0; t < ticks; t++) {
    const inp = new Int32Array(n * INPUT_STRIDE);
    for (let e = 0; e < n; e++) {
      const o = e * INPUT_STRIDE;
      inp[o] = e; inp[o + 1] = (rngNext(r) % 255) - 127; inp[o + 2] = (rngNext(r) % 255) - 127;
      const b = rngNext(r); // J2: a jump press 1 tick in 16 (so double jumps and buffered presses happen), running half the time
      inp[o + 3] = ((b & 15) === 0 ? BTN_JUMP : 0) | ((b >>> 4) & 1 ? BTN_RUN : 0);
    }
    rec.ticks.push(inp);
  }
  return rec;
}

export const replayFingerprint = (r: Recording): number => fnv1a(new Uint8Array(new Uint32Array(replay(r)).buffer));
