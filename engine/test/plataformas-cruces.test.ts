// Platforms whose paths meet in the same tick (MIS-026): the server judges every step together, holds the one that does not fit and lets it go on later.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { actualizarSolidos, admitePlataformas, createSim, spawnAvatar, stateHash } from "../packages/sim/src/index.ts";
import { crearMovedores } from "../features/movedores/server.ts";
import { leerMovedores } from "../features/movedores/feature.ts";
import { crearCliente as movers } from "../features/movedores/client.ts";

type Box = { solido: boolean; bx0: number; by0: number; bz0: number; bx1: number; by1: number; bz1: number };
const slab = (x: number, y: number, z: number, sx = 2, sy = 0.1, sz = 2): Box =>
  ({ solido: true, bx0: x - sx / 2, by0: y - sy, bz0: z - sz / 2, bx1: x + sx / 2, by1: y, bz1: z + sz / 2 });
const key = (id: string) => `movedores:${id}`;

/** A bare simulation with these boxes, and one body at each place (none = an empty one, far away). */
function sims(boxes: Record<string, Box>, ...bodies: [number, number, number][]) {
  const sim = createSim(8, 1), set = (b: Record<string, Box>) => actualizarSolidos(sim, Object.entries(b).map(([id, v]) => [id.includes(":") ? id : key(id), v]));
  for (const [i, [x, y, z]] of bodies.entries()) { const e = spawnAvatar(sim, i); sim.tf.cols.x[e] = fx(x); sim.tf.cols.y[e] = fx(y); sim.tf.cols.z[e] = fx(z); }
  set(boxes);
  const ask = (...steps: [string, Box][]) => admitePlataformas(sim, steps.map(([id, b]) => [key(id), b] as const));
  return { sim, set, ask };
}

test("two steps into the same gap: the first one proposed goes, the other waits, whatever their keys", () => {
  const { ask } = sims({ a: slab(-1.1, 1, 0), b: slab(1.1, 1, 0) });
  const a: [string, Box] = ["a", slab(-0.95, 1, 0)], b: [string, Box] = ["b", slab(0.95, 1, 0)];
  assert.deepEqual(ask(a), [true]); assert.deepEqual(ask(b), [true]);
  assert.deepEqual(ask(a, b), [true, false]);
  assert.deepEqual(ask(b, a), [true, false]);
});

test("two thin slabs cannot swap places inside one tick, and faces that only touch do not hold anyone", () => {
  const { ask } = sims({ a: slab(0, 1, 0), b: slab(0, 1.15, 0) });
  // free at both ends of the step, but each would have to go through the other
  assert.deepEqual(ask(["a", slab(0, 1.2, 0)], ["b", slab(0, 0.95, 0)]), [false, false]);
  const side = sims({ a: slab(0, 1, 0), b: slab(2, 1, 0) });
  assert.deepEqual(side.ask(["a", slab(0, 1, 0.2)], ["b", slab(2, 1, -0.2)]), [true, true]);
});

test("a platform follows another into the place it leaves, in either order, and stops if that one is held", () => {
  const boxes = { a: slab(0, 1, 0), b: slab(2, 1, 0) };
  const a: [string, Box] = ["a", slab(0.2, 1, 0)], b: [string, Box] = ["b", slab(2.2, 1, 0)];
  const free = sims(boxes);
  assert.deepEqual(free.ask(a, b), [true, true]); assert.deepEqual(free.ask(b, a), [true, true]);
  const held = sims(boxes, [3.5, 0.5, 0]); // a bystander in front of b
  assert.deepEqual(held.ask(a, b), [false, false]); assert.deepEqual(held.ask(b, a), [false, false]);
});

test("the one in the way can always leave, even when it is proposed last", () => {
  const { ask } = sims({ a: slab(0, 1, 0), b: slab(2, 1, 0) });
  // a wants b's place now; b is leaving sideways and is not out of it yet
  assert.deepEqual(ask(["a", slab(0.2, 1, 0)], ["b", slab(2, 1, 0.2)]), [false, true]);
});

