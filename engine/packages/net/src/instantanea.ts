// net: what each viewer is sent: position quantization, area of interest (who) and the SNAPSHOT message (how).
import { FX_ONE } from "../../core/src/index.ts";
import { MODO_VOLANDO, MODO_QUIETO, MODO_SENTADO, packMov, unpackMov, posturaDe, codigoPostura, posturaDeCodigo } from "../../sim/src/index.ts";
import type { Body, SimState } from "../../sim/src/index.ts";
import { MSG } from "./index.ts";

// ---------- quantization for OTHER entities: 1/64 m, 16 bits per axis ----------
// The 16 bits wrap every 1,024 m. Inside [-512, 512) `dequantPos` reads them as they are; anywhere in the world (N1:
// ±2000 m) `unwrapPos` reads them next to a reference the page knows exactly — its own position, sent at full
// precision — which gives the same bits as long as the other is less than 512 m away (the area of interest sends
// nobody farther than ~72 m). Same bytes on the wire as before: a world inside ±512 m decodes exactly as it did.
export const POS_BITS = 16;
const Q = FX_ONE / 64;
export const quantPos = (v: number): number => (Math.floor(v / Q) + 32768) & 0xffff;
export const dequantPos = (q: number): number => (q - 32768) * Q;
/** The position (Q16.16) whose 16 quantized bits are `q` and that lies within 512 m of `ref` (Q16.16). */
export const unwrapPos = (q: number, ref: number): number => {
  const r = Math.floor(ref / Q);
  return (r + ((((q - ((r + 32768) & 0xffff)) & 0xffff) << 16) >> 16)) * Q;
};
export const ID_BITS = 16;
export const ENTITY_BITS = ID_BITS + 2 * POS_BITS; // 48 bits = 6 bytes per visible entity at ground level; one above the ground adds y: 64 bits = 8 bytes (J2)

// ---------- area of interest: flat grid of 8 m cells + rings + accumulated priority + top-k ----------
// Runs on the server only and decides WHAT is sent, never game state, so floats are allowed here.
// Each viewer looks at rings of cells around it until it has enough candidates (or reaches the view
// radius), so a dense crowd costs ~CAND_MIN candidates per viewer, not everyone.
export type Viewer = { entity: number; priority: Float32Array | Float64Array; umbral?: number }; // priority per entity id;
// umbral (E8): the k-th best priority the last time, a guess for the next selection's first pivot. It only decides the
// ORDER of the work, never who is chosen: a viewer without it (tests, a fresh connection) gets the same people.
export const CELL_M = 8;
export const CELL = CELL_M * FX_ONE;
export const GRID_SIDE = 128;  // 128 cells x 8 m = 1,024 m, wrapped (N1): x and x + 1,024 m share a cell, and the
                               // viewer skips the far copy (ALIAS), so the grid's size never limits the world's
export const CAND_MIN = 150;   // stop widening once this many candidates are in hand
export const RING_MAX = 8;     // view radius: 8 rings x 8 m = 64 m
const cellOf = (v: number): number => Math.floor(v / CELL) & (GRID_SIDE - 1); // GRID_SIDE is a power of two
/** Farther than this on one axis = a copy from another lap of the wrapped grid (real candidates are ≤ ~72 m away). */
const ALIAS = (GRID_SIDE * CELL) / 2;

export type Grid = { start: Int32Array; items: Int32Array };

/** Bucket every avatar into its cell (counting sort: O(entities + cells)); ascending id inside a cell. */
export function buildGrid(s: SimState): Grid {
  const X = s.tf.cols.x, Z = s.tf.cols.z;
  const ids = s.world.query(s.tf);
  const ncell = GRID_SIDE * GRID_SIDE;
  const start = new Int32Array(ncell + 1);
  const cellIds = new Int32Array(ids.length);
  for (let i = 0; i < ids.length; i++) { const c = cellOf(X[ids[i]]) * GRID_SIDE + cellOf(Z[ids[i]]); cellIds[i] = c; start[c + 1]++; }
  for (let c = 0; c < ncell; c++) start[c + 1] += start[c];
  const cursor = start.slice(0, ncell);
  const items = new Int32Array(ids.length);
  for (let i = 0; i < ids.length; i++) items[cursor[cellIds[i]]++] = ids[i];
  return { start, items };
}

