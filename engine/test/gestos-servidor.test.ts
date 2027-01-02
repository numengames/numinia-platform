// gestos: the server contract, headless (in-memory world, pages pumped by ticks). Intent `hacer { gesto }` -> event `hecho { quien, gesto }`
// to everyone within ALCANCE_M of the asker (the asker too). Pinned here: a listed gesture is heard near and not far; «parar» is a gesture;
// a gesture outside the closed list is refused with no event; WHO did it comes from the connection, never from the message; the rate limit holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import gestosServer, { ALCANCE_M } from "../features/gestos/server.ts";
import gestosClient from "../features/gestos/client.ts";
import { gestos, GESTOS } from "../features/gestos/feature.ts";

function mundo(n: number) {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [gestosServer], log: (l) => log.push(l) });
  const oido: { quien: number; gesto: string }[][] = [];
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), mine: { quien: number; gesto: string }[] = []; oido.push(mine);
    const s = new ClientSession(t, { features: [gestosClient] });
    s.features.tap((f, e, m) => { if (f === "gestos" && e === "hecho") mine.push({ quien: Number(m.quien), gesto: String(m.gesto) }); });
    return { t, s };
  });
  const pump = (k = 2) => { for (let i = 0; i < k; i++) { for (const p of gente) p.t.flush(); inst.tick(); for (const p of gente) p.t.flush(); } };
  const poner = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  pump(2);
  return { inst, gente, oido, pump, poner, log };
}

test("gestos: the declaration meets the plug's rules and offers a closed list that includes «parar»", () => {
  assert.deepEqual(gestos.issues, []);
  assert.ok(GESTOS.length > 1);
  assert.ok(GESTOS.includes("parar"));
  assert.equal(new Set(GESTOS).size, GESTOS.length, "no repeated gesture");
});

test("gestos: a listed gesture is heard by the asker and by whoever is within range, not by who is beyond it", () => {
  const W = mundo(3);
  const [a, b, c] = W.gente;
  W.poner(a, 0, 0); W.poner(b, ALCANCE_M - 2, 0); W.poner(c, ALCANCE_M + 5, 0);
  W.pump(2);
  const gesto = GESTOS.find((g) => g !== "parar")!;
  a.s.features.send("gestos", "hacer", { gesto }); W.pump(3);
  assert.deepEqual(W.oido[0], [{ quien: a.s.entity, gesto }], "the asker hears it too");
  assert.deepEqual(W.oido[1], [{ quien: a.s.entity, gesto }], "near");
  assert.deepEqual(W.oido[2], [], "far: nothing");
});

test("gestos: «parar» is a gesture like any other and reaches the same people", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 3, 0); W.pump(2);
  a.s.features.send("gestos", "hacer", { gesto: "parar" }); W.pump(3);
  assert.deepEqual(W.oido[1], [{ quien: a.s.entity, gesto: "parar" }]);
});

test("gestos: a gesture outside the closed list is refused and nobody hears anything", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 3, 0); W.pump(2);
  for (const malo of ["volar", "", "SALUDAR", 7, null, { x: 1 }]) {
    try { a.s.features.send("gestos", "hacer", { gesto: malo as never }); } catch { /* a page may refuse before sending: also fine */ }
    W.pump(2);
  }
  assert.deepEqual(W.oido, [[], []]);
});

test("gestos: who did it comes from the connection — a message naming someone else changes nothing", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 3, 0); W.pump(2);
  const gesto = GESTOS.find((g) => g !== "parar")!;
  a.s.features.send("gestos", "hacer", { gesto, quien: b.s.entity } as never); W.pump(3);
  for (const lista of W.oido) for (const h of lista) assert.equal(h.quien, a.s.entity, "always the sender");
  assert.equal(W.oido[1].length, 1);
});

test("gestos: the rate limit holds — a flood in one instant lets only the burst through", () => {
  const W = mundo(2);
  const [a, b] = W.gente;
  W.poner(a, 0, 0); W.poner(b, 3, 0); W.pump(2);
  const gesto = GESTOS.find((g) => g !== "parar")!;
  for (let i = 0; i < 20; i++) a.s.features.send("gestos", "hacer", { gesto });
  W.pump(3);
  const burst = gestos.intents!.hacer.rate!.burst;
  assert.ok(W.oido[1].length >= 1 && W.oido[1].length <= burst, `heard ${W.oido[1].length}, burst ${burst}`);
});
