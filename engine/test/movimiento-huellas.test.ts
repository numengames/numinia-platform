// One short scripted run per movement mechanic, each pinned to a fingerprint: the reference run (test/engine.test.ts) only walks, runs
// and jumps on the flat plaza, so orders, flight, the dash, jump pads, solids, the mesh and stairs could change without anybody noticing.
// The fingerprint hashes the state of EVERY tick (like `replayFingerprint`), so a difference that heals by the end still shows.
// A change here is a sim format change (ADR); the plain facts asserted next to each hash say what the run is meant to exercise.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSim, spawnAvatar, step, stateHash, getBody, setBody, setSolids, solidsFrom, setMesh, setPads, padsFrom, buildBvh, quantizeTriangles,
  dentroDeSolido, PISO_SIN_SUELO,
  BTN_JUMP, BTN_RUN, BTN_BAJAR, BTN_JUMP_RELEASED, BTN_IMPULSO, INPUT_STRIDE, ORDER_STRIDE,
  ORDER_PONER, ORDER_QUIETO, ORDER_EMPUJAR, ORDER_SENTAR, ORDER_VOLAR, ORDER_IMPULSO,
} from "../packages/sim/src/index.ts";
import type { SimState, Body } from "../packages/sim/src/index.ts";
import { fx, fnv1a } from "../packages/core/src/index.ts";

const M = (v: number) => v / 65536;
type Valores = [string, Record<string, unknown>][];
/** [x, y, z] in metres. */
type P = [number, number, number];
/** [body, mx, mz, buttons] and [body, type, a, b, c] (a, b, c already in the order's own units). */
type Entrada = [number, number, number, number?];
type Orden = [number, number, number?, number?, number?];
type Guion = (t: number) => { entradas?: Entrada[]; ordenes?: Orden[] };

const caja = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({ solido: true, bx0: x0, by0: y0, bz0: z0, bx1: x1, by1: y1, bz1: z1 });
const solidos = (...cajas: ReturnType<typeof caja>[]): Valores => cajas.map((c, i) => [`c${String(i).padStart(3, "0")}`, c]);

function correr(sitios: P[], ticks: number, guion: Guion, preparar: (s: SimState) => void = () => {}) {
  const s = createSim(sitios.length + 1, 77);
  const ids = sitios.map((_, i) => spawnAvatar(s, i));
  preparar(s);
  sitios.forEach(([x, y, z], i) => setBody(s, ids[i], { x: fx(x), y: fx(y), z: fx(z), vy: 0, air: 0, buf: 0 }));
  const hashes = new Uint32Array(ticks), pasos: Body[][] = [];
  for (let t = 0; t < ticks; t++) {
    const { entradas = [], ordenes = [] } = guion(t);
    const inp = new Int32Array(entradas.length * INPUT_STRIDE), ord = new Int32Array(ordenes.length * ORDER_STRIDE);
    entradas.forEach(([i, mx, mz, b = 0], k) => inp.set([ids[i], mx, mz, b], k * INPUT_STRIDE));
    ordenes.forEach(([i, tipo, a = 0, b = 0, c = 0], k) => ord.set([ids[i], tipo, a, b, c, 0], k * ORDER_STRIDE));
    step(s, inp, ord);
    hashes[t] = stateHash(s);
    pasos.push(ids.map((e) => getBody(s, e)));
  }
  const huella = fnv1a(new Uint8Array(hashes.buffer)).toString(16).padStart(8, "0");
  return { s, ids, pasos, huella, fin: pasos[ticks - 1] };
}
/** The same input for each of `n` bodies. */
const todos = (n: number, mx: number, mz: number, botones = 0): Entrada[] => Array.from({ length: n }, (_, i) => [i, mx, mz, botones]);

