// franjas: direct server-contract tests for the rules test/franjas.test.ts does not pin: the rate limit of `consultar`, a
// fresh answer between two looks of the clock, the state entry's exact shape and custom hours, a band that changes in the same
// look in which the cycle stops (silent), the Spanish answer with no environment, and that no page can write the state.
// Headless: in-memory world, pages pumped by 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { Announcement } from "../packages/feature/src/index.ts";
import { crearEntorno, CICLO_TICKS } from "../features/entorno/server.ts";
import { crearCliente as crearClienteEntorno } from "../features/entorno/client.ts";
import { franjas, ZONA, MIRAR_TICKS, FRANJAS_IDS } from "../features/franjas/feature.ts";
import { crearFranjas } from "../features/franjas/server.ts";
import type { OpcionesFranjas } from "../features/franjas/server.ts";
import { crearCliente } from "../features/franjas/client.ts";

function mundo(o: { hora: number; ciclo: number; opts?: OpcionesFranjas }) {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearEntorno({ hora: { valor: o.hora, cicloMinutos: o.ciclo } }), crearFranjas(o.opts)], log: (l) => log.push(l), puede: (_w, accion) => accion === "construir" });
  const t = inst.join(0), f = crearCliente(), e = crearClienteEntorno(), oido: Announcement[] = [];
  const s = new ClientSession(t, { features: [f.parts[0], e.part as never], view: { label() {}, bounce() {}, announce: (a) => oido.push(a) } });
  const pump = (ticks = 2) => { for (let k = 0; k < ticks; k++) { t.flush(); inst.tick(); t.flush(); } };
  const estados = () => oido.filter((a) => a.feature === "franjas" && a.event === "estado").map((a) => a.text);
  const cambios = () => oido.filter((a) => a.feature === "franjas" && a.event === "franja").map((a) => a.text);
  return { inst, s, f: f.franjas, amb: e.ambiente, pump, estados, cambios, log };
}

test("franjas contract: the declaration has one state entry, one query with a rate, and the two events — no intent that writes", () => {
  assert.deepEqual(franjas.issues, []);
  assert.equal(ZONA, "zona");
  assert.equal(MIRAR_TICKS, 20);
  assert.deepEqual([...FRANJAS_IDS], ["amanecer", "dia", "ocaso", "noche"]);
  assert.deepEqual(Object.keys(franjas.intents!), ["consultar"]);
  assert.deepEqual(franjas.intents!.consultar.rate, { perSecond: 2, burst: 4 });
  assert.deepEqual(Object.keys(franjas.events!).sort(), ["estado", "franja", "rechazado"]); // rechazado: the switch refusing (features/interruptor.ts)
  assert.deepEqual(Object.keys(franjas.state!.fields).sort(), ["activa", "desde", "franja", "siguiente", "texto"]);
});

test("franjas contract: the state entry carries the band, the next one, its start hour, the cycle flag and a sentence", () => {
  const W = mundo({ hora: 12, ciclo: 0 });
  W.pump(3);
  assert.deepEqual(W.f.actual(), { franja: "dia", siguiente: "ocaso", desde: 18, activa: false, texto: "It is day. Next: Dusk at 18:00." });
});

test("franjas contract: custom start hours move the band, the next start and the sentence in the state", () => {
  const W = mundo({ hora: 12, ciclo: 0, opts: { desde: { amanecer: 4, dia: 8, ocaso: 16, noche: 22 } } });
  W.pump(3);
  const v = W.f.actual()!;
  assert.equal(v.franja, "dia");
  assert.equal(v.desde, 16);
  assert.match(v.texto, /16:00/);
});

test("franjas contract: `consultar` is rate limited to a burst of 4 — the fifth ask in the same tick gets no answer", () => {
  const W = mundo({ hora: 19, ciclo: 0 });
  W.pump(3);
  for (let i = 0; i < 6; i++) W.f.consultar();
  W.pump(3);
  assert.equal(W.estados().length, 4, "four answers out of six asks");
  W.pump(MIRAR_TICKS * 2);
  W.f.consultar(); W.pump(3);
  assert.equal(W.estados().length, 5, "after the refill the next ask is answered");
});

test("franjas contract: `consultar` answers with the clock as it is now, not as it was at the last look", () => {
  const W = mundo({ hora: 12, ciclo: 0 });
  W.pump(3);
  assert.equal(W.f.actual()!.franja, "dia");
  W.amb.ajustar({ hora: 21 });
  W.pump(2); // the environment has the new hour; franjas has not looked yet (looks every MIRAR_TICKS)
  W.f.consultar(); W.pump(3);
  assert.deepEqual(W.estados(), ["It is night. Next: Dawn at 05:00."]);
  assert.equal(W.f.actual()!.franja, "noche", "and the state is brought up to date by the same look");
});

test("franjas contract: a band that changes in the same look in which the cycle stops is not announced", () => {
  const W = mundo({ hora: 6.9, ciclo: 2 });
  W.pump(3);
  assert.equal(W.f.actual()!.activa, true);
  W.amb.ajustar({ ciclo: 0, hora: 7.5 });
  W.pump(MIRAR_TICKS * 2);
  assert.equal(W.f.actual()!.franja, "dia");
  assert.equal(W.f.actual()!.activa, false);
  assert.deepEqual(W.cambios(), [], "the cycle was off when the band moved");
  W.pump(CICLO_TICKS);
  assert.deepEqual(W.cambios(), []);
});

test("franjas contract: with no environment and `idioma: es` the answer is in Spanish and the state stays empty", () => {
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearFranjas({ idioma: "es" })], log: () => {} });
  const t = inst.join(0), f = crearCliente(), oido: Announcement[] = [];
  const s = new ClientSession(t, { features: [f.parts[0]], view: { label() {}, bounce() {}, announce: (a) => oido.push(a) } });
  const pump = (n: number) => { for (let k = 0; k < n; k++) { t.flush(); inst.tick(); t.flush(); } };
  pump(3);
  f.franjas.consultar(); pump(3);
  assert.deepEqual(oido.map((a) => a.text), ["Este mundo no tiene franjas del día."]);
  assert.equal(f.franjas.actual(), null);
  assert.ok(s);
});

test("franjas contract: a page cannot write the zone state or fake the change event — sending them reaches nobody", () => {
  const W = mundo({ hora: 12, ciclo: 0 });
  W.pump(3);
  const antes = JSON.stringify(W.f.actual());
  for (const ev of ["franja", "estado", "zona"]) { try { W.s.features.send("franjas", ev, { franja: "noche", anterior: "dia", texto: "x" } as never); } catch { /* an unknown intent is refused on the page */ } }
  W.pump(MIRAR_TICKS * 2);
  assert.equal(JSON.stringify(W.f.actual()), antes);
  assert.deepEqual(W.cambios(), []);
  assert.deepEqual(W.estados(), []);
});
