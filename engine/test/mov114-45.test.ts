// MIS-045 (sim 14): getting over a wall. The edge is held, pulled up, gone over and come back down tick by tick, never in one jump, only where
// there is room, and the phase is read from the position alone (a page that restarts from any snapshot goes on alike).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSim, spawnAvatar, step, setSolids, solidsFrom, trepablesFrom, setTrepar, setMesh, buildBvh, quantizeTriangles, getBody, setBody, groundHeight,
  dentroDeSolido, stateHash, bordeTrepable, caraTrepable, BTN_TREPAR, BTN_JUMP, BTN_RUN, TREPAR_V, TREPAR_IMPULSO, STEP_UP, INPUT_STRIDE,
} from "../packages/sim/src/index.ts";
import type { SimState } from "../packages/sim/src/index.ts";
import { fx, fxToFloat as M } from "../packages/core/src/index.ts";
import { serverPart, defineFeature } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { crearTrepar } from "../features/trepar/server.ts";
import { crearCliente } from "../features/trepar/client.ts";
import { keeper } from "./util/base.ts";

type Caja = [number, number, number, number, number, number, boolean?];
const T = BTN_TREPAR;
const valores = (cajas: Caja[]): [string, Record<string, unknown>][] => [["trepar:mundo", { activa: true }],
  ...cajas.map(([bx0, by0, bz0, bx1, by1, bz1, trepable = true], i): [string, Record<string, unknown>] => [`c${String(i).padStart(3, "0")}`, { solido: true, trepable, bx0, by0, bz0, bx1, by1, bz1 }])];
function mundo(cajas: Caja[], x: number, y: number, z = 0) {
  const s = createSim(4, 9), e = spawnAvatar(s, 0), v = valores(cajas);
  setSolids(s, solidsFrom(v)); setTrepar(s, trepablesFrom(v));
  setBody(s, e, { ...getBody(s, e), x: fx(x), y: fx(y), z: fx(z), vy: 0 });
  return { s, e };
}
type P = { x: number; y: number; z: number };
const pos = (s: SimState, e: number): P => { const b = getBody(s, e); return { x: M(b.x), y: M(b.y), z: M(b.z) }; };
/** Steps `ticks` times; checks on every tick that no step is longer than the pull and that the body is never inside a solid. */
function andar({ s, e }: { s: SimState; e: number }, ticks: number, mx: number, mz: number, b: number, hasta: (p: P) => boolean = () => false) {
  let coronas = 0, n = 0, p = pos(s, e);
  while (n < ticks) {
    const a = p;
    step(s, Int32Array.from([e, mx, mz, b])); n++;
    p = pos(s, e);
    assert.ok(Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) <= Math.hypot(M(TREPAR_IMPULSO), M(TREPAR_IMPULSO)) + 1e-3, `no jump in one tick: ${JSON.stringify([a, p])}`);
    assert.equal(dentroDeSolido(s, e), false, `inside a solid at ${JSON.stringify(p)}`);
    for (let i = 0; i < s.trepas.length; i += 5) if (s.trepas[i + 1] === 2) coronas++;
    if (hasta(p)) break;
  }
  return { p, n, coronas };
}
const BLOQUE: Caja = [5, 0, -2, 8, 3, 2];

test("edge: up the face, pulled up its last part and over it, tick by tick, told once; the stick let go at the edge still ends on the top", () => {
  const w = mundo([BLOQUE], 4.6, 0);
  const sube = andar(w, 60, 127, 0, 0, (p) => p.y === 3);
  assert.equal(sube.p.y, 3); assert.ok(Math.abs(sube.p.x - 4.6) < 1e-3, "still in front of the face, not over it");
  const entra = andar(w, 1, 127, 0, 0);
  assert.equal(entra.coronas, 1);
  assert.equal(groundHeight(getBody(w.s, w.e).x, 0, w.s, fx(3)), fx(3), "held up by the top from that very tick");
  const queda = andar(w, 80, 0, 0, 0);
  assert.equal(queda.coronas, 0, "told once");
  assert.equal(queda.p.y, 3); assert.ok(Math.abs(queda.p.x - 5.45) < 0.02, `carried in to stand on it: ${queda.p.x}`);
  assert.equal(getBody(w.s, w.e).ix, 0, "the push is over");
});