test("orders: freeze, push, sit, fly on and off, dash and put", () => {
  const r = correr([[0, 0, 0], [0, 0, 10], [0, 0, 20], [0, 0, 30]], 640, (t) => {
    const ordenes: Orden[] = [];
    if (t === 2) ordenes.push([0, ORDER_QUIETO, 100000], [1, ORDER_EMPUJAR, fx(100), fx(10), fx(30)], [2, ORDER_SENTAR, fx(3), fx(0.5), fx(20)]);
    if (t === 40) for (let k = 0; k < 3; k++) ordenes.push([1, ORDER_EMPUJAR, fx(20), 0, 0]); // the impulse saturates
    if (t === 60) ordenes.push([3, ORDER_VOLAR, 1]);
    if (t === 90) ordenes.push([3, ORDER_VOLAR, 0]);
    if (t === 130) ordenes.push([3, ORDER_IMPULSO, 127, 127]);
    if (t === 160) ordenes.push([3, ORDER_PONER, fx(-5), fx(2), fx(30)]);
    const entradas: Entrada[] = [[0, 127, 0], [1, 0, 0], [2, t < 80 ? 0 : 127, 0], [3, 127, 0, t >= 60 && t < 70 ? BTN_JUMP : 0]];
    return { entradas, ordenes };
  });
  assert.equal(r.pasos[500][0].x, r.pasos[3][0].x, "still frozen");
  assert.ok(r.fin[0].x > 0, "free again after the longest freeze");
  assert.equal(M(r.pasos[50][2].y), 0.5, "seated at the seat's height");
  assert.equal(r.huella, "3ae02628");
});

test("flight: climb, descend, a thin wall at full speed, a ceiling and the floor", () => {
  const mundo = solidos(caja(20, 0, -3, 20.1, 40, 3), caja(-4, 6, 7, 4, 6.2, 13));
  const r = correr([[0, 0, 0], [0, 0, 10]], 140, (t) => {
    const arriba = t < 12 ? BTN_JUMP : t >= 90 ? BTN_BAJAR : 0;
    return {
      ordenes: t === 0 ? [[0, ORDER_VOLAR, 1], [1, ORDER_VOLAR, 1]] : [],
      entradas: [[0, t < 70 ? 127 : -127, 0, arriba | (t >= 20 ? BTN_RUN : 0)], [1, 0, 0, t < 60 ? BTN_JUMP : BTN_BAJAR]],
    };
  }, (s) => setSolids(s, solidsFrom(mundo)));
  assert.ok(M(r.pasos[69][0].x) < 20, "the wall holds");
  assert.ok(M(r.pasos[59][1].y) <= 6 - 1.7 + 1e-3, "head under the ceiling");
  assert.equal(r.fin[1].y, 0, "back on the floor");
  assert.equal(r.huella, "0969d838");
});

test("dash: open ground, a wall, a thin wall, too little room and the cooldown", () => {
  // walls seen by bodies 1 (3 m ahead), 2 (0.6 m of room), 3 (0.4 m: no dash) and 4 (10 cm thick)
  const mundo = solidos(caja(3.35, 0, 9, 5, 3, 11), caja(0.95, 0, 19, 2, 3, 21), caja(0.75, 0, 29, 2, 3, 31), caja(2.6, 0, 39, 2.7, 3, 41));
  const r = correr([[0, 0, 0], [0, 0, 10], [0, 0, 20], [0, 0, 30], [0, 0, 40]], 100, (t) => ({
    entradas: todos(5, 127, 0, BTN_IMPULSO).map(([i, mx, mz, b]) => [i, t % 50 < 45 ? mx : -mx, mz, b]),
  }), (s) => setSolids(s, solidsFrom(mundo)));
  assert.ok(M(r.pasos[0][0].x) === 6, "a full dash");
  assert.ok(M(r.pasos[0][1].x) <= 3 && M(r.pasos[0][1].x) > 2.9, "stops at the wall");
  assert.ok(M(r.pasos[0][3].x) < 0.5, "no room, no dash");
  assert.ok(M(r.pasos[0][4].x) < 2.6, "a thin wall holds");
  assert.equal(r.huella, "785c8af4");
});

