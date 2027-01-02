// movedores: the server contract, driven with raw intents and a stand-in for the cable's «mueve» door (no client part). The pose maths,
// the ride's publishing rate, the file reader, the step type and the cable's `lado` are in test/movedores.test.ts, test/movedor-paso.test.ts
// and test/cable-mueve-lado.test.ts; here the edges: every refusal of `activa` says why to the asker only and moves nothing, the rate limit,
// the cable's door ignoring what is not for it, a mover that starts at B, and who hears an arrival.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerPart } from "../packages/feature/src/index.ts";
import { crearMovedores } from "../features/movedores/server.ts";
import type { MovedorFichero } from "../features/movedores/feature.ts";

type Ev = { event: string; msg: Record<string, unknown> };
const BASE = { modelo: "hash-de-prueba", sx: 1, sy: 1, sz: 1, espera: 0, radio: 2.5, empiezaEn: "a" as const, arx: 0, ary: 0, arz: 0, brx: 0, bry: 0, brz: 0 };
const PUERTA: MovedorFichero = { ...BASE, id: "puerta", nombre: "Puerta", tipo: "interruptor", ax: 0, ay: 0, az: 0, bx: 2, by: 0, bz: 0, duracion: 1, evento: "puerta-llega" };
const PLATA: MovedorFichero = { ...BASE, id: "plata", nombre: "Plataforma", tipo: "vaiven", ax: 0, ay: 0, az: 5, bx: 0, by: 4, bz: 5, duracion: 2, espera: 50, evento: "plata-llega" };
const LEVA: MovedorFichero = { ...BASE, id: "leva", nombre: "Leva", tipo: "interruptor", empiezaEn: "b", ax: 0, ay: 0, az: -5, bx: 3, by: 0, bz: -5, duracion: 0.5, evento: "leva-llega" };
const RUEDA: MovedorFichero = { ...BASE, id: "rueda", nombre: "Rueda", tipo: "paso", ax: 0, ay: 1, az: 8, bx: 0, by: 0, bz: 0, duracion: 0.5, prz: 30, evento: "rueda-gira" };

/** Stands in for the cable: hears each arrival, and `soltar` fires the «accion» event the real cable's trigger fires. */
const cable = (oidos: Record<string, unknown>[]): ServerPart[] => [
  serverPart(defineFeature({ id: "cable-prueba", version: 1, level: "base", describe: "hears arrivals", intents: {}, events: {} }), (api) => { api.listen("movedores", "llegada", (m) => { oidos.push({ ...m }); return true; }); }),
  serverPart(defineFeature({
    id: "disparadores", version: 1, level: "base", describe: "stand-in for the cable's trigger",
    intents: { soltar: { describe: "test: fire an action", spoken: "soltar", fields: { accion: { describe: "test field", kind: "text", maxBytes: 16 }, objeto: { describe: "test field", kind: "text", maxBytes: 16 }, lado: { describe: "test field", kind: "text", maxBytes: 4, default: "" } } } },
    events: { accion: { describe: "an action fired", fields: { accion: { kind: "text", maxBytes: 16 }, objeto: { kind: "text", maxBytes: 16 }, lado: { kind: "text", maxBytes: 4, default: "" } }, announce: "silent" } },
  }), (api) => { api.on("soltar", (_e, m) => { api.emit("accion", { accion: String(m.accion), objeto: String(m.objeto), lado: String(m.lado ?? "") }, "server"); }); }),
];

function mundo(n: number, lista: MovedorFichero[] = [PUERTA, PLATA, LEVA, RUEDA]) {
  const log: string[] = [], oidos: Record<string, unknown>[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearMovedores({ movedores: lista }), ...cable(oidos)], log: (l) => log.push(l) });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), ev: Ev[] = [];
    const s = new ClientSession(t, {});
    s.features.tap((f, event, msg) => { if (f === "movedores") ev.push({ event, msg: msg as Record<string, unknown> }); });
    return { t, s, ev };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const est = (k: string) => new Map(inst.features.allState()).get(`movedores:${k}`) as Record<string, unknown> | undefined;
  const pose = (k: string) => { const e = est(k)!; return [e.x, e.y, e.z, e.ry, e.rz, e.lado, e.marcha, e.pasos]; };
  const suelta = (accion: string, objeto: unknown, lado?: unknown) => { pages[0].s.features.send("disparadores", "soltar", { accion, objeto, ...(lado === undefined ? {} : { lado }) } as never); pump(2); };
  pump(3);
  return { inst, pages, pump, place, est, pose, suelta, log, oidos };
}
const activa = (p: { s: ClientSession }, id: unknown) => { try { p.s.features.send("movedores", "activa", { id } as never); } catch { /* refused before sending: also fine */ } };
const motivos = (p: { ev: Ev[] }) => p.ev.filter((x) => x.event === "rechazado").map((x) => String(x.msg.motivo));

test("movedores contract: `activa` that cannot be done says why to the asker only, and moves nothing", () => {
  const W = mundo(2); const [a, otro] = W.pages;
  W.place(a, 1, 1); W.place(otro, 1, 2); W.pump(12);
  const antes = [W.pose("puerta"), W.pose("plata"), W.pose("rueda")];
  activa(a, "nada"); W.pump(30);
  activa(a, ""); W.pump(30);
  activa(a, 7); W.pump(30);
  activa(a, "x".repeat(40)); W.pump(30);
  assert.ok(motivos(a).length >= 2 && motivos(a).every((m) => /No hay ningún movedor/.test(m)), motivos(a).join(" | "));
  activa(a, "plata"); W.pump(30);
  assert.match(motivos(a).at(-1)!, /se mueve solo \(vaiven\); no se activa/);
  activa(a, "rueda"); W.pump(30);
  assert.match(motivos(a).at(-1)!, /Acércate a Rueda para usarlo/, "8 m away");
  W.place(a, 0, 1); W.pump(12);
  assert.deepEqual([W.pose("puerta"), W.pose("plata")], [antes[0], antes[1]], "nothing moved");
  assert.deepEqual(motivos(otro), [], "only the asker is told");
  assert.deepEqual(W.oidos, [], "and the cable heard nothing");
  assert.equal(W.est("rueda")!.pasos, 0);
});

