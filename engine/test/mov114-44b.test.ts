// MIS-044b: going along a climbable face (bouldering) and holding still on it, decided by the simulation from the input that already exists:
// the climb button with the stick along the face, and the climb button with BTN_REPTAR and the stick at rest.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSim, spawnAvatar, step, setSolids, solidsFrom, trepablesFrom, setTrepar, setMesh, buildBvh, quantizeTriangles, getBody, setBody,
  dentroDeSolido, stateHash, BTN_TREPAR, BTN_REPTAR, BTN_JUMP, BTN_RUN, TREPAR_V, INPUT_STRIDE,
} from "../packages/sim/src/index.ts";
import type { SimState } from "../packages/sim/src/index.ts";
import { TREPAR_LADO } from "../packages/sim/src/trepar.ts";
import { fx, fxToFloat as M } from "../packages/core/src/index.ts";
import { serverPart, defineFeature } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { crearTrepar } from "../features/trepar/server.ts";
import { crearCliente } from "../features/trepar/client.ts";
import { keeper } from "./util/base.ts";

type Caja = [number, number, number, number, number, number, boolean?];
type W = { s: SimState; e: number };
const T = BTN_TREPAR, QUIETO = BTN_TREPAR | BTN_REPTAR;
const valores = (cajas: Caja[]): [string, Record<string, unknown>][] => [["trepar:mundo", { activa: true }],
  ...cajas.map(([bx0, by0, bz0, bx1, by1, bz1, trepable = true], i): [string, Record<string, unknown>] => [`c${String(i).padStart(3, "0")}`, { solido: true, trepable, bx0, by0, bz0, bx1, by1, bz1 }])];
function mundo(cajas: Caja[], x: number, y: number, z = 0): W {
  const s = createSim(4, 9), e = spawnAvatar(s, 0), v = valores(cajas);
  setSolids(s, solidsFrom(v)); setTrepar(s, trepablesFrom(v));
  setBody(s, e, { ...getBody(s, e), x: fx(x), y: fx(y), z: fx(z), vy: 0 });
  return { s, e };
}
const pos = ({ s, e }: W) => { const b = getBody(s, e); return { x: M(b.x), y: M(b.y), z: M(b.z) }; };
/** `n` ticks of the same input; never inside a solid on any of them. */
function va(w: W, n: number, mx: number, mz: number, b: number) {
  for (let t = 0; t < n; t++) { step(w.s, Int32Array.from([w.e, mx, mz, b])); assert.equal(dentroDeSolido(w.s, w.e), false, JSON.stringify(pos(w))); }
  return pos(w);
}
const cerca = (a: number, b: number, que = "") => assert.ok(Math.abs(a - b) < 2e-3, `${que} ${a} / ${b}`);
const BLOQUE: Caja = [5, 0, -2, 8, 3, 2];

test("the four faces, both ways: 1 m/s along the face at the same height, up to its end with the whole body on it, and there it holds on", () => {
  // where it hangs, the axis it goes along, the ends of the face less the body's radius
  for (const [x, z, eje, lo, hi] of [[4.6, 0, "z", -1.65, 1.65], [8.4, 0, "z", -1.65, 1.65], [6.5, -2.4, "x", 5.35, 7.65], [6.5, 2.4, "x", 5.35, 7.65]] as const) for (const d of [1, -1]) {
    const w = mundo([BLOQUE], x, 1, z), otro = eje === "x" ? "z" : "x", a = pos(w), mx = eje === "x" ? 127 * d : 0, mz = eje === "z" ? 127 * d : 0;
    const p = va(w, 10, mx, mz, T);
    cerca(p[eje] - a[eje], 10 * d * M(TREPAR_LADO), "along"); assert.equal(p.y, a.y); assert.equal(p[otro], a[otro]);
    assert.equal(w.s.trepas[1], 1, "told as climbing");
    const q = va(w, 60, mx, mz, T);
    cerca(q[eje], d > 0 ? hi : lo, "the end of the face"); assert.equal(q.y, a.y); assert.equal(q[otro], a[otro]);
    cerca(va(w, 10, -mx, -mz, T)[eje], q[eje] - 10 * d * M(TREPAR_LADO), "and back");
  }
});