test("descent: with the button held and the stick out, down any of the four faces at the climbing speed; without the button it is a fall, as ever", () => {
  for (const [x, z, mx, mz] of [[5.6, 0, -127, 0], [7.4, 0, 127, 0], [6.5, -1.4, 0, -127], [6.5, 1.4, 0, 127]]) {
    const w = mundo([BLOQUE], x, 3, z);
    let ultimo = 3, colgado = 0;
    const r = andar(w, 120, mx, mz, T, (p) => { if (p.y < 3) { assert.ok(ultimo - p.y <= M(TREPAR_V) + 1e-6, "no faster than the climb"); colgado++; } ultimo = p.y; return p.y === 0; });
    assert.equal(r.p.y, 0); assert.ok(colgado >= 40, `on the face all the way down: ${colgado}`);
    assert.ok(Math.abs(mx ? Math.abs(r.p.x - 6.5) - 1.85 : Math.abs(r.p.z) - 2.35) < 1e-3, "flush with the face");
  }
  const cae = mundo([BLOQUE], 5.6, 3); let vy = 0;
  for (let t = 0; t < 60; t++) { step(cae.s, Int32Array.from([cae.e, -127, 0, 0])); vy = Math.min(vy, getBody(cae.s, cae.e).vy); }
  assert.ok(M(vy) * 20 < -8, "fell");
});

test("both ways in one go: over a thin wall and down its other side with the same input held, from either side, also on a grid cell border (x = 0)", () => {
  for (const x0 of [5, 0, -0.3, 32, 31.7]) for (const d of [1, -1]) {
    const w = mundo([[x0, 0, -2, x0 + 0.3, 3, 2]], d > 0 ? x0 - 0.4 : x0 + 0.7, 0);
    const r = andar(w, 140, 127 * d, 0, T, (p) => p.y === 0 && (d > 0 ? p.x > x0 + 0.3 : p.x < x0));
    assert.equal(r.p.y, 0); assert.equal(r.coronas, 1);
    assert.ok(Math.abs(r.p.x - (d > 0 ? x0 + 0.65 : x0 - 0.35)) < 2e-3, `came down flush with the other face, not thrown off it: ${r.p.x}`);
  }
});

test("no room, no move: a ceiling over the edge keeps it hanging; a wall beside the edge keeps it on top; a mesh ceiling counts too", () => {
  const techo = mundo([BLOQUE, [4, 3.9, -3, 9, 4.2, 3, false]], 4.6, 0);
  const a = andar(techo, 120, 127, 0, T);
  assert.ok(a.p.y > 2 && a.p.y < 3); assert.equal(a.coronas, 0); assert.ok(Math.abs(a.p.x - 4.6) < 1e-3);
  const muro = mundo([BLOQUE, [4, 0, -3, 4.8, 6, 3, false]], 5.6, 3); // 0.2 m between the two: nobody fits
  assert.equal(andar(muro, 60, -127, 0, T).p.y, 3);
  // a flat mesh ceiling (drawn from either side): under a body's height it holds, a body's height or more lets it up
  for (const [y, pasa] of [[3.6, 0], [4, 0], [4.6, 0], [4.75, 1]]) for (const vuelta of [false, true]) {
    const malla = mundo([BLOQUE], 4.6, 0), a = [5, y, -3], b = [9, y, -3], c = [9, y, 3], d = [5, y, 3];
    setMesh(malla.s, buildBvh(quantizeTriangles(Float64Array.from((vuelta ? [a, c, b, a, d, c] : [a, b, c, a, c, d]).flat()))));
    assert.equal(andar(malla, 60, 127, 0, T).coronas, pasa, `mesh ceiling at ${y}`);
  }
});

test("only a real edge is come down from: a step down, or the next block at the same height, is walked", () => {
  const paso = mundo([BLOQUE, [3, 0, -2, 5, 2.7, 2]], 5.6, 3);
  for (let t = 0; t < 13; t++) { step(paso.s, Int32Array.from([paso.e, -127, 0, T])); assert.equal(paso.s.trepas.length, 0); }
  assert.equal(pos(paso.s, paso.e).y, M(fx(2.7)));
  const junto = mundo([BLOQUE, [2, 0, -2, 5, 3, 2]], 5.6, 3);
  for (let t = 0; t < 15; t++) { step(junto.s, Int32Array.from([junto.e, -127, 0, T])); assert.equal(junto.s.trepas.length, 0); }
  assert.equal(pos(junto.s, junto.e).y, 3); assert.ok(pos(junto.s, junto.e).x < 4.8);
});

