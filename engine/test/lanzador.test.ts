// lanzador: the sideways boost of a launch pad (a pad with `empuje` + direction `dx`, `dz` in trampolines.json). Same piece as the jump
// pad (features/trampolin), same switch; the push is decided INSIDE the simulation step with integers (no trigonometry), so a replay
// and the owner's prediction agree. Headless: real Instance, real sim.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { IMPULSO_MAX, PAD_STRIDE, padsFrom, onFloor } from "../packages/sim/src/index.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { EMPUJE_MAX_M_S, trampolin } from "../features/trampolin/feature.ts";
import { crearTrampolin, leerTrampolines } from "../features/trampolin/server.ts";
import { crearCliente } from "../features/trampolin/client.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
type Pad = Record<string, unknown>;

function mundo(plataformas: Pad[]) {
  const leido = leerTrampolines({ plataformas });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearEntorno({ schema: "numinia-engine/entorno@1", suelo: { tipo: "hierba" } }), crearTrampolin(leido?.valor ?? null)], log: () => {}, identitySign: sign });
  const t = inst.join(0), p = crearCliente(), eventos: { e: string; m: Record<string, unknown> }[] = [];
  const s = new ClientSession(t, { features: [p.parts[0]], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, place() {}, tag() {} } });
  s.features.tap((f, e, m) => { if (f === "trampolin") eventos.push({ e, m: m as Record<string, unknown> }); });
  const pump = (n = 1) => { for (let k = 0; k < n; k++) { t.flush(); s.tick(0, 0); inst.tick(); t.flush(); } };
  const pos = () => ({ x: fxToFloat(inst.sim.tf.cols.x[s.entity]), y: fxToFloat(inst.sim.tf.cols.y[s.entity]), z: fxToFloat(inst.sim.tf.cols.z[s.entity]) });
  pump(3);
  return { inst, s, pump, pos, eventos, leido };
}
/** Stand on the pad at (x, z) and run; return the end position, the apex and the ticks it took to come to rest on the ground. */
function pisar(plataformas: Pad[], x: number, z: number, ticks = 200) {
  const W = mundo(plataformas);
  W.inst.sim.tf.cols.x[W.s.entity] = fx(x); W.inst.sim.tf.cols.z[W.s.entity] = fx(z);
  let max = 0;
  for (let k = 0; k < ticks; k++) { W.pump(1); const h = W.pos().y; if (h > max) max = h; }
  return { ...W, fin: W.pos(), max, hash: W.inst.hash() };
}

test("lanzador: the declaration still meets the plug's rules and its cap is the simulation's push cap", () => {
  assert.equal(trampolin.id, "trampolin");
  assert.ok(trampolin.events?.impulsado, "the boost has its own announce (text + sound)");
  assert.equal(EMPUJE_MAX_M_S, fxToFloat(IMPULSO_MAX), "same cap as ORDER_EMPUJAR");
});

test("lanzador: a flat boost pad (height 0) pushes along its direction, does not lift, and the push is about speed × 0.4 m", () => {
  const r = pisar([{ id: "b", x: 10, z: 10, altura: 0, empuje: 10, dx: 1, dz: 0 }], 10, 10);
  assert.ok(r.max < 0.1, `no lift: apex ${r.max.toFixed(2)} m`);
  const dx = r.fin.x - 10, dz = r.fin.z - 10;
  assert.ok(dx > 3 && dx < 5, `10 m/s along +x moves ~4 m: ${dx.toFixed(2)}`);
  assert.ok(Math.abs(dz) < 0.05, `no sideways drift: ${dz.toFixed(3)}`);
  assert.ok(r.eventos.some((v) => v.e === "impulsado" && v.m.empuje === 10), "the person is told (announce)");
  assert.equal(r.eventos.some((v) => v.e === "lanzado"), false);
});

test("lanzador: the direction is any vector (3,4 → 0.6, 0.8); a diagonal moves along it with no trigonometry", () => {
  const r = pisar([{ id: "b", x: 0, z: 0, altura: 0, empuje: 10, dx: 3, dz: 4 }], 0, 0);
  const l = Math.hypot(r.fin.x, r.fin.z);
  assert.ok(l > 3 && l < 5, `length ${l.toFixed(2)}`);
  assert.ok(Math.abs(r.fin.x / l - 0.6) < 0.02 && Math.abs(r.fin.z / l - 0.8) < 0.02, `heading ${(r.fin.x / l).toFixed(3)}, ${(r.fin.z / l).toFixed(3)}`);
  const t = padsFrom([["trampolin:b", { x: 0, y: 0, z: 0, radio: 1, altura: 0, empuje: 10, dx: 0.6, dz: 0.8 }]])!.pads;
  assert.equal(t.length, PAD_STRIDE);
  assert.equal(t[4], 0, "no vertical part");

  assert.ok(t[5] > 0 && t[6] > t[5], "ix < iz for (0.6, 0.8)");
});

