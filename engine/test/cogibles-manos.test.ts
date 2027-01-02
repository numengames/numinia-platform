// COG1: pick-up with a tap and two hands. Server rules, headless: a world with `manos: 2` lets a person hold two one-hand things
// (right hand, then left) or one two-hand thing; taking another when it does not fit drops the OLDEST at your feet in the same
// event; a doubled press right after a take is ignored with no error; a world without `manos` keeps the old single hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { cogibles } from "../features/cogibles/feature.ts";
import { crearCogibles, leerCosa } from "../features/cogibles/server.ts";
import type { Cosa } from "../features/cogibles/server.ts";
import { crearCliente } from "../features/cogibles/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const A: Cosa = { id: "a", nombre: "Alfa", x: 0, z: 0 };
const B: Cosa = { id: "b", nombre: "Beta", x: 1, z: 0 };
const C: Cosa = { id: "c", nombre: "Gamma", x: 0, z: 1 };
const GRANDE: Cosa = { id: "grande", nombre: "Caja grande", x: 1, z: 1, manos: 2, escala: 1 };

type Vista = { lleva: Array<[number, string | null, string | undefined]> };
function mundo(cosas: Cosa[], manos?: unknown) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearCogibles({ cosas, manos })], log: () => {}, identitySign: sign });
  const t = inst.join(0), c = crearCliente(), vista: Vista = { lleva: [] };
  const s = new ClientSession(t, { identity: keeper(), features: c.parts, view: { label() {}, bounce() {}, place() {}, lleva: (e, p, r) => { vista.lleva.push([e, p ? p.nombre ?? "" : null, r]); } } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  const place = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); };
  const toma = (id: string) => { assert.ok(c.cogibles.coger(id).ok); pump(3); pump(10); };
  const ev = (nombre: string) => s.features.log.filter((l) => l.feature === "cogibles" && l.event === nombre);
  pump(3); place(0.5, 0.5); pump(4);
  return { inst, s, c: c.cogibles, pump, place, toma, ev, vista };
}
const mano = (m: ReturnType<typeof mundo>, id: string) => Number(m.c.lista().find((x) => x.id === id)?.mano);

test("COG1: the card is a tap (no hold) and a thing says how many hands it needs", () => {
  assert.deepEqual(cogibles.issues, []);
  assert.equal(cogibles.state?.card?.interact?.hold, undefined);
  assert.equal((leerCosa({ id: "x", x: 0, z: 0 }) as Cosa).manos, 1, "default one hand");
  assert.equal((leerCosa({ id: "x", x: 0, z: 0, manos: 2 }) as Cosa).manos, 2);
  assert.equal((leerCosa({ id: "x", x: 0, z: 0, manos: 7 }) as Cosa).manos, 1, "anything else is one hand");
});

test("COG1: two one-hand things go right hand then left; both are drawn, each in its own hand", () => {
  const m = mundo([A, B, C], 2);
  m.toma("a"); m.toma("b");
  assert.deepEqual(m.c.mias().sort(), ["a", "b"]);
  assert.deepEqual([mano(m, "a"), mano(m, "b")], [0, 1]);
  const dibujos = m.vista.lleva.filter((l) => l[1] !== null);
  assert.deepEqual(dibujos.map((l) => [l[1], l[2]]), [["Alfa", undefined], ["Beta", "izquierda"]]);
  assert.match(String(m.ev("cambio").at(-1)?.msg.texto), /coge Beta con la mano izquierda/);
});

test("COG1: a third thing drops the oldest at your feet and takes the new one, with ONE event", () => {
  const m = mundo([A, B, C], 2);
  m.toma("a"); m.toma("b");
  const antes = m.ev("cambio").length;
  m.toma("c");
  assert.deepEqual(m.c.mias().sort(), ["b", "c"]);
  assert.equal(m.ev("cambio").length, antes + 1, "one intent, one announcement");
  assert.match(String(m.ev("cambio").at(-1)?.msg.texto), /suelta Alfa y coge Gamma/);
  assert.equal(mano(m, "c"), 0, "the freed right hand takes it");
  const alfa = m.c.lista().find((x) => x.id === "a")!;
  assert.equal(alfa.portador, -1);
  assert.ok(Math.abs(alfa.x - 0.5) < 0.2 && Math.abs(alfa.z - 0.5) < 0.2, "it lies where you stand");
  assert.ok(alfa.radio > 0, "and can be picked again");
});

test("COG1: a two-hand thing fills both hands and drops everything held; taking a one-hand thing drops it", () => {
  const m = mundo([A, B, GRANDE], 2);
  m.toma("a"); m.toma("b");
  m.toma("grande");
  assert.deepEqual(m.c.mias(), ["grande"], "both one-hand things dropped");
  assert.equal(mano(m, "grande"), 0);
  assert.match(String(m.ev("cambio").at(-1)?.msg.texto), /suelta Alfa y Beta y coge Caja grande con las dos manos/);
  m.toma("a");
  assert.deepEqual(m.c.mias(), ["a"], "the big one made way");
  assert.equal(m.c.lista().find((x) => x.id === "grande")!.portador, -1);
});

test("COG1: «soltar» without an id drops the last one taken; a throw without an id uses the right hand's", () => {
  const m = mundo([A, B], 2);
  m.toma("a"); m.toma("b");
  assert.ok(m.c.soltar().ok); m.pump(3);
  assert.deepEqual(m.c.mias(), ["a"], "the last taken (left) went");
  m.toma("b");
  m.c.apuntar = () => ({ x: 1, y: 0.3, z: 0 });
  assert.ok(m.c.lanzarYa().ok); m.pump(3);
  assert.deepEqual(m.c.mias(), ["b"], "the right hand's («a») flew");
});

test("COG1: a doubled press on what you just took is ignored without an error; later it still says so", () => {
  const m = mundo([A], 2);
  assert.ok(m.c.coger("a").ok); m.pump(3);
  assert.ok(m.c.coger("a").ok); m.pump(3);
  assert.equal(m.ev("rechazado").length, 0, "no error for the doubled press");
  m.pump(20);
  m.c.coger("a"); m.pump(3);
  assert.match(String(m.ev("rechazado").at(-1)?.msg.motivo), /Ya llevas Alfa/);
});

test("COG1: a world without `manos` keeps one hand: the second is refused, and a two-hand thing is just one thing", () => {
  const m = mundo([A, B, GRANDE]);
  m.toma("a");
  m.c.coger("b"); m.pump(3);
  assert.match(String(m.ev("rechazado").at(-1)?.msg.motivo), /Ya llevas algo/);
  assert.deepEqual(m.c.mias(), ["a"]);
  assert.ok(m.vista.lleva.every((l) => l[2] === undefined), "nothing is drawn in the left hand");
});

test("COG1: leaving a hand with the swap clears only that hand's drawing", () => {
  const m = mundo([A, B, C], 2);
  m.toma("a"); m.toma("b"); m.toma("c");
  const vivos = new Map<string, string>(); // slot → name drawn now
  for (const [, n, r] of m.vista.lleva) { if (n) vivos.set(r ?? "derecha", n); else vivos.delete(r ?? "derecha"); }
  assert.deepEqual([...vivos].sort(), [["derecha", "Gamma"], ["izquierda", "Beta"]]);
});
