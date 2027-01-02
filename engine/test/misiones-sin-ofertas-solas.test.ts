// MIS2, the server and the agents' side: nothing in the world offers a quest by itself. A person (or an AI) standing 2 m from a giver for a
// minute, or walking past her, receives no `dialogo`, no `aceptada`, no `aviso`: the offer is a card that comes only when asked
// (`hablar`), and a quest is only taken by a deliberate choice. Every ask answers (an AI that asks twice gets it twice: it asked).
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

function plaza() {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: EJEMPLO }), log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), now: () => Date.parse("2026-12-09T12:00:00Z") });
  const t = inst.join(0), cli = crearCliente();
  const s = new ClientSession(t, { identity: keeper(), features: cli.parts, view: { label() {}, bounce() {}, tag() {}, here: () => ({ x: 0, y: 0, z: 0 }), place() {} } });
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  const ir = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); };
  const ofertas = () => s.features.log.filter((e) => e.event === "dialogo" || e.event === "aceptada" || e.event === "aviso" || e.event === "rechazado").map((e) => `${e.feature}.${e.event}`);
  return { s, m: cli.misiones, pump, ir, ofertas };
}

test("MIS2 server: a minute standing 2 m from a giver, and a walk past her, offer nothing", () => {
  const W = plaza();
  W.pump(10);
  W.ir(2, -2); // Alma stands at (2, −4), radius 3: well inside her reach
  W.pump(20);
  const antes = W.ofertas().length;
  W.pump(20 * 60); // one minute at the 20 Hz tick
  assert.deepEqual(W.ofertas().slice(antes), [], "standing in her reach for a minute: no offer, no notice, no refusal");
  assert.equal(W.m.libro().length, 0, "and no quest was taken for you");
  for (let z = -12; z <= 4; z += 0.5) { W.ir(2, z); W.pump(5); } // walking past her
  assert.deepEqual(W.ofertas().slice(antes), [], "walking past her: nothing either");
  assert.equal(W.m.libro().length, 0);
});

test("MIS2 server: asking is what opens the offer (a person or an AI through `hablar`), each ask once, and it never accepts for you", () => {
  const W = plaza();
  W.pump(10); W.ir(2, -2); W.pump(20);
  assert.equal(W.m.hablar("alma").ok, true);
  W.pump(4);
  assert.deepEqual(W.ofertas().filter((x) => x === "pnj.dialogo"), ["pnj.dialogo"], "one ask, one card");
  assert.ok(W.m.dialogo()?.opciones.length, "the card has her answers");
  W.pump(20 * 30); // thirty more seconds in her reach with the card open
  assert.equal(W.ofertas().filter((x) => x === "pnj.dialogo").length, 1, "the open card is not sent again by itself");
  assert.equal(W.m.libro().length, 0, "nothing is accepted until an answer is chosen");
});