test("jump pads: height, sideways boost, tolerance, cooldown and the table's limit", () => {
  const pad = (x: number, z: number, extra: Record<string, unknown>) => ({ x, y: 0, z, radio: 1, altura: 3, ...extra });
  const valores: Valores = [
    ["trampolin:a00", pad(0, 0, {})],
    ["trampolin:a01", pad(0, 10, { altura: 2, empuje: 8, dx: 1, dz: 0 })],
    ["trampolin:a02", pad(0, 20, { y: 0.3 })], // within the tolerance of the floor
    ["trampolin:a03", pad(0, 30, { y: 0.4 })], // beyond it
    ["trampolin:a04", pad(0, 40, { altura: 0.1 })], // lands before the cooldown ends
  ];
  for (let i = 5; i < 32; i++) valores.push([`trampolin:a${String(i).padStart(2, "0")}`, pad(100 + i * 3, 0, {})]);
  valores.push(["trampolin:z", pad(0, 50, {})]); // the 33rd is not listed
  const r = correr([[0, 0, 0], [0, 0, 10], [0, 0, 20], [0, 0, 30], [0, 0, 40], [0, 0, 50]], 120, (t) => ({
    entradas: todos(6, 0, 0, t % 9 === 4 ? BTN_JUMP : BTN_JUMP_RELEASED),
  }), (s) => setPads(s, padsFrom(valores)!.pads));
  assert.ok(Math.max(...r.pasos.map((p) => M(p[0].y))) > 2.9, "thrown to the pad's height");
  assert.ok(M(r.fin[1].x) > 3, "boosted sideways");
  assert.ok(r.pasos[0][2].vy > 0 && r.pasos[0][3].vy <= 0 && r.pasos[0][5].vy <= 0, "who is thrown");
  assert.equal(r.huella, "d383ed9d");
});

test("solids: slide, kerbs, a gap, a lintel, a jump into a ceiling, stuck inside and the 512 limit", () => {
  const cajas = [
    caja(3, 0, -4, 4, 3, 2), // a wall met at an angle
    caja(2, 0, 9, 4, 0.39, 11), caja(2, 0, 19, 4, 0.41, 21), // a kerb that is stepped onto and one that is not
    caja(2, 0, 28, 3, 3, 29.64), caja(2, 0, 30.36, 3, 3, 32), // a gap 72 cm wide
    caja(2, 1.72, 39, 3, 3, 41), caja(2, 1.68, 49, 3, 3, 51), // lintels over and under head height
    caja(-1, 2.5, 59, 1, 3, 61), // a ceiling to jump into
    caja(-0.5, 0, 69.5, 0.5, 2, 70.5), // around a body
  ];
  const valores = solidos(...cajas);
  for (let i = cajas.length; i < 512; i++) valores.push([`c${String(i).padStart(3, "0")}`, caja(500 + i, 0, 500, 500.5 + i, 1, 501)]);
  valores.push(["zzz", caja(2, 0, 79, 3, 3, 81)]); // the 513th box: people walk through it
  const sitios: P[] = [[0, 0, 0], [0, 0, 10], [0, 0, 20], [0, 0, 30], [0, 0, 40], [0, 0, 50], [0, 0, 60], [0.3, 0, 70], [0, 0, 80]];
  const r = correr(sitios, 90, (t) => ({
    entradas: sitios.map((_, i) => (i === 6 ? [i, 0, 0, t < 20 ? BTN_JUMP : 0] : i === 7 ? [i, 0, 0] : [i, 127, i === 0 ? 60 : 0])),
  }), (s) => setSolids(s, solidsFrom(valores)));
  assert.ok(M(r.pasos[35][0].x) <= 2.65 && M(r.pasos[35][0].z) > 1, "slid along the wall");
  assert.equal(M(r.pasos[30][1].y).toFixed(2), "0.39");
  assert.ok(M(r.fin[2].x) < 2 && M(r.fin[5].x) < 2, "the tall kerb and the low lintel block");
  assert.ok(M(r.fin[3].x) > 3 && M(r.fin[4].x) > 3 && M(r.fin[8].x) > 3, "through the gap, under the lintel, past the 513th box");
  assert.ok(r.ids.every((e) => !dentroDeSolido(r.s, e)), "nobody left inside");
  assert.equal(r.huella, "eb189ef2");
});

/** A quad a-b-c-d (metres) as two triangles. */
const cara = (a: P, b: P, c: P, d: P): number[] => [...a, ...b, ...c, ...a, ...c, ...d];
const suelo = (x0: number, z0: number, x1: number, z1: number, y: number) => cara([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]);
const rampa = (x0: number, z: number, largo: number, alto: number) => cara([x0, 0, z - 2], [x0, 0, z + 2], [x0 + largo, alto, z + 2], [x0 + largo, alto, z - 2]);
const malla = (xyz: number[]) => buildBvh(quantizeTriangles(xyz));