test("movedores contract: a second order mid-ride is refused with a reason; an arrival is heard once; then it goes back", () => {
  const W = mundo(1); const [a] = W.pages;
  W.place(a, 1, 1); W.pump(12);
  activa(a, "puerta"); W.pump(3);
  assert.equal(W.est("puerta")!.marcha, true);
  activa(a, "puerta"); W.pump(3);
  assert.match(motivos(a).join(" "), /Puerta ya se está moviendo/);
  W.pump(30);
  assert.deepEqual(W.pose("puerta").slice(0, 3).concat(W.pose("puerta").slice(5)), [2, 0, 0, "b", false, 0]);
  assert.deepEqual(W.oidos.map((o) => [o.evento, o.lado]), [["puerta-llega", "b"]], "heard once, on arrival");
  activa(a, "puerta"); W.pump(30);
  assert.equal(W.est("puerta")!.lado, "a");
  assert.equal(W.oidos.length, 2);
});

test("movedores contract: the rate limit holds — a flood in one instant gets the burst of 4 to the server, the rest never arrive", () => {
  const W = mundo(1, [PUERTA]); const [a] = W.pages;
  W.place(a, 1, 1); W.pump(12);
  for (let i = 0; i < 12; i++) activa(a, "puerta");
  W.pump(3);
  assert.equal(motivos(a).length, 3, "1 started the ride, 3 more reached the server (burst 4) and were refused");
  W.pump(30);
  assert.equal(W.oidos.length, 1, "one ride, one arrival");
});

test("movedores contract: a mover declared at B starts there, and its first order takes it to A", () => {
  const W = mundo(1); const [a] = W.pages;
  W.place(a, 3, -4); W.pump(12);
  assert.deepEqual(W.pose("leva").slice(0, 3).concat(W.pose("leva").slice(5)), [3, 0, -5, "b", false, 0]);
  activa(a, "leva"); W.pump(30);
  assert.deepEqual(W.pose("leva").slice(0, 3).concat(W.pose("leva").slice(5)), [0, 0, -5, "a", false, 0]);
  assert.deepEqual(W.oidos.map((o) => [o.evento, o.lado]), [["leva-llega", "a"]]);
});

test("movedores contract: the cable's door moves from anywhere, only for «mueve» on a mover it owns, and says why not in the log", () => {
  const W = mundo(1); const [a] = W.pages;
  W.place(a, 500, 500); W.pump(12); // far from everything: the door has no distance rule
  W.suelta("mueve", "puerta"); W.pump(30);
  assert.equal(W.pose("puerta")[5], "b");
  W.suelta("enciende", "puerta"); W.pump(30);
  assert.equal(W.pose("puerta")[5], "b", "another action is not ours");
  W.suelta("mueve", "nada"); W.pump(3);
  assert.equal(W.log.filter((l) => l.includes("[movedores] mueve")).length, 0, "an object that is not a mover is left to others, silently");
  W.suelta("mueve", "puerta", "c"); W.pump(30);
  assert.equal(W.pose("puerta")[5], "a", "a side that is neither a nor b alternates, as without one");
  W.suelta("mueve", "puerta"); W.pump(2); W.suelta("mueve", "puerta"); W.pump(2);
  assert.ok(W.log.some((l) => /mueve «puerta»: ya se está moviendo/.test(l)), W.log.join(" | "));
  W.pump(30);
  assert.equal(W.pose("puerta")[5], "b", "the second order mid-ride did not queue a third ride");
  W.suelta("mueve", "plata"); W.pump(2);
  assert.ok(W.log.some((l) => /mueve «plata»: es vaiven, se mueve solo/.test(l)));
  assert.equal(W.est("plata")!.marcha, false, "a vaiven is not started by the door");
});

test("movedores contract: the cable's door gives a step mover one step per order, and the arrival carries the count to the cable", () => {
  const W = mundo(1); const [a] = W.pages;
  W.place(a, 500, 500); W.pump(12);
  W.suelta("mueve", "rueda"); W.pump(20);
  W.suelta("mueve", "rueda"); W.pump(20);
  assert.equal(W.est("rueda")!.pasos, 2);
  assert.equal(W.est("rueda")!.rz, 60);
  assert.deepEqual(W.oidos.map((o) => [o.evento, o.paso]), [["rueda-gira", 1], ["rueda-gira", 2]]);
});

test("movedores contract: an arrival is told to who is near, not to who is far", () => {
  const W = mundo(2); const [cerca, lejos] = W.pages;
  W.place(cerca, 1, 1); W.place(lejos, 900, 900); W.pump(12);
  activa(cerca, "puerta"); W.pump(30);
  assert.equal(cerca.ev.filter((x) => x.event === "llegada").length, 1);
  assert.deepEqual([cerca.ev.find((x) => x.event === "llegada")!.msg.evento, cerca.ev.find((x) => x.event === "llegada")!.msg.lado], ["puerta-llega", "b"]);
  assert.equal(lejos.ev.filter((x) => x.event === "llegada").length, 0, "far: not told");
});