let cand = new Int32Array(1024);
let prio = new Float64Array(1024);

/** Pick at most k entities for this viewer: nearest rings only, highest accumulated priority.
 * E1: one pass per cell does the filter and the priority (no closure per call, locals instead of property loads);
 * same candidates, same additions in the same float widths, same top k: the chosen list is identical. */
export function selectVisible(s: SimState, grid: Grid, v: Viewer, k: number, ringMax = RING_MAX): number[] {
  const X = s.tf.cols.x, Z = s.tf.cols.z;
  const self = v.entity, vx = X[self], vz = Z[self], pr = v.priority;
  const start = grid.start, items = grid.items;
  const cx = cellOf(vx), cz = cellOf(vz), M = GRID_SIDE - 1;
  let n = 0;
  for (let r = 0; r <= ringMax && n < CAND_MIN; r++) {
    // ring r: the two full columns gx = cx ± r, and the two cells gz = cz ± r of every column between (r = 0: one cell)
    for (let gx = cx - r; gx <= cx + r; gx++) {
      const edge = r === 0 || gx === cx - r || gx === cx + r, stepZ = edge ? 1 : 2 * r, row = (gx & M) * GRID_SIDE;
      for (let gz = cz - r; gz <= cz + r; gz += stepZ) {
        const c = row + (gz & M), from = start[c], end = start[c + 1];
        if (n + (end - from) > cand.length) { const m = Math.max(cand.length * 2, n + end - from); const a = new Int32Array(m); a.set(cand); cand = a; const p = new Float64Array(m); p.set(prio); prio = p; }
        for (let i = from; i < end; i++) {
          const id = items[i], xi = X[id], zi = Z[id];
          if (id === self || !(Math.abs(xi - vx) < ALIAS && Math.abs(zi - vz) < ALIAS)) continue;
          const dx = (xi - vx) / FX_ONE, dz = (zi - vz) / FX_ONE;
          const p = pr[id] + 1 / (1 + (dx * dx + dz * dz) * 0.01); // closer accumulates faster
          pr[id] = p; cand[n] = id; prio[n++] = p; // prio keeps the unrounded sum, as `prio[i] = (pr[id] += …)` did
        }
      }
    }
  }
  if (n > k) selectK(n, k, v);
  const m = Math.min(n, k);
  for (let i = 0; i < m; i++) pr[cand[i]] = 0; // sent: back of the queue
  return ordenaIds(m, pr.length);
}

/** The k best of cand/prio to the front (in no particular order), under the total order "higher priority, then lower
 * id": one fixed set, so how it is found never changes what is sent. E1 kept a heap of the k best; with k/n ≈ 1/5
 * (50 of ~235 in a dense plaza) most candidates beat the heap's top and sift it, which cost more than the scan itself.
 * E8: quickselect whose first pivot is the viewer's threshold of the previous send (`v.umbral`, 95 % of the k-th best):
 * the crowd changes little between sends, so one pass leaves about k candidates above the guess and the exact finish
 * works on a handful. A missing or stale guess only costs time (a full quickselect), never a different pick. */
function selectK(n: number, k: number, v: Viewer): void {
  const C = cand, P = prio, th = v.umbral ?? 0;
  let st = 0;
  for (let i = 0; i < n; i++) if (P[i] >= th) { const t = P[i]; P[i] = P[st]; P[st] = t; const u = C[i]; C[i] = C[st]; C[st] = u; st++; }
  if (st > k) quickselect(0, st - 1, k);     // too many above the guess: finish among them
  else if (st < k) quickselect(st, n - 1, k); // too few: the rest come from below the guess
  let worst = P[0];
  for (let i = 1; i < k; i++) if (P[i] < worst) worst = P[i];
  v.umbral = worst * 0.95; // a little under the k-th: next time the first pass should keep ≥ k (p10 ≈ k in the bench)
}

/** "a ranks before b": higher priority, or the same priority and a lower id. */
const antes = (pa: number, ca: number, pb: number, cb: number): boolean => pa > pb || (pa === pb && ca < cb);