test("holding still: climb + stay low with the stick at rest does not move, on the face and at the edge; every other way out of it works", () => {
  for (const y of [0.5, 1.5, 2.75]) {
    const w = mundo([BLOQUE], 4.6, y), a = pos(w);
    assert.deepEqual(va(w, 200, 0, 0, QUIETO), a, `held at ${y}`);
    assert.deepEqual(va(w, 20, 30, 30, QUIETO), a, "a stick that hardly moves asks for nothing");
  }
  const desde = () => { const w = mundo([BLOQUE], 4.6, 1.5); va(w, 20, 0, 0, QUIETO); return w; };
  cerca(va(desde(), 5, 0, 0, T).y, 1.5 + 5 * M(TREPAR_V), "the button alone still goes up");
  cerca(va(desde(), 5, 127, 0, QUIETO).y, 1.5 + 5 * M(TREPAR_V), "pushing in goes up");
  cerca(va(desde(), 5, -127, 0, QUIETO).y, 1.5 - 5 * M(TREPAR_V), "pulling out goes down");
  cerca(va(desde(), 5, 0, 127, QUIETO).z, 5 * M(TREPAR_LADO), "along goes along");
  const j = desde(); va(j, 1, 0, 0, QUIETO | BTN_JUMP); assert.ok(getBody(j.s, j.e).vy > 0, "a jump lets go");
});

test("letting go is a fall, from a pause and from a traverse; the stick along the face without the button never holds", () => {
  for (const [mz, b] of [[0, 0], [127, 0], [0, BTN_REPTAR], [127, BTN_RUN]]) {
    const w = mundo([BLOQUE], 4.6, 2); va(w, 10, 0, 127, T); va(w, 10, 0, 0, QUIETO); assert.equal(pos(w).y, 2);
    let vy = 0; for (let t = 0; t < 40; t++) { va(w, 1, 0, mz, b); vy = Math.min(vy, getBody(w.s, w.e).vy); }
    assert.equal(pos(w).y, 0); assert.ok(M(vy) * 20 < -3, "it fell, it did not climb down");
  }
});

test("only onto what may be climbed: it stops with its whole width on the face before a plain wall, a gap, a lower block or nothing; a climbable neighbour is crossed", () => {
  const hasta = (vecino: Caja | null, y = 1) => { const w = mundo(vecino ? [BLOQUE, vecino] : [BLOQUE], 4.6, y), p = va(w, 120, 0, 127, T); assert.equal(p.y, y); return p.z; };
  cerca(hasta([5, 0, 2, 8, 3, 6, false]), 1.65, "a flush wall that is not climbable");
  cerca(hasta([5, 0, 2.3, 8, 3, 6]), 1.65, "a gap");
  cerca(hasta([5, 0, 2, 8, 0.9, 6]), 1.65, "a block whose top is under the feet");
  cerca(hasta([5, 0, 2, 8, 1.2, 6]), 5.65, "a lower one whose edge can still be held (its last 0.4 m)");
  cerca(hasta([5.5, 0, 2, 8, 3, 6]), 1.65, "a face out of reach further back");
  cerca(hasta([5, 0, 2, 8, 3, 6]), 5.65, "a climbable neighbour");
  cerca(hasta([5.05, 0, 2, 8, 3, 6]), 5.65, "one a little further back, still within reach");
  // the same joint on the four faces, both ways: the corner of the block left behind never takes the body off its height
  for (const cara of [1, -1]) for (const d of [1, -1]) for (const enX of [true, false]) {
    const giro = (n0: number, n1: number, a0: number, a1: number): Caja => { const [n, m] = cara > 0 ? [n0, n1] : [-n1, -n0], [a, c] = d > 0 ? [a0, a1] : [-a1, -a0]; return enX ? [n, 0, a, m, 3, c] : [a, 0, n, c, 3, m]; };
    const w = mundo([giro(5, 8, -2, 2), giro(5.05, 8, 2, 6)], enX ? 4.6 * cara : 0, 1, enX ? 0 : 4.6 * cara);
    const p = va(w, 120, enX ? 0 : 127 * d, enX ? 127 * d : 0, T); assert.equal(p.y, 1); cerca(enX ? p.z : p.x, 5.65 * d);
    const q = va(w, 160, enX ? 0 : -127 * d, enX ? -127 * d : 0, T); assert.equal(q.y, 1); cerca(enX ? q.z : q.x, -1.65 * d);
  }
  const liso = mundo([[5, 0, -2, 8, 3, 2, false], [20, 0, 20, 21, 3, 21]], 4.6, 1);
  assert.equal(va(liso, 40, 0, 127, QUIETO).y, 0, "a plain wall holds nobody"); assert.equal(liso.s.trepas.length, 0);
});

