// MOV1: flying on the phone. The server tells each person whether they may fly (`permiso`), the page's pure rules decide which of
// «Volar / Subir / Bajar / Aterrizar» show, and the hold buttons feed the same input bits as a held Space and Ctrl: a real client
// session + instance take off with the client's `volar`, climb with a held «Subir», come down with a held «Bajar» and land.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { BTN_JUMP, BTN_BAJAR, TICK_HZ } from "../packages/sim/src/index.ts";
import { crearVuelo } from "../features/vuelo/server.ts";
import { crearVueloCliente } from "../features/vuelo/client.ts";
import { vuelo } from "../features/vuelo/feature.ts";
import { crearMandosVuelo, vistaDeVuelo } from "../apps/plaza/vuelo-toque.ts";
import { keeper } from "./util/base.ts";


function mundo(modo: "nadie" | "todos" | "constructores") {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearVuelo()], log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), vuelo: modo });
  const t = inst.join(0), c = crearVueloCliente();
  const s = new ClientSession(t, { features: [c.part], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
  const mandos = crearMandosVuelo();
  const pump = (ticks: number) => { for (let k = 0; k < ticks; k++) { s.tick(0, 0, mandos.botones(s.volando())); t.flush(); inst.tick(); t.flush(); } };
  const y = () => fxToFloat(inst.sim.tf.cols.y[s.entity]);
  return { inst, s, c, mandos, pump, y };
}

test("vuelo-toque: the buttons that show — none without permission, «Volar» with it, the other three in the air (even if the permission went away)", () => {
  assert.deepEqual(vistaDeVuelo(false, false), { volar: false, subir: false, bajar: false, aterrizar: false });
  assert.deepEqual(vistaDeVuelo(true, false), { volar: true, subir: false, bajar: false, aterrizar: false });
  assert.deepEqual(vistaDeVuelo(true, true), { volar: false, subir: true, bajar: true, aterrizar: true });
  assert.deepEqual(vistaDeVuelo(false, true), { volar: false, subir: true, bajar: true, aterrizar: true }, "nobody is left stuck in the air without a way down");
});

test("vuelo-toque: held «Subir» sends the jump bit, held «Bajar» the descend bit, only in the air, and a landing forgets a finger still down", () => {
  const m = crearMandosVuelo();
  assert.equal(m.botones(true), 0, "nothing held, nothing sent");
  m.subir(true); assert.equal(m.botones(true), BTN_JUMP);
  assert.equal(m.botones(true), BTN_JUMP, "still held: every tick");
  m.subir(false); m.bajar(true); assert.equal(m.botones(true), BTN_BAJAR);
  m.subir(true); assert.equal(m.botones(true), BTN_JUMP, "both: one bit only (up)");
  assert.equal(m.botones(false), 0, "on foot nothing is sent");
  assert.deepEqual(m.sosteniendo(), { subir: false, bajar: false }, "forgotten on landing");
  assert.equal(m.botones(true), 0, "the next flight does not start climbing by itself");
});

test("vuelo permiso: the server tells a person whether they may fly — no in a world that says nobody, yes where everyone may", () => {
  assert.equal(vuelo.issues.length, 0);
  assert.ok("permiso" in vuelo.events!);
  const no = mundo("nadie"); no.pump(4);
  assert.equal(no.c.vuelo.puede(), false);
  const si = mundo("todos"); si.pump(4);
  assert.equal(si.c.vuelo.puede(), true);
});

test("vuelo permiso: a page that asks to fly without permission gets nothing (the server checks every order)", () => {
  const W = mundo("nadie"); W.pump(4);
  assert.equal(W.c.vuelo.puede(), false);
  W.c.vuelo.volar(true); W.pump(4);
  assert.equal(W.s.volando(), false, "a page that asks without permission gets nothing");
});

test("vuelo-toque: on a phone-like input stream the person takes off, climbs 2 m holding «Subir», comes down holding «Bajar» and lands", () => {
  const W = mundo("todos"); W.pump(4);
  const suelo = W.y();
  assert.deepEqual(W.c.vuelo.volar(true), { ok: true }); W.pump(TICK_HZ + 2);
  assert.equal(W.s.volando(), true, "«Volar» took off");
  W.mandos.subir(true);
  let n = 0; while (W.y() < suelo + 2 && n < TICK_HZ * 6) { W.pump(1); n++; }
  W.mandos.subir(false); W.pump(2);
  assert.ok(W.y() >= suelo + 2, `held «Subir» climbed 2 m (${suelo.toFixed(2)} → ${W.y().toFixed(2)} in ${n} ticks)`);
  const alto = W.y(); W.pump(TICK_HZ);
  assert.ok(Math.abs(W.y() - alto) < 0.05, "let go: it holds its height");
  W.mandos.bajar(true); W.pump(TICK_HZ);
  assert.ok(W.y() < alto - 1, `held «Bajar» descends (${alto.toFixed(2)} → ${W.y().toFixed(2)})`);
  W.mandos.bajar(false);
  assert.deepEqual(W.c.vuelo.volar(false), { ok: true }); W.pump(TICK_HZ * 3);
  assert.equal(W.s.volando(), false, "«Aterrizar» landed");
  assert.ok(W.y() < suelo + 0.5, `back on the ground (${W.y().toFixed(2)})`);
});