/** Quickselect over cand/prio[lo..hi] so that positions [0, k) of the whole arrays hold the k best (k is absolute:
 * everything before `lo` is already known to be among them, everything after `hi` known not to be). Median of three as
 * pivot, Lomuto partition; the loop ends when the pivot lands on k-1 or k, or the range is one element. */
function quickselect(lo: number, hi: number, k: number): void {
  const C = cand, P = prio;
  while (hi > lo) {
    const mid = (lo + hi) >> 1;
    if (antes(P[mid], C[mid], P[lo], C[lo])) { const t = P[lo]; P[lo] = P[mid]; P[mid] = t; const u = C[lo]; C[lo] = C[mid]; C[mid] = u; }
    if (antes(P[hi], C[hi], P[lo], C[lo])) { const t = P[lo]; P[lo] = P[hi]; P[hi] = t; const u = C[lo]; C[lo] = C[hi]; C[hi] = u; }
    if (antes(P[hi], C[hi], P[mid], C[mid])) { const t = P[mid]; P[mid] = P[hi]; P[hi] = t; const u = C[mid]; C[mid] = C[hi]; C[hi] = u; }
    const pp = P[mid], pc = C[mid]; // the median, parked at hi while the rest is partitioned
    { const t = P[mid]; P[mid] = P[hi]; P[hi] = t; const u = C[mid]; C[mid] = C[hi]; C[hi] = u; }
    let st = lo;
    for (let i = lo; i < hi; i++) if (antes(P[i], C[i], pp, pc)) { const t = P[i]; P[i] = P[st]; P[st] = t; const u = C[i]; C[i] = C[st]; C[st] = u; st++; }
    { const t = P[st]; P[st] = P[hi]; P[hi] = t; const u = C[st]; C[st] = C[hi]; C[hi] = u; }
    if (st === k - 1 || st === k) return;
    if (st < k) lo = st + 1; else hi = st - 1;
  }
}

const radix = new Int32Array(65), paso = new Int32Array(1024);
let orden = new Int32Array(1024);
/** The m chosen ids (cand[0..m)) as a plain array in ascending id. E8: two counting passes of 6 bits when every id is
 * below 4,096 (ids are indices into the priority table, so its length bounds them) — about a third of the insertion
 * sort's cost for m = 50, which spent its time in mispredicted shifts; the insertion sort stays for bigger tables. */
function ordenaIds(m: number, cota: number): number[] {
  if (orden.length < m) { orden = new Int32Array(m); }
  if (cota <= 4096 && m <= paso.length) {
    radix.fill(0);
    for (let i = 0; i < m; i++) radix[(cand[i] & 63) + 1]++;
    for (let i = 0; i < 64; i++) radix[i + 1] += radix[i];
    for (let i = 0; i < m; i++) paso[radix[cand[i] & 63]++] = cand[i];
    radix.fill(0);
    for (let i = 0; i < m; i++) radix[(paso[i] >> 6) + 1]++;
    for (let i = 0; i < 64; i++) radix[i + 1] += radix[i];
    for (let i = 0; i < m; i++) orden[radix[paso[i] >> 6]++] = paso[i];
  } else {
    for (let i = 0; i < m; i++) { const id = cand[i]; let j = i; while (j > 0 && orden[j - 1] > id) { orden[j] = orden[j - 1]; j--; } orden[j] = id; }
  }
  const out: number[] = [];
  for (let i = 0; i < m; i++) out.push(orden[i]);
  return out;
}

