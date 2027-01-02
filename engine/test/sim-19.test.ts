// Starting and continuing adventures: the world's suggested start goes first and is never imposed, accepting follows,
// reading ahead credits nothing, and a locked step says why even without a written notice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { lectorAventura } from "../packages/server/src/aventura.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { readStep, readingText } from "../features/misiones/continuidad.ts";
import { suggestion } from "../features/misiones/entrada-pagina.ts";
import { bloqueados, nuevoProgreso } from "../features/misiones/maquina.ts";
import { keeper } from "./util/base.ts";

const read = lectorAventura(new URL("../aventuras/ejemplo", import.meta.url).pathname);

function world(config: unknown, extra: unknown[] = []) {
  // `extra` replaces the quest with the same id (the giver keeps offering it)
  const swap = extra as { id: string }[];
  const misiones = read("misiones").map((f) => { const q = swap.find((x) => x.id === JSON.parse(f.texto).id); return q ? { fichero: f.fichero, texto: JSON.stringify(q) } : f; });
  const parts = crearMisiones({ aventura: { misiones, pnj: read("pnj"), cosas: read("cosas") } });
  parts[1].world!.load({ read: () => config, log: () => {} } as never); // entorno/misiones.json
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: parts,
    log: () => {}, identitySign: signer("a-long-enough-test-key"), now: () => Date.parse("2026-12-09T12:00:00Z") });
  const t = inst.join(0), cli = crearCliente();
  const s = new ClientSession(t, { identity: keeper(), features: cli.parts, view: { label() {}, bounce() {}, tag() {}, here: () => ({ x: 0, y: 0, z: 0 }), place() {} } });
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  const go = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); };
  return { m: cli.misiones, pump, go };
}

test("the suggested start goes first and is marked; nothing is accepted for you", () => {
  const w = world({ recomendada: "primeros-pasos" });
  w.pump(6);
  assert.deepEqual(w.m.catalogo().map((f) => [f.mision, f.recomendada === true]), [["primeros-pasos", true], ["manos-a-la-obra", false]]);
  assert.equal(w.m.libro().length, 0);
  const plain = world(undefined);
  plain.pump(6);
  assert.ok(plain.m.catalogo().every((f) => !f.recomendada));
});

test("accepting a second adventure follows it, and abandoning falls back to the other", () => {
  const w = world(undefined);
  w.pump(6);
  w.go(2, -2); w.pump(12);
  assert.equal(w.m.aceptar("primeros-pasos").ok, true); w.pump(4);
  w.go(-8, 6); w.pump(12);
  assert.equal(w.m.aceptar("manos-a-la-obra").ok, true); w.pump(4);
  assert.deepEqual(w.m.libro().filter((q) => q.seguida).map((q) => q.id), ["manos-a-la-obra"]);
  w.m.abandonar("manos-a-la-obra"); w.pump(4);
  assert.deepEqual(w.m.libro().filter((q) => q.seguida).map((q) => q.id), ["primeros-pasos"]);
});

test("reading around stays inside the adventure, returns to now and says a step is not done", () => {
  assert.equal(readStep(3, 1, null, -1), 0);
  assert.equal(readStep(3, 1, 0, -1), 0);
  assert.equal(readStep(3, 1, null, 1), 2);
  assert.equal(readStep(3, 1, 0, 1), null, "back at the step to do now");
  assert.equal(readStep(3, 1, 2, 0), 2, "repeat");
  assert.equal(readStep(0, 0, null, 1), null);
  assert.match(readingText(2, 3, "Ring it", false, "en"), /Not done: reading it does not count it/);
  assert.match(readingText(0, 3, "Ve", true, "es"), /paso 1 de 3.*Hecho/);
});

test("a locked step with no written notice still says what comes first", () => {
  const quest = { id: "q", pasos: [{ id: "a", tipo: "hace", accion: "one", texto: "Open the door" }, { id: "b", tipo: "hace", accion: "two", texto: "Ring the bell" }] };
  const book = nuevoProgreso();
  book.activas.q = { paso: 0, tiene: [], hechos: [] };
  const adventure = { misiones: new Map([["q", quest]]) } as never;
  const event = { tipo: "hace", accion: "two" } as never;
  assert.deepEqual(bloqueados(book, adventure, event), []);
  assert.deepEqual(bloqueados(book, adventure, event, (now) => `First: ${now}`), [{ mision: "q", paso: 1, antes: "First: Open the door" }]);
  assert.deepEqual(book.activas.q, { paso: 0, tiene: [], hechos: [] }, "explaining credits nothing");
});

test("practising an objective is checked by the server and credits nothing", () => {
  const walk = { formato: "mision@1", id: "primeros-pasos", titulo: "Walk", descripcion: "Two places and a box.", pasos: [
    { id: "bruno", tipo: "habla_con", texto: "Talk to Bruno", pnj: "bruno" },
    { id: "b", tipo: "llega_a", texto: "Go far", x: 30, z: 30, radio: 3, lugar: "Far" },
    { id: "caja", tipo: "coge", texto: "Take the box", cosa: "caja-de-bruno" }] };
  const w = world(undefined, [walk]);
  w.pump(6);
  w.go(2, -2); w.pump(12);
  const giver = w.m.catalogo().find((f) => f.mision === "primeros-pasos");
  assert.ok(giver, "offered");
  assert.equal(w.m.aceptar("primeros-pasos").ok, true); w.pump(4);
  const q = () => w.m.libro().find((x) => x.id === "primeros-pasos")!;
  assert.equal(w.m.practicable("primeros-pasos", 0), false, "the step to do now is simply played");
  assert.equal(w.m.practicable("primeros-pasos", 2), false, "picking up changes things");
  assert.equal(w.m.practicable("primeros-pasos", 1), true);
  const before = JSON.stringify(q());
  w.m.practicar("primeros-pasos", 1); w.pump(6);
  assert.equal(w.m.practica()?.paso, 1);
  w.go(30, 30); w.pump(12);
  assert.equal(w.m.practica(), null, "done");
  assert.match(w.m.estado.nota, /cuenta|count/);
  assert.equal(JSON.stringify(q()), before, "no progress");
  w.m.practicar("primeros-pasos", 1); w.pump(12);
  assert.equal(w.m.practica()?.paso, 1, "standing on the place when asking proves nothing");
  w.m.practicar("primeros-pasos", -1); w.pump(6);
  assert.equal(w.m.practica(), null, "resumed");
  w.m.practicar("primeros-pasos", 2); w.pump(6);
  assert.equal(w.m.practica(), null, "the server refuses a step that changes things");
  assert.equal(JSON.stringify(q()), before);
});

test("the way in is suggested only to someone with an empty book who has not said no", () => {
  const rows = [{ mision: "a", titulo: "A", pnj: "g" }, { mision: "b", titulo: "B", pnj: "g", recomendada: true }];
  assert.equal(suggestion(rows, 0, false)?.mision, "b");
  assert.equal(suggestion(rows, 1, false), null);
  assert.equal(suggestion(rows, 0, true), null);
});
