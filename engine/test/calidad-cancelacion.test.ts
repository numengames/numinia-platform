// Cable: what a rule leaves WAITING (`espera`) is cancelled when the rule is deleted, deleted and created again under the
// same id, edited (receivers or the whole sentence), and when the person who pressed disconnects (their person-bound
// steps; steps on the world keep running). Probe written for the review of the joint build; same harness as cable-espera.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { TICK_HZ } from "../features/disparadores/feature.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const cable = (receptores: unknown[]) => ({ id: "cadena", nombre: "Cadena", tipo: "boton", x: 0, z: 0, frase: "E: pulsar", receptores });
const CADENA = [{ accion: "oculta", objeto: "Farola" }, { accion: "muestra", objeto: "Farola", espera: 2 }];
const SOLO_OCULTAR = [{ accion: "oculta", objeto: "Farola" }];

function mundo(lista: unknown[], personas = 1) {
  const log: string[] = [];
  const leido = leerDisparadores({ disparadores: lista });
  assert.deepEqual(leido.problemas, []);
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearObjetos(), crearDisparadores({ disparadores: leido.disparadores })], log: (l) => log.push(l), identitySign: sign, puede: () => true });
  const pages = Array.from({ length: personas }, (_, i) => {
    const t = inst.join(i), d = clienteDisparadores(), o = clienteObjetos();
    const s = new ClientSession(t, { identity: keeper(), features: [...d.parts, o.part], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    return { t, s, o: o.constructor };
  });
  const vivas = new Set(pages);
  const pump = (ticks = 1) => { for (let i = 0; i < ticks; i++) { for (const c of vivas) c.t.flush(); inst.tick(); for (const c of vivas) c.t.flush(); } };
  pump(3);
  for (const p of pages) { inst.sim.tf.cols.x[p.s.entity] = fx(0.5); inst.sim.tf.cols.z[p.s.entity] = fx(0.5); }
  pump(2);
  const a = pages[0]!;
  assert.ok(a.o.colocar("bloque").ok); pump(2);
  a.s.features.send("objetos", "nombrar", { id: a.o.estado.seleccionado!, nombre: "Farola", decorado: false }); pump(2);
  const oculta = (): boolean | undefined => { for (const [, v] of a.s.features.stateOf("objetos")) if (v.nombre === "Farola") return v.oculto as boolean | undefined; return undefined; };
  const enviar = (verbo: string, msg: Record<string, unknown>, quien = a) => quien.s.features.send("disparadores", verbo, msg);
  const pulsa = (quien = a) => assert.ok(quien.s.features.use("disparadores", "cadena").ok);
  const salir = (p: (typeof pages)[number]) => { inst.disconnect(p.s.entity); vivas.delete(p); };
  return { inst, pages, pump, oculta, enviar, pulsa, salir, log };
}
const ESPERAS = 4 * TICK_HZ;   // longer than any wait used here

test("cancelar 1: deleting the rule cancels what waits (documented behaviour)", () => {
  const w = mundo([cable(CADENA)]);
  w.pulsa(); w.pump(3);
  assert.equal(w.oculta(), true, "step 1 ran");
  w.enviar("borrarDisparador", { disparador: "cadena" }); w.pump(2);
  w.pump(ESPERAS);
  assert.equal(w.oculta(), true, "step 2 of the deleted rule never ran");
});

test("cancelar 2: delete and create ANOTHER rule with the same id: it does not inherit what the old one left waiting", () => {
  const w = mundo([cable(CADENA)]);
  w.pulsa(); w.pump(3);
  assert.equal(w.oculta(), true);
  w.enviar("borrarDisparador", { disparador: "cadena" }); w.pump(2);
  w.enviar("crearDisparador", { disparador: "cadena", nombre: "Nueva", tipo: "boton", x: 0, y: 0, z: 0, radio: 3, frase: "E", senal: "", cooldown: 0, unSoloUso: false, receptores: JSON.stringify(SOLO_OCULTAR) }); w.pump(2);
  w.pump(ESPERAS);
  assert.equal(w.oculta(), true, "the «muestra» of the deleted rule did not run under the new one");
});

test("cancelar 3: editing the receivers cancels the old chain's waiting steps", () => {
  const w = mundo([cable(CADENA)]);
  w.pulsa(); w.pump(3);
  assert.equal(w.oculta(), true);
  w.enviar("editarReceptores", { disparador: "cadena", receptores: JSON.stringify(SOLO_OCULTAR) }); w.pump(2);
  assert.ok(w.log.some((l) => l.includes("edita sus receptores en vivo (1)")), "the edit was accepted");
  w.pump(ESPERAS);
  assert.equal(w.oculta(), true, "the old step 2 did not run");
});

test("cancelar 4: editing the whole sentence (editarDisparador) cancels the old chain's waiting steps", () => {
  const w = mundo([cable(CADENA)]);
  w.pulsa(); w.pump(3);
  assert.equal(w.oculta(), true);
  w.enviar("editarDisparador", { disparador: "cadena", nombre: "Cadena", tipo: "boton", senal: "", cooldown: 0, unSoloUso: false, receptores: JSON.stringify(SOLO_OCULTAR), mover: false, x: 0, y: 0, z: 0 }); w.pump(2);
  assert.ok(w.log.some((l) => l.includes("edita el cable en vivo")), "the edit was accepted");
  w.pump(ESPERAS);
  assert.equal(w.oculta(), true, "the old step 2 did not run");
});

test("cancelar 5: a REFUSED edit keeps what was waiting", () => {
  const w = mundo([cable(CADENA)]);
  w.pulsa(); w.pump(3);
  w.enviar("editarReceptores", { disparador: "cadena", receptores: "no es json" }); w.pump(2);
  w.pump(ESPERAS);
  assert.equal(w.oculta(), false, "nothing was edited, so the chain ends as written");
});

test("cancelar 6: without any change the second step does run (the probes above are not vacuous)", () => {
  const w = mundo([cable(CADENA)]);
  w.pulsa(); w.pump(3);
  assert.equal(w.oculta(), true);
  w.pump(ESPERAS);
  assert.equal(w.oculta(), false);
});

test("cancelar 7: the person who pressed disconnects: their person-bound waiting steps go, steps on the world still run", () => {
  const w = mundo([cable([{ accion: "oculta", objeto: "Farola" }, { accion: "teletransporta", x: 5, y: 0, z: 5, espera: 2 }, { accion: "muestra", objeto: "Farola", espera: 1 }])], 2);
  const [, b] = w.pages as [never, (typeof w.pages)[number]];
  w.pulsa(b); w.pump(3);
  assert.equal(w.oculta(), true, "step 1 ran");
  const e = b.s.entity;
  w.salir(b); w.pump(2);
  // a new person may get the same entity number: they must not be teleported by someone else's press
  const ct = w.inst.join(9), c = new ClientSession(ct, { identity: keeper(), features: [], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  for (let i = 0; i < 3; i++) { ct.flush(); w.inst.tick(); ct.flush(); }
  const x0 = w.inst.sim.tf.cols.x[c.entity]!, z0 = w.inst.sim.tf.cols.z[c.entity]!;
  w.pump(ESPERAS);
  assert.equal(c.entity, e, "scenario check: the newcomer got the entity number the leaver had");
  assert.deepEqual([w.inst.sim.tf.cols.x[c.entity], w.inst.sim.tf.cols.z[c.entity]], [x0, z0], "the newcomer was not teleported by someone else's press");
  assert.equal(w.oculta(), false, "the world step «muestra» still ran after the person left");
});