// ---------- messages ----------
// Byte-aligned fields are written big-endian by hand (E9: encodeSnapshot) or with DataView, which is byte-for-byte what the
// MSB-first BitWriter produces: same wire format, ~10x less work. BitWriter stays for sub-byte fields.
// SNAPSHOT, wire format 2 (J2):
//   type 1 · tick 4 · ack 2 · self 2 · x 4 · z 4 · y 4 · vy 4 · flags 1 (bit 0 air jump spent, bits 1-2 jump buffer, bit 3 flying: additive, an older page masks it away; bits 5 frozen and 6 seated: additive too, read by «why am I not moving», never by the prediction)
//   · nLow 2 · nHigh 2 · (wire 3, sim 5) vx 4 · vz 4 (the own horizontal velocity, m/tick Q16.16) · mov 2 (the own movement counters, packed by
//   `packMov` in sim: 0 until a feature of the movement uses them), then nLow × (id 2, x 2, z 2) for others at ground level (their height quantizes to 0)
//   and nHigh × (id 2, x 2, z 2, y 2) for others above it. A crowd standing on the plaza costs what it cost before J2.
//   Wire 4 (sim 7): flags bit 4 = the owner is being pushed (a dash): the message then ENDS with ix 4 · iz 4 (the push still alive, m/tick Q16.16), after
//   the optional jump tail. Without a push the bytes are what they were.
//   sim 13 (additive, still wire 4): the own posture rides in the two free bits of `mov`. When somebody in the message crawls or swims, a posture tail
//   follows the jump tail (whose count byte is then always there): 2 bits per avatar (0 upright, 1 crawling, 2 swimming), in the order the avatars are
//   written, padded to a byte: at most 13 bytes for 50 people, nothing when all are upright. An older page never looks at it.
const SNAP_HEADER = 40;
const FLAG_EMPUJE = 16, EMPUJE_BYTES = 8;
const ZERO_Q = 32768; // quantPos(0)

/** E1: every avatar's three quantized coordinates, worked out once per snapshot tick instead of once per viewer that
 * sees it (~50 times each with 1.000 people). Same `quantPos`, so the same 16 bits. */
export type Cuantas = { x: Uint16Array; y: Uint16Array; z: Uint16Array };
let cuantas: Cuantas = { x: new Uint16Array(0), y: new Uint16Array(0), z: new Uint16Array(0) };
/** Fill (and return) the shared quantized table for this state. Valid until the next call or the next sim step. */
export function cuantizar(s: SimState): Cuantas {
  const X = s.tf.cols.x, Y = s.tf.cols.y, Z = s.tf.cols.z;
  if (cuantas.x.length < X.length) cuantas = { x: new Uint16Array(X.length), y: new Uint16Array(X.length), z: new Uint16Array(X.length) };
  const qx = cuantas.x, qy = cuantas.y, qz = cuantas.z;
  for (const id of s.world.query(s.tf)) { qx[id] = quantPos(X[id]); qy[id] = quantPos(Y[id]); qz[id] = quantPos(Z[id]); }
  return cuantas;
}

/** E9: the header and the avatars are written straight into the byte array (no DataView), and the message is cut from a
 * shared slab instead of getting an allocation of its own. */
const SLAB = 1 << 14; // 16 kB: a slow client that holds a message pins at most this much
let losa = new Uint8Array(SLAB), losaO = 0;
/** One buffer slice per message cut from a shared slab (never rewritten once handed out) instead of one allocation each. */
function trozo(n: number): Uint8Array {
  if (n > SLAB >> 2) return new Uint8Array(n);
  if (losaO + n > SLAB) { losa = new Uint8Array(SLAB); losaO = 0; }
  const b = losa.subarray(losaO, losaO + n); losaO += n; return b;
}
/** SNAPSHOT: own state at full precision (exact reconciliation, height included), others quantized. `q` (E1, optional):
 * the table from `cuantizar` for this same state; without it, it is filled here (same values: same state). */