test("a passenger counts where the platform takes them, not where they were", () => {
  const boxes = { a: slab(0, 1, 0), b: slab(1.5, 2, 0) };
  const { ask } = sims(boxes, [0, 1, 0]);
  const a: [string, Box] = ["a", slab(0.1, 1, 0)], b: [string, Box] = ["b", slab(1.4, 2, 0)];
  // body at 0 (radius 0.35), b's edge at 0.5: each step fits alone, the two together would hit the passenger
  assert.deepEqual(ask(a), [true]); assert.deepEqual(ask(b), [true]);
  assert.deepEqual(ask(a, b), [true, false]); assert.deepEqual(ask(b, a), [true, false]);
  // and a slab that keeps its distance never holds the ride
  assert.deepEqual(ask(a, ["b", slab(1.6, 2, 0)]), [true, true]);
});

test("a passenger over two platforms is carried once, by the same one on both checks", () => {
  const boxes = { a: slab(-1, 1, 0), b: slab(1, 1, 0) };
  const { sim, set, ask } = sims(boxes, [0, 1, 0]);
  const next = { a: slab(-1, 1, 0.1), b: slab(1, 1, -0.1) };
  assert.deepEqual(ask(["b", next.b], ["a", next.a]), [true, true]);
  set(next);
  assert.equal(sim.tf.cols.z[0], fx(1.1) - fx(1)); assert.equal(sim.tf.cols.x[0], 0);
});

test("platforms built one inside the other are not stuck, and an unknown key is refused", () => {
  const { ask } = sims({ a: slab(0, 1, 0), b: slab(0.5, 1, 0) });
  assert.deepEqual(ask(["a", slab(-0.1, 1, 0)], ["nobody", slab(9, 1, 9)], ["b", slab(0.6, 1, 0)]), [true, false, true]);
});

test("asking changes nothing in the simulation", () => {
  const { sim, ask } = sims({ a: slab(0, 1, 0), b: slab(1.5, 2, 0) }, [0, 1, 0]);
  const hash = stateHash(sim), solids = [...sim.solids];
  ask(["a", slab(0.1, 1, 0)], ["b", slab(1.4, 2, 0)]);
  assert.equal(stateHash(sim), hash); assert.deepEqual([...sim.solids], solids);
});

// ---- the whole path: file -> feature -> instance -> wire -> client ----
const base = { nombre: "Deck", modelo: "box", tipo: "vaiven", plataforma: true, sx: 2, sy: 0.1, sz: 2, duracion: 2, espera: 1 };
const alongX = { ...base, id: "x", ax: -3, ay: 1, az: 0, bx: 3, by: 1, bz: 0 };
const alongZ = { ...base, id: "z", ax: 0, ay: 1, az: -3, bx: 0, by: 1, bz: 3 };
function world(movedores: object[]) {
  const list = leerMovedores({ movedores });
  assert.deepEqual(list.problemas, []);
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 1, features: [crearMovedores({ movedores: list.valor })] });
  const t = inst.join(0), m = movers(), s = new ClientSession(t, { features: m.parts, view: { label() {}, bounce() {}, place() {} } });
  const tick = () => { t.flush(); inst.tick(); t.flush(); };
  tick();
  const pos = inst.sim.tf.cols, e = s.entity;
  const put = (x: number, y: number, z: number) => { pos.x[e] = fx(x); pos.y[e] = fx(y); pos.z[e] = fx(z); };
  put(20, 0, 20);
  return { inst, s, pos, e, tick, put, uno: (id: string) => m.movedores.uno(id)! };
}
const overlap = (p: Record<string, unknown>, q: Record<string, unknown>) => ["x", "y", "z"].every((k) =>
  fx(Number(p[`b${k}0`])) < fx(Number(q[`b${k}1`])) && fx(Number(p[`b${k}1`])) > fx(Number(q[`b${k}0`])));
const boxOf = (inst: Instance, id: string) => [...inst.features.allState()].find(([k]) => k === key(id))![1];