test("a wall made of stacked blocks is climbed whole, up and down (it used to stop at the first joint)", () => {
  const w = mundo([[5, 0, -2, 8, 2, 2], [5, 2, -2, 8, 4, 2]], 4.6, 0);
  assert.equal(andar(w, 90, 127, 0, 0, (p) => p.x > 5).p.y, 4);
  assert.equal(andar(w, 120, -127, 0, T, (p) => p.y === 0).p.y, 0);
  const liso = mundo([[5, 0, -2, 8, 2, 2], [5, 2, -2, 8, 4, 2, false]], 4.6, 0); // the upper block is not climbable: no way on
  assert.ok(andar(liso, 120, 127, 0, 0).p.y < 2);
});

test("the edge is caught in the air (a jump that does not make it); a low step is still a step; jump lets go of the edge", () => {
  const w = mundo([[5, 0, -2, 8, 2, 2]], 4.6, 1.8);
  assert.equal(caraTrepable(w.s, fx(4.6), fx(1.8), 0), null, "too near the top for the face proper");
  assert.equal(andar(w, 20, 127, 0, 0).coronas, 1);
  const bajo = mundo([[5, 0, -2, 8, 0.4, 2]], 4.6, 0);
  for (let t = 0; t < 12; t++) { step(bajo.s, Int32Array.from([bajo.e, 127, 0, T])); assert.equal(bajo.s.trepas.length, 0); }
  assert.ok(pos(bajo.s, bajo.e).x > 5);
  const salta = mundo([[5, 0, -2, 8, 2, 2]], 4.6, 1.8);
  andar(salta, 1, 127, 0, T); step(salta.s, Int32Array.from([salta.e, -127, 0, BTN_JUMP]));
  assert.ok(getBody(salta.s, salta.e).vy > 0);
});

test("the signal for the drawing: the edge and how much is left to the top, from the position alone; null on the face, on the floor and on the top", () => {
  const { s } = mundo([BLOQUE], 4.6, 0), en = (x: number, y: number) => bordeTrepable(s, fx(x), fx(y), 0);
  assert.equal(en(4.6, 0), null); assert.equal(en(4.6, 1.5), null); assert.equal(en(5.45, 3), null); assert.equal(en(4, 2.8), null);
  assert.deepEqual(en(4.6, 2.75), { sx: 1, sz: 0, falta: fx(0.25) });
  assert.deepEqual(en(8.35, 3), { sx: -1, sz: 0, falta: 0 });
  assert.ok(en(4.6, 2.62)!.falta <= STEP_UP);
});

test("prediction: from the body of ANY tick of an up-and-down run, the same inputs give the same bytes", () => {
  const w = mundo([BLOQUE], 4.6, 0), guion = (t: number): [number, number] => (t < 40 ? [127, 0] : t < 60 ? [0, 0] : [-127, T]);
  const cuerpos = [getBody(w.s, w.e)];
  for (let t = 0; t < 140; t++) { step(w.s, Int32Array.from([w.e, guion(t)[0], 0, guion(t)[1]])); cuerpos.push(getBody(w.s, w.e)); }
  assert.equal(M(cuerpos[140].y), 0);
  for (let d = 0; d < 134; d++) {
    const o = mundo([BLOQUE], 0, 0); setBody(o.s, o.e, cuerpos[d]);
    for (let t = d; t < d + 6; t++) step(o.s, Int32Array.from([o.e, guion(t)[0], 0, guion(t)[1]]));
    assert.deepEqual(getBody(o.s, o.e), cuerpos[d + 6], `from tick ${d}`);
  }
});