export function encodeSnapshot(s: SimState, self: number, ack: number, visible: number[], q?: Cuantas, saltos?: readonly Salto[]): Uint8Array {
  const X = s.tf.cols.x, Y = s.tf.cols.y, Z = s.tf.cols.z, nv = visible.length;
  const t = q ?? cuantizar(s), qxs = t.x, qys = t.y, qzs = t.z;
  let high = 0;
  for (let i = 0; i < nv; i++) if (qys[visible[i]] !== ZERO_Q) high++;
  const low = nv - high;
  const nsal = saltos ? Math.min(saltos.length, SALTOS_MAX) : 0; // t_9cb3f636: the optional tail (see Salto); nothing when nobody jumped
  const ixs = s.mo.cols.ix[self], izs = s.mo.cols.iz[self], empuje = ixs !== 0 || izs !== 0;
  let bajos = false; // somebody here is crawling or swimming
  for (let i = 0; i < nv && !bajos; i++) bajos = posturaDe(s, visible[i]) !== 0;
  const cola = nsal > 0 || empuje || bajos;
  const buf = trozo(SNAP_HEADER + low * 6 + high * 8 + (cola ? 1 + nsal * 4 : 0) + (bajos ? (nv + 3) >> 2 : 0) + (empuje ? EMPUJE_BYTES : 0)); // a push needs the jump tail's count byte (0) so the end is unambiguous
  const T = s.tick >>> 0, a = ack & 0xffff, sx = X[self], sz = Z[self], sy = Y[self], vy = s.mo.cols.vy[self];
  buf[0] = MSG.SNAPSHOT; buf[1] = T >>> 24; buf[2] = T >>> 16; buf[3] = T >>> 8; buf[4] = T; buf[5] = a >> 8; buf[6] = a; buf[7] = self >> 8; buf[8] = self;
  buf[9] = sx >>> 24; buf[10] = sx >>> 16; buf[11] = sx >>> 8; buf[12] = sx; buf[13] = sz >>> 24; buf[14] = sz >>> 16; buf[15] = sz >>> 8; buf[16] = sz;
  buf[17] = sy >>> 24; buf[18] = sy >>> 16; buf[19] = sy >>> 8; buf[20] = sy; buf[21] = vy >>> 24; buf[22] = vy >>> 16; buf[23] = vy >>> 8; buf[24] = vy;
  buf[25] = (s.mo.cols.air[self] & 1) | ((s.mo.cols.buf[self] & 3) << 1) | (s.mo.cols.modo[self] === MODO_VOLANDO ? 8 : 0) | (s.mo.cols.modo[self] === MODO_QUIETO ? 32 : 0) | (s.mo.cols.modo[self] === MODO_SENTADO ? 64 : 0) | (empuje ? FLAG_EMPUJE : 0);
  buf[26] = low >> 8; buf[27] = low; buf[28] = high >> 8; buf[29] = high;
  const vx = s.mo.cols.vx[self], vz = s.mo.cols.vz[self], mov = packMov(s, self);
  buf[30] = vx >>> 24; buf[31] = vx >>> 16; buf[32] = vx >>> 8; buf[33] = vx; buf[34] = vz >>> 24; buf[35] = vz >>> 16; buf[36] = vz >>> 8; buf[37] = vz;
  buf[38] = mov >> 8; buf[39] = mov;
  let o = SNAP_HEADER, h = SNAP_HEADER + low * 6;
  // big-endian 16-bit writes by hand (what DataView.setUint16 does by default), byte for byte the same
  for (let i = 0; i < nv; i++) {
    const id = visible[i], qx = qxs[id], qy = qys[id], qz = qzs[id];
    if (qy === ZERO_Q) { buf[o] = id >> 8; buf[o + 1] = id; buf[o + 2] = qx >> 8; buf[o + 3] = qx; buf[o + 4] = qz >> 8; buf[o + 5] = qz; o += 6; }
    else { buf[h] = id >> 8; buf[h + 1] = id; buf[h + 2] = qx >> 8; buf[h + 3] = qx; buf[h + 4] = qz >> 8; buf[h + 5] = qz; buf[h + 6] = qy >> 8; buf[h + 7] = qy; h += 8; }
  }
  let finSaltos = h;
  if (cola) { let t = h; buf[t++] = nsal; for (let i = 0; i < nsal; i++, t += 4) { const j = saltos![i], jt = j.tick & 0xffff; buf[t] = j.id >> 8; buf[t + 1] = j.id; buf[t + 2] = jt >> 8; buf[t + 3] = jt; } finSaltos = t; }
  if (bajos) {
    buf.fill(0, finSaltos, finSaltos + ((nv + 3) >> 2)); // the slab is not guaranteed to be zero
    let l = 0, a = low; // the avatars at ground level were written first, then the ones above it
    for (let i = 0; i < nv; i++) { const id = visible[i], n = qys[id] === ZERO_Q ? l++ : a++; buf[finSaltos + (n >> 2)] |= codigoPostura(posturaDe(s, id)) << ((n & 3) << 1); }
  }
  if (empuje) { const e = buf.length - EMPUJE_BYTES; buf[e] = ixs >>> 24; buf[e + 1] = ixs >>> 16; buf[e + 2] = ixs >>> 8; buf[e + 3] = ixs; buf[e + 4] = izs >>> 24; buf[e + 5] = izs >>> 16; buf[e + 6] = izs >>> 8; buf[e + 7] = izs; }
  return buf;
}
/** t_9cb3f636: an avatar that was put somewhere on purpose (a teleport, a return to a safe spot) at server tick `tick` (low 16 bits).
 * The snapshot carries it for a few ticks (snapshots are unreliable) in an optional tail after the avatars: one byte n, then n ×
 * (id 2, tick 2); no tail when nobody jumped, so the usual snapshot costs what it cost. A page that sees a NEW (id, tick) draws
 * that avatar at its new place at once instead of sliding it there from the old one. An older client ignores the tail. */