test("collision: a wall across the way, a low block, a low ceiling (box or flat mesh) and a neighbour that sticks out stop it flush, never inside", () => {
  for (const [que, c, z] of [["a wall across", [3, 0, 1, 5, 5, 1.4, false], 0.65], ["a low block at the legs", [3, 0, 1, 5, 1.8, 1.4, false], 0.65],
    ["a ceiling at the head", [3, 2.4, 1, 5, 2.7, 3, false], 0.65], ["a neighbour that sticks out", [4.7, 0, 1, 5, 3, 2, false], 0.65]] as [string, Caja, number][]) {
    const w = mundo([BLOQUE, c], 4.6, 1), p = va(w, 100, 0, 127, T);
    assert.equal(p.y, 1, que); assert.equal(p.x, M(fx(4.6)), que); assert.ok(p.z <= z + 1e-3 && p.z > z - 0.01, `${que}: ${p.z}`);
  }
  assert.ok(va(mundo([BLOQUE, [3, 2.8, 1, 5, 3, 3, false]], 4.6, 1), 100, 0, 127, T).z > 1.6, "a ceiling over the head is passed under");
  const malla = mundo([BLOQUE], 4.6, 1), a = [3, 2.4, 1], b = [5, 2.4, 1], c = [5, 2.4, 3], d = [3, 2.4, 3];
  setMesh(malla.s, buildBvh(quantizeTriangles(Float64Array.from([a, b, c, a, c, d].flat()))));
  const p = va(malla, 100, 0, 127, T); assert.equal(p.y, 1); assert.ok(p.z < 1.05 && p.z > 0.5, `mesh ceiling: ${p.z}`);
});

test("an inside corner goes up the other face; a face narrower than the body holds it at its middle; the feet on the floor just walk", () => {
  const w = mundo([BLOQUE, [2, 0, 1, 5, 3, 4]], 4.6, 1);
  const p = va(w, 30, 0, 127, T); assert.ok(p.z <= 0.65 + 1e-3 && p.y > 1, JSON.stringify(p));
  const poste = mundo([[5, 0, -0.2, 5.4, 3, 0.2]], 4.6, 1);
  cerca(va(poste, 40, 0, 127, T).z, 0); cerca(va(poste, 40, 0, -127, T).z, 0);
  const suelo = mundo([BLOQUE], 4.6, 0), q = va(suelo, 10, 0, 127, T);
  assert.equal(q.y, 0); assert.ok(q.z > 0.8, `walking pace: ${q.z}`); assert.equal(suelo.s.trepas.length, 0);
});

test("after a traverse and a pause the rest is as it was: over the edge onto the top, and back down the face", () => {
  const w = mundo([BLOQUE], 4.6, 0);
  va(w, 15, 127, 0, 0); va(w, 20, 0, 127, T); va(w, 20, 0, 0, QUIETO);
  const z = pos(w).z; cerca(z, 1);
  const arriba = va(w, 32, 127, 0, 0); assert.equal(arriba.y, 3); assert.ok(arriba.x > 5);
  const v = mundo([BLOQUE], 5.6, 3); va(v, 25, -127, 0, T); const medio = pos(v); assert.ok(medio.y < 3 && medio.y > 0.5);
  va(v, 10, 0, -127, T); cerca(pos(v).z, -0.5); assert.equal(pos(v).y, medio.y);
  assert.equal(va(v, 60, -127, 0, T).y, 0);
});

test("prediction: from the body of ANY tick of a run with traverses and pauses, the same inputs give the same bytes", () => {
  const guion = (t: number): [number, number, number] => (t < 15 ? [127, 0, 0] : t < 40 ? [0, 127, T] : t < 50 ? [0, 0, QUIETO] : t < 90 ? [20, -127, T] : t < 100 ? [0, 0, T] : t < 110 ? [0, 60, 0] : [127, 0, T]);
  const w = mundo([BLOQUE], 4.6, 0), cuerpos = [getBody(w.s, w.e)];
  for (let t = 0; t < 180; t++) { step(w.s, Int32Array.from([w.e, ...guion(t)])); cuerpos.push(getBody(w.s, w.e)); }
  for (let d = 0; d < 174; d++) {
    const o = mundo([BLOQUE], 0, 0); setBody(o.s, o.e, cuerpos[d]);
    for (let t = d; t < d + 6; t++) step(o.s, Int32Array.from([o.e, ...guion(t)]));
    assert.deepEqual(getBody(o.s, o.e), cuerpos[d + 6], `from tick ${d}`);
  }
});