test("mesh: ramps either side of the slope limit, a wall, a ceiling and a floor far below", () => {
  const mundo = malla([
    ...rampa(2, 0, 4, 2.3), // 30°
    ...rampa(2, 10, 3, 3.33), // 48°: walked up
    ...rampa(2, 20, 3, 3.84), // 52°: a wall
    ...cara([3, 0, 28], [3, 0, 32], [3, 3, 32], [3, 3, 28]),
    ...suelo(-2, 38, 2, 42, 2.4), // a ceiling
    ...suelo(-5, -4, 30, 45, 0),
    ...suelo(-5, 48, 30, 52, -20), // the only floor below body 5, which starts with nothing nearer under it
  ]);
  const r = correr([[0, 0, 0], [0, 0, 10], [0, 0, 20], [0, 0, 30], [0, 0, 40], [0, 0, 50]], 100, (t) => ({
    entradas: [[0, 127, 20], [1, 127, 0], [2, 127, 0], [3, 127, 20], [4, 0, 0, t % 30 < 8 ? BTN_JUMP : 0], [5, 40, 0]],
  }), (s) => setMesh(s, mundo, PISO_SIN_SUELO));
  const alto = (i: number) => Math.max(...r.pasos.map((p) => M(p[i].y)));
  assert.ok(alto(0) > 2 && alto(1) > 3, "both walkable ramps are climbed");
  assert.ok(alto(2) < 1 && M(r.fin[3].x) < 3, "the steep ramp and the wall hold");
  assert.ok(Math.abs(alto(4) - 0.7) < 0.02, "the head stops at the mesh ceiling");
  assert.equal(M(r.fin[5].y), -20, "the floor far below holds");
  assert.equal(r.huella, "7463d919");
});

test("stairs: solid and mesh steps up and down, and ledges either side of the snap", () => {
  const cajas: ReturnType<typeof caja>[] = [];
  for (let i = 0; i < 6; i++) cajas.push(caja(2 + 0.6 * i, 0, -2, 2.6 + 0.6 * i, 0.38 * (i + 1), 2));
  cajas.push(caja(-2, 0, 19, 2, 0.44, 21), caja(-2, 0, 29, 2, 0.46, 31)); // walked off: one snaps down, one falls
  cajas.push(caja(5.6, 0, -2, 14, 2.28, 2)); // the landing at the top
  const xyz = [...suelo(-4, 6, 2, 14, 0)];
  for (let i = 0; i < 10; i++) { // treads shallower than the body, 25 cm risers
    const x = 2 + 0.3 * i, y = 0.25 * (i + 1);
    xyz.push(...suelo(x, 8, x + 0.3, 12, y), ...cara([x, y - 0.25, 8], [x, y - 0.25, 12], [x, y, 12], [x, y, 8]));
  }
  xyz.push(...suelo(5, 8, 9, 12, 2.5));
  xyz.push(...suelo(-4, -4, 12, 4, 0), ...suelo(-4, 17, 12, 33, 0));
  const mundo = malla(xyz);
  const r = correr([[0, 0, 0], [0, 0, 10], [0, 0.44, 20], [0, 0.46, 30]], 150, (t) => {
    const sentido = t < 75 ? 127 : -127;
    return { entradas: [[0, sentido, 0], [1, sentido, 0], [2, 127, 0], [3, 127, 0]] };
  }, (s) => { setSolids(s, solidsFrom(solidos(...cajas))); setMesh(s, mundo); });
  assert.ok(Math.max(...r.pasos.map((p) => M(p[0].y))) > 2.2, "up the solid stair");
  assert.ok(Math.max(...r.pasos.map((p) => M(p[1].y))) === 2.5, "up the mesh stair");
  assert.equal(r.fin[0].y, 0);
  assert.equal(r.fin[1].y, 0);
  const bajando = (i: number, alto: number) => r.pasos.filter((p) => M(p[i].y) > 0.001 && M(p[i].y) < alto - 0.001).length;
  assert.equal(bajando(2, 0.44), 0, "snapped down");
  assert.ok(bajando(3, 0.46) > 0, "fell");
  assert.equal(r.huella, "df4f1e03");
});