export type Salto = { id: number; tick: number };
export const SALTOS_MAX = 255;
export type Snapshot = { tick: number; ack: number; self: Body & { id: number }; others: { id: number; x: number; y: number; z: number; /** sim 13: MODO_REPTANDO or MODO_NADANDO; absent = upright */ postura?: number }[]; saltos: Salto[]; /** The owner's MODO_QUIETO or MODO_SENTADO; absent otherwise. */ modo?: number };
/** Returns null for a message too short to be a snapshot; lying counts are clipped. Never throws. */
export function decodeSnapshot(bytes: Uint8Array): Snapshot | null {
  if (bytes.length < SNAP_HEADER) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const nLow = Math.min(dv.getUint16(26), Math.floor((bytes.length - SNAP_HEADER) / 6));
  const nHigh = Math.min(dv.getUint16(28), Math.floor((bytes.length - SNAP_HEADER - nLow * 6) / 8));
  const others = new Array(nLow + nHigh);
  let o = SNAP_HEADER;
  const sx = dv.getInt32(9), sz = dv.getInt32(13); // N1: others are read next to our own exact position (unwrapPos)
  for (let i = 0; i < nLow; i++, o += 6) others[i] = { id: dv.getUint16(o), x: unwrapPos(dv.getUint16(o + 2), sx), y: 0, z: unwrapPos(dv.getUint16(o + 4), sz) };
  for (let i = 0; i < nHigh; i++, o += 8) others[nLow + i] = { id: dv.getUint16(o), x: unwrapPos(dv.getUint16(o + 2), sx), y: dequantPos(dv.getUint16(o + 6)), z: unwrapPos(dv.getUint16(o + 4), sz) };
  const flags = dv.getUint8(25);
  const saltos: Salto[] = [];
  const empuje = (flags & FLAG_EMPUJE) !== 0 && bytes.length >= o + 1 + EMPUJE_BYTES, fin = bytes.length - (empuje ? EMPUJE_BYTES : 0);
  if (fin > o) { // the optional tail; a lying count is clipped to what is there
    const n = Math.min(dv.getUint8(o), Math.floor((fin - o - 1) / 4));
    for (let i = 0, t = o + 1; i < n; i++, t += 4) saltos.push({ id: dv.getUint16(t), tick: dv.getUint16(t + 2) });
    const p = o + 1 + dv.getUint8(o) * 4; // the posture tail, only when it is there whole
    if (fin - p >= (others.length + 3) >> 2) for (let i = 0; i < others.length; i++) { const v = posturaDeCodigo((dv.getUint8(p + (i >> 2)) >> ((i & 3) << 1)) & 3); if (v) others[i].postura = v; }
  }
  return {
    tick: dv.getUint32(1), ack: dv.getUint16(5),
    self: { id: dv.getUint16(7), x: dv.getInt32(9), z: dv.getInt32(13), y: dv.getInt32(17), vy: dv.getInt32(21), air: flags & 1, buf: (flags >> 1) & 3, vuela: (flags >> 3) & 1, vx: dv.getInt32(30), vz: dv.getInt32(34), ...unpackMov(dv.getUint16(38)), ix: empuje ? dv.getInt32(fin) : 0, iz: empuje ? dv.getInt32(fin + 4) : 0 },
    others, saltos,
    ...(flags & 96 ? { modo: flags & 32 ? MODO_QUIETO : MODO_SENTADO } : {}),
  };
}