test("60 bodies at random over climbable blocks, thin walls, stacks and roofs: never inside a solid, and twice the same bytes", () => {
  const cajas: Caja[] = [];
  let sem = 4242; const rnd = () => (sem = (Math.imul(sem, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 60; i++) { const x = rnd() * 24 - 12, z = rnd() * 24 - 12, y = rnd() < 0.3 ? rnd() * 3 : 0; cajas.push([x, y, z, x + 0.2 + rnd() * 3, y + 0.3 + rnd() * 3, z + 0.2 + rnd() * 3, rnd() < 0.8]); }
  const v = valores(cajas), fin: number[] = []; const base = sem; let trepados = 0, coronas = 0;
  for (let vez = 0; vez < 2; vez++) {
    sem = base; const s = createSim(64, 5), ids: number[] = [];
    setSolids(s, solidsFrom(v)); setTrepar(s, trepablesFrom(v));
    for (let i = 0; i < 60; i++) ids.push(spawnAvatar(s, i, { x: 0, z: 0, radio: 12 }));
    const inp = new Int32Array(ids.length * INPUT_STRIDE);
    ids.forEach((e, k) => { inp[k * INPUT_STRIDE] = e; inp[k * INPUT_STRIDE + 3] = T; });
    for (let t = 0; t < 5; t++) step(s, inp); // some are born inside a block: put outside, button held or not
    for (let t = 0; t < 1200; t++) {
      ids.forEach((e, k) => { if (t === 0 || rnd() < 0.04) { const a = rnd() * 6.283; inp.set([e, Math.round(Math.cos(a) * 127), Math.round(Math.sin(a) * 127), (rnd() < 0.6 ? T : 0) | (rnd() < 0.3 ? BTN_RUN : 0)], k * INPUT_STRIDE); } inp[k * 4 + 3] = (inp[k * 4 + 3] & ~BTN_JUMP) | (rnd() < 0.03 ? BTN_JUMP : 0); });
      step(s, inp);
      for (let i = 0; i < s.trepas.length; i += 5) { trepados++; if (s.trepas[i + 1] === 2) coronas++; }
      for (const e of ids) assert.equal(dentroDeSolido(s, e), false, `tick ${t}, body ${e}: ${JSON.stringify(pos(s, e))}`);
    }
    fin.push(stateHash(s));
  }
  assert.equal(fin[0], fin[1]); assert.ok(trepados > 1000 && coronas > 50, `it did climb: ${trepados}, ${coronas}`);
});

test("through a real server and page: up and back down with the button; the page predicts it without one correction, and a page cannot place itself up", () => {
  const FX = { kind: "fixed", min: -100, max: 100, step: 1 / 64 } as const; let api!: ServerApi;
  const cosas = defineFeature({ id: "cosas", version: 1, describe: "Solid things (test).", state: { describe: "Boxes.", fields: { solido: { kind: "bool", default: false }, trepable: { kind: "bool", default: false }, bx0: FX, by0: FX, bz0: FX, bx1: FX, by1: FX, bz1: FX } } });
  const inst = new Instance({ seed: 3, capacity: 4, k: 50, snapshotEvery: 2, features: [serverPart(cosas, (a) => { api = a; }), crearTrepar({ activa: true })] });
  api.state.set("b1", { solido: true, trepable: true, bx0: 5, by0: 0, bz0: -2, bx1: 8, by1: 3, bz1: 2 });
  const t = inst.join(0), s = new ClientSession(t, { features: [crearCliente().parts[0]], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
  const pump = (n: number, mx = 0, b = 0) => { for (let k = 0; k < n; k++) { s.tick(mx, 0, b); t.flush(); inst.tick(); t.flush(); } };
  pump(4); setBody(inst.sim, s.entity, { ...getBody(inst.sim, s.entity), x: fx(4.6), y: 0, z: 0 }); pump(6);
  const antes = s.stats.corrections, srv = () => pos(inst.sim, s.entity);
  pump(45, 127); assert.equal(srv().y, 3); pump(20);
  setBody((s as unknown as { local: SimState }).local, 0, { ...getBody(inst.sim, s.entity), y: fx(9) }); pump(6); // the page lies about its height
  assert.equal(srv().y, 3, "the server never took it");
  const mentira = s.stats.corrections; assert.ok(mentira > antes, "and corrected the page");
  pump(20, -127, T); assert.ok(srv().y < 3 && srv().y > 0, `coming down the face: ${srv().y}`);
  pump(60, -127, T); assert.equal(srv().y, 0); pump(4);
  assert.ok(Math.abs(s.predicho().y - srv().y) < 0.02 && Math.abs(s.predicho().x - srv().x) < 0.05);
  assert.equal(s.stats.corrections, mentira, "the way down needed no correction");
});