test("60 bodies at random over blocks climbable or not: never inside a solid, held only by a climbable face, and twice the same bytes", () => {
  const cajas: Caja[] = []; let sem = 977; const rnd = () => (sem = (Math.imul(sem, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 60; i++) { const x = rnd() * 24 - 12, z = rnd() * 24 - 12, y = rnd() < 0.3 ? rnd() * 3 : 0; cajas.push([x, y, z, x + 0.2 + rnd() * 3, y + 0.5 + rnd() * 3, z + 0.2 + rnd() * 3, rnd() < 0.7]); }
  const v = valores(cajas), trepables = cajas.filter((c) => c[6]), base = sem, fin: number[] = []; let lados = 0, pausas = 0;
  for (let vez = 0; vez < 2; vez++) {
    sem = base; const s = createSim(64, 5), ids: number[] = [];
    setSolids(s, solidsFrom(v)); setTrepar(s, trepablesFrom(v));
    for (let i = 0; i < 60; i++) ids.push(spawnAvatar(s, i, { x: 0, z: 0, radio: 12 }));
    const inp = new Int32Array(ids.length * INPUT_STRIDE); ids.forEach((e, k) => { inp[k * INPUT_STRIDE] = e; });
    for (let t = 0; t < 1200; t++) {
      ids.forEach((e, k) => { if (t === 0 || rnd() < 0.05) { const a = rnd() * 6.283, m = rnd() < 0.2 ? 0 : 127; inp.set([e, Math.round(Math.cos(a) * m), Math.round(Math.sin(a) * m), (rnd() < 0.8 ? T : 0) | (rnd() < 0.3 ? BTN_REPTAR : 0) | (rnd() < 0.03 ? BTN_JUMP : 0)], k * INPUT_STRIDE); } });
      const antes = ids.map((e) => pos({ s, e }));
      step(s, inp);
      for (let i = 0; i < s.trepas.length; i += 5) {
        const e = s.trepas[i], a = antes[ids.indexOf(e)], p = pos({ s, e }), h = Math.hypot(p.x - a.x, p.z - a.z);
        if (s.trepas[i + 1] === 1 && p.y === a.y) { if (h > 0) lados++; else pausas++; }
        assert.ok(trepables.some((c) => p.x > c[0] - 0.48 && p.x < c[3] + 0.48 && p.z > c[2] - 0.48 && p.z < c[5] + 0.48 && p.y <= c[4] + 1e-3 && p.y + 1.7 >= c[1] - 1e-3), `held by nothing at ${JSON.stringify(p)}`);
      }
      for (const e of ids) assert.equal(dentroDeSolido(s, e), false, `tick ${t}, body ${e}`);
    }
    fin.push(stateHash(s));
  }
  assert.equal(fin[0], fin[1]); assert.ok(lados > 500 && pausas > 500, `it did both: ${lados}, ${pausas}`);
});

test("through a real server and page: up, along, a pause and down; the page predicts all of it without one correction", () => {
  const FX = { kind: "fixed", min: -100, max: 100, step: 1 / 64 } as const; let api!: ServerApi;
  const cosas = defineFeature({ id: "cosas", version: 1, describe: "Solid things (test).", state: { describe: "Boxes.", fields: { solido: { kind: "bool", default: false }, trepable: { kind: "bool", default: false }, bx0: FX, by0: FX, bz0: FX, bx1: FX, by1: FX, bz1: FX } } });
  const inst = new Instance({ seed: 3, capacity: 4, k: 50, snapshotEvery: 2, features: [serverPart(cosas, (a) => { api = a; }), crearTrepar({ activa: true })] });
  api.state.set("b1", { solido: true, trepable: true, bx0: 5, by0: 0, bz0: -2, bx1: 8, by1: 3, bz1: 2 });
  const t = inst.join(0), s = new ClientSession(t, { features: [crearCliente().parts[0]], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
  const pump = (n: number, mx = 0, mz = 0, b = 0) => { for (let k = 0; k < n; k++) { s.tick(mx, mz, b); t.flush(); inst.tick(); t.flush(); } };
  pump(4); setBody(inst.sim, s.entity, { ...getBody(inst.sim, s.entity), x: fx(4.6), y: 0, z: 0 }); pump(6);
  const antes = s.stats.corrections, srv = () => pos({ s: inst.sim, e: s.entity });
  pump(20, 127); const y = srv().y; assert.ok(y > 1);
  pump(20, 0, 127, T); cerca(srv().z, 20 * M(TREPAR_LADO)); assert.equal(srv().y, y);
  const q = srv(); pump(40, 0, 0, QUIETO); assert.deepEqual(srv(), q, "held");
  pump(60, -127, 0, T); assert.equal(srv().y, 0); pump(4);
  assert.equal(s.stats.corrections, antes);
});
