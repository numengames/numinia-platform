// misiones@16 `catalogo`: what the world offers each person, over the real plug with TWO players. Each one hears only
// the adventures THEY may take now; accepting one takes it out of THEIR catalogue and never out of the other's; the rows
// carry id, title, step count and the first giver, nothing about any person.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { lectorAventura } from "../packages/server/src/aventura.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { keeper } from "./util/base.ts";

const leer = lectorAventura(new URL("../aventuras/ejemplo", import.meta.url).pathname);
const EJEMPLO = { misiones: leer("misiones"), pnj: leer("pnj"), cosas: leer("cosas") };

function plaza(aventura: { misiones: unknown; pnj: unknown; cosas: unknown } = EJEMPLO) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: aventura as typeof EJEMPLO }), log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), now: () => Date.parse("2026-12-09T12:00:00Z") });
  const paginas: { s: ClientSession; t: ReturnType<Instance["join"]>; m: ReturnType<typeof crearCliente>["misiones"] }[] = [];
  const entra = () => {
    const t = inst.join(paginas.length), cli = crearCliente();
    const s = new ClientSession(t, { identity: keeper(), features: cli.parts, view: { label() {}, bounce() {}, tag() {}, here: () => ({ x: 0, y: 0, z: 0 }), place() {} } });
    const p = { s, t, m: cli.misiones };
    paginas.push(p);
    return p;
  };
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { for (const p of paginas) p.t.flush(); inst.tick(); for (const p of paginas) p.t.flush(); } };
  const ir = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  return { entra, pump, ir };
}
const ids = (m: ReturnType<typeof crearCliente>["misiones"]) => m.catalogo().map((f) => f.mision).sort();

test("catalogo: two players start with the same offers: id, title, steps and first giver, nothing about people", () => {
  const W = plaza();
  const a = W.entra(), b = W.entra();
  W.pump(6);
  assert.deepEqual(ids(a.m), ["manos-a-la-obra", "primeros-pasos"]);
  assert.deepEqual(ids(b.m), ["manos-a-la-obra", "primeros-pasos"]);
  const fila = a.m.catalogo().find((f) => f.mision === "primeros-pasos")!;
  assert.deepEqual(Object.keys(fila).sort(), ["mision", "pasos", "pnj", "titulo"], "only these four fields");
  assert.equal(fila.pasos, 3);
  assert.equal(fila.pnj, "alma");
  assert.equal(a.m.catalogo().find((f) => f.mision === "manos-a-la-obra")!.pnj, "teo");
});

test("catalogo: accepting takes the adventure out of MY catalogue and never out of the other player's", () => {
  const W = plaza();
  const a = W.entra(), b = W.entra();
  W.pump(6);
  W.ir(a, 2, -2); W.pump(12); // Alma stands at (2, -4), radius 3
  assert.equal(a.m.aceptar("primeros-pasos").ok, true);
  W.pump(4);
  assert.deepEqual(a.m.libro().map((m) => m.id), ["primeros-pasos"]);
  assert.deepEqual(ids(a.m), ["manos-a-la-obra"], "mine: the accepted one is gone");
  assert.deepEqual(ids(b.m), ["manos-a-la-obra", "primeros-pasos"], "the other player's catalogue is untouched");
  assert.equal(b.m.libro().length, 0);
  // and the other one can take it too, on their own
  W.ir(b, 2, -2); W.pump(12);
  assert.equal(b.m.aceptar("primeros-pasos").ok, true);
  W.pump(4);
  assert.deepEqual(ids(b.m), ["manos-a-la-obra"]);
  assert.deepEqual(ids(a.m), ["manos-a-la-obra"]);
});

test("catalogo: each player's catalogue follows their own book, whoever accepted first", () => {
  const W = plaza();
  const a = W.entra(), b = W.entra();
  W.pump(6);
  W.ir(a, 2, -2); W.ir(b, -8, 6); W.pump(12); // a beside Alma, b beside Teo
  assert.equal(a.m.aceptar("primeros-pasos").ok, true);
  assert.equal(b.m.aceptar("manos-a-la-obra").ok, true);
  W.pump(4);
  assert.deepEqual(a.m.libro().map((m) => m.id), ["primeros-pasos"]);
  assert.deepEqual(b.m.libro().map((m) => m.id), ["manos-a-la-obra"]);
  assert.deepEqual(ids(a.m), ["manos-a-la-obra"], "a: Teo's adventure is still offered");
  assert.deepEqual(ids(b.m), ["primeros-pasos"], "b: Alma's adventure is still offered, Teo's is in the book");
});

test("catalogo: abandoning puts it back for me only", () => {
  const W = plaza();
  const a = W.entra(), b = W.entra();
  W.pump(6);
  W.ir(a, 2, -2); W.pump(12);
  a.m.aceptar("primeros-pasos"); W.pump(4);
  a.m.abandonar("primeros-pasos"); W.pump(4);
  assert.deepEqual(ids(a.m), ["manos-a-la-obra", "primeros-pasos"]);
  assert.deepEqual(ids(b.m), ["manos-a-la-obra", "primeros-pasos"]);
});

test("catalogo: a quest with pistas:false is never listed", () => {
  const misiones = EJEMPLO.misiones.map((f) => {
    const o = JSON.parse(f.texto) as { id: string };
    return o.id === "primeros-pasos" ? { ...f, texto: JSON.stringify({ ...o, pistas: false }) } : f;
  });
  const W = plaza({ ...EJEMPLO, misiones });
  const a = W.entra(); W.pump(6);
  assert.deepEqual(ids(a.m), ["manos-a-la-obra"]);
});