test("crossing rides: one waits, resumes and both arrive; same trace every run, and file order decides who goes first", () => {
  const run = (movers: object[]) => {
    const w = world(movers), trace: number[][] = [], arrivals = { x: 0, z: 0 }, waited = { x: 0, z: 0 };
    for (let i = 0; i < 600; i++) {
      const before = { x: w.uno("x"), z: w.uno("z") }, px = before.x.x, pz = before.z.z, lx = before.x.lado, lz = before.z.lado, mx = before.x.marcha, mz = before.z.marcha;
      w.tick();
      const x = w.uno("x"), z = w.uno("z");
      assert.ok(!overlap(boxOf(w.inst, "x"), boxOf(w.inst, "z")), `overlap at tick ${i}`);
      assert.ok(Math.abs(x.x - px) < 0.16 && Math.abs(z.z - pz) < 0.16, "a wait never ends in a leap");
      if (lx === "entre" && x.lado !== "entre") arrivals.x++;
      if (lz === "entre" && z.lado !== "entre") arrivals.z++;
      if (mx && x.marcha && x.x === px) waited.x++;
      if (mz && z.marcha && z.z === pz) waited.z++;
      trace.push([x.x, z.z]);
    }
    return { trace, arrivals, waited, hash: stateHash(w.inst.sim) };
  };
  const one = run([alongX, alongZ]), other = run([alongZ, alongX]);
  assert.deepEqual(run([alongX, alongZ]), one);
  for (const r of [one, other]) assert.ok(r.arrivals.x >= 4 && r.arrivals.z >= 4, JSON.stringify(r.arrivals));
  const first = (r: typeof one) => r.trace.find(([x, z]) => x !== z)!;
  assert.ok(first(one)[0] > first(one)[1]); assert.ok(first(other)[1] > first(other)[0]);
});

test("a passenger rides through a crossing without drift, and the page agrees at every tick", () => {
  for (const order of [[alongX, alongZ], [alongZ, alongX]]) {
    const w = world(order);
    w.put(-3, 1, 0);
    let travelled = 0;
    for (let i = 0; i < 300; i++) {
      w.tick(); w.s.tick(0, 0);
      const x = w.uno("x").x;
      travelled = Math.max(travelled, x);
      assert.ok(Math.abs(w.pos.x[w.e] - fx(x)) <= 64, `drift at tick ${i}`); // the box's rounding, under 1 mm
      assert.equal(w.pos.y[w.e], fx(1)); assert.equal(w.pos.z[w.e], 0);
      assert.equal(w.s.selfPosition(1).x, fxToFloat(w.pos.x[w.e]));
    }
    assert.equal(travelled, 3);
  }
});

test("a crossing slab at body height waits for the passenger to go by and then takes its turn", () => {
  const w = world([{ ...alongZ, ay: 2, by: 2 }, alongX]);
  w.put(-3, 1, 0);
  let past = false;
  for (let i = 0; i < 400; i++) {
    w.tick();
    const b = boxOf(w.inst, "z"), { x, y, z } = w.pos, r = fx(0.35), e = w.e;
    const hit = x[e] + r > fx(Number(b.bx0)) && x[e] - r < fx(Number(b.bx1)) && z[e] + r > fx(Number(b.bz0)) && z[e] - r < fx(Number(b.bz1)) &&
      y[e] < fx(Number(b.by1)) && y[e] + fx(1.7) > fx(Number(b.by0));
    assert.ok(!hit, `the slab went through the passenger at tick ${i}`);
    if (w.uno("z").lado === "b") past = true;
  }
  assert.ok(past);
});

test("a person in the way holds the crossing; when they leave, both rides finish", () => {
  const w = world([alongX, alongZ]);
  w.put(0, 0, 0); // standing on the ground in the middle
  for (let i = 0; i < 200; i++) w.tick();
  const x = w.uno("x"), z = w.uno("z"), at = [x.x, z.z];
  assert.deepEqual([x.lado, z.lado, x.marcha, z.marcha], ["entre", "entre", true, true]);
  for (let i = 0; i < 20; i++) w.tick();
  assert.deepEqual([w.uno("x").x, w.uno("z").z], at);
  w.put(20, 0, 20);
  const done = new Set<string>();
  for (let i = 0; i < 200; i++) { w.tick(); for (const id of ["x", "z"]) if (w.uno(id).lado === "b") done.add(id); }
  assert.deepEqual([...done].sort(), ["x", "z"]);
});

test("head-on rides on one line stop face to face: neither goes through the other", () => {
  const w = world([alongX, { ...alongX, id: "z", ax: 3, bx: -3 }]);
  for (let i = 0; i < 200; i++) { w.tick(); assert.ok(!overlap(boxOf(w.inst, "x"), boxOf(w.inst, "z"))); }
  assert.ok(w.uno("x").marcha && w.uno("z").marcha);
  assert.ok(w.uno("z").x - w.uno("x").x < 2.31);
});