test("lanzador: height and boost together — you rise to the height and the sideways push is the same as a flat boost of the same strength", () => {
  const plana = pisar([{ id: "b", x: 5, z: 5, altura: 0, empuje: 8, dx: 0, dz: -1 }], 5, 5);
  const alta = pisar([{ id: "b", x: 5, z: 5, altura: 3, empuje: 8, dx: 0, dz: -1 }], 5, 5);
  assert.ok(alta.max > 2.7 && alta.max < 3.3, `apex ${alta.max.toFixed(2)}`);
  assert.ok(Math.abs((5 - alta.fin.z) - (5 - plana.fin.z)) < 0.15 && 5 - plana.fin.z > 2.8, `the push decays the same in the air (${(5 - alta.fin.z).toFixed(2)} vs ${(5 - plana.fin.z).toFixed(2)})`);
  assert.ok(alta.eventos.some((v) => v.e === "impulsado" && v.m.altura === 3 && v.m.empuje === 8));
});

test("lanzador: one push per touch (cooldown) and the same run twice is bit for bit", () => {
  const a = pisar([{ id: "b", x: 10, z: 10, altura: 0, empuje: 6, dx: 1, dz: 0 }], 10, 10);
  const b = pisar([{ id: "b", x: 10, z: 10, altura: 0, empuje: 6, dx: 1, dz: 0 }], 10, 10);
  assert.equal(a.hash, b.hash);
  assert.equal(a.eventos.filter((v) => v.e === "impulsado").length, 1, "pushed out of the disc, so once");
});

test("lanzador: wrong lines are left out with their reason; the old format (height only) is unchanged", () => {
  const l = leerTrampolines({ plataformas: [
    { id: "a", x: 1, z: 1, empuje: 5 }, { id: "b", x: 1, z: 1, empuje: 25, dx: 1, dz: 0 }, { id: "c", x: 1, z: 1, altura: 0 },
    { id: "d", x: 1, z: 1, empuje: 5, dx: "x", dz: 0 }, { id: "e", x: 1, z: 1, altura: 5 }, { id: "f", x: 1, z: 1, altura: 0, empuje: 4, dx: -2, dz: 0 }] })!;
  assert.deepEqual(l.valor.plataformas!.map((p) => p.id), ["e", "f"]);
  assert.equal(l.problemas.length, 4);
  assert.ok(l.problemas.some((p) => /empuje.*0 a 20/.test(p)) && l.problemas.some((p) => /dirección/.test(p)));
  const e = l.valor.plataformas![0], f = l.valor.plataformas![1];
  assert.deepEqual(e, { id: "e", x: 1, y: 0, z: 1, radio: 1.2, altura: 5, etiqueta: "Plataforma de salto 1" }, "a height-only pad keeps its old shape");
  assert.deepEqual([f.empuje, f.dx, f.dz, f.altura], [4, -1, 0, 0], "direction stored as a unit vector");
  assert.equal(f.etiqueta, "Plataforma de impulso 2");
});

test("lanzador (R-1): a world whose ONLY change is trampolines.json with a boost pad shows its card and pushes whoever steps on it; without the file the fingerprint is the old one", () => {
  const ficheros: Record<string, unknown> = { "trampolines.json": { plataformas: [{ id: "b", x: 4, z: 6, empuje: 9, dx: 0, dz: 1, etiqueta: "Boost" }] } };
  const crear = (f: Record<string, unknown>) => { const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: conMundo(funciones, (n) => f[n], () => {}), log: () => {}, identitySign: sign }); const t = inst.join(0); const s = new ClientSession(t, { identity: keeper(), features: paginas }); return { inst, t, s }; };
  const W = crear(ficheros);
  for (let i = 0; i < 4; i++) { W.t.flush(); W.inst.tick(); W.t.flush(); }
  const v = W.s.features.stateOf("trampolin").get("b")!;
  assert.deepEqual([v.empuje, v.dx, v.dz], [9, 0, 1]);
  W.inst.sim.tf.cols.x[W.s.entity] = fx(4); W.inst.sim.tf.cols.z[W.s.entity] = fx(6);
  for (let i = 0; i < 120; i++) { W.t.flush(); W.s.tick(0, 0); W.inst.tick(); W.t.flush(); }
  assert.ok(fxToFloat(W.inst.sim.tf.cols.z[W.s.entity]) > 8.5, "pushed along +z");
  assert.ok(onFloor(W.inst.sim, W.s.entity));
  const huella = (f: Record<string, unknown>) => { const w = crear(f); for (let i = 0; i < 40; i++) { w.t.flush(); w.inst.tick(); w.t.flush(); } return w.inst.hash(); };
  assert.equal(huella({}), huella({ "trampolines.json": { activa: false, plataformas: [] } }));
});
