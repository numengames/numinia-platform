// vuelo: direct server-contract tests, only the rules test/vuelo.test.ts does not pin: what the server answers when the asked
// state is already the current one, the default of `activa`, the intent's rate limit, which chat words it takes, landing after
// a grant is taken back, and what a person's leaving forgets. Headless, in-memory world, pages pumped by 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ, getMotionExtra, MODO_PIE, MODO_VOLANDO } from "../packages/sim/src/index.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { vuelo, VOLAR_POR_S } from "../features/vuelo/feature.ts";
import { crearVuelo, NO_SE_VUELA } from "../features/vuelo/server.ts";
import vueloCliente from "../features/vuelo/client.ts";
import { keeper } from "./util/base.ts";


function mundo(n: number, o: { vuelo?: "nadie" | "constructores" | "todos" } = {}) {
  const log: string[] = [], reloj = { ms: Date.parse("2026-12-10T22:00:00Z") }, sign = signer("una-clave-de-prueba-larga");
  const inst = new Instance({ seed: 1, capacity: 32, k: 50, snapshotEvery: 2, features: [chatServer, crearVuelo()], log: (l) => log.push(l), identitySign: sign, ...(o.vuelo ? { vuelo: o.vuelo } : {}) });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearChat(() => reloj.ms);
    const avisos: string[] = [], vuela: boolean[] = [];
    const s = new ClientSession(t, { features: [c.part, vueloCliente], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
    s.features.tap((f, e, m) => { if (f === "vuelo" && e === "rechazado") avisos.push(String(m.motivo)); if (f === "vuelo" && e === "vuela") vuela.push(m.activa === true); });
    return { t, s, chat: c.chat, avisos, vuela };
  });
  const pump = (ticks = 2) => { for (let k = 0; k < ticks; k++) { for (const c of gente) { c.s.tick(0, 0, 0); c.t.flush(); } inst.tick(); for (const c of gente) c.t.flush(); reloj.ms += 1000 / TICK_HZ; } };
  const decir = (p: (typeof gente)[number], texto: string) => { assert.deepEqual(p.chat.decir(texto), { ok: true }, texto); pump(TICK_HZ + 2); };
  const modo = (p: { s: ClientSession }) => getMotionExtra(inst.sim, p.s.entity).modo;
  const pide = (p: (typeof gente)[number], m: Record<string, unknown>) => { p.s.features.send("vuelo", "volar", m as never); pump(2); };
  const ordenes = () => log.filter((l) => /\[vuelo\] .* (vuela|aterriza)$/.test(l));
  return { inst, gente, pump, decir, modo, pide, log, ordenes };
}

test("vuelo contract: the intent is declared with a one-per-second rate and a boolean `activa`", () => {
  assert.deepEqual(vuelo.issues, []);
  assert.equal(VOLAR_POR_S, 1);
  assert.deepEqual(vuelo.intents!.volar.rate, { perSecond: 1, burst: 3 });
  assert.deepEqual(Object.keys(vuelo.intents!.volar.fields), ["activa"]);
  assert.deepEqual(Object.keys(vuelo.events!).sort(), ["permiso", "rechazado", "vuela"]);
});

test("vuelo contract: asking to land while on foot only says «vuela: false» — no order, no log line, no refusal", () => {
  const W = mundo(1, { vuelo: "todos" });
  const [A] = W.gente;
  W.pump(4);
  W.pide(A, { activa: false });
  assert.deepEqual(A.vuela, [false]);
  assert.deepEqual(A.avisos, []);
  assert.equal(W.modo(A), MODO_PIE);
  // landing always asks the instance (another piece, the jetpack, may have lifted the person): one harmless «aterriza» line, still on foot
  assert.equal(W.ordenes().length, 1);
  assert.match(W.ordenes()[0], /aterriza$/);
});

test("vuelo contract: asking to fly while already flying repeats «vuela: true» without a second order or log line", () => {
  const W = mundo(1, { vuelo: "todos" });
  const [A] = W.gente;
  W.pump(4);
  W.pide(A, { activa: true });
  assert.equal(W.modo(A), MODO_VOLANDO);
  assert.equal(W.ordenes().length, 1);
  W.pide(A, { activa: true });
  assert.deepEqual(A.vuela, [true, true]);
  assert.equal(W.ordenes().length, 1, "still one «vuela» line in the world's log");
  assert.match(W.ordenes()[0], /\[vuelo\] .* vuela$/);
});

test("vuelo contract: only the asker hears «vuela» — a second person gets nothing", () => {
  const W = mundo(2, { vuelo: "todos" });
  const [A, B] = W.gente;
  W.pump(4);
  W.pide(A, { activa: true });
  assert.deepEqual(A.vuela, [true]);
  assert.deepEqual(B.vuela, []);
  assert.equal(W.modo(B), MODO_PIE);
});

test("vuelo contract: an intent without a true `activa` (missing or not a boolean) never lifts anyone — the wire reads it as «a pie»", () => {
  const W = mundo(1, { vuelo: "todos" });
  const [A] = W.gente;
  W.pump(4);
  W.pide(A, {});
  W.pide(A, { activa: "si" });
  assert.equal(W.modo(A), MODO_PIE);
  assert.ok(A.vuela.every((v) => v === false), "only «vuela: false» answers");
  assert.deepEqual(A.avisos, []);
  assert.ok(W.ordenes().every((l) => /aterriza$/.test(l)), "only landing lines, never «vuela»"); // landing always asks the instance
});

test("vuelo contract: a refused flight changes nothing and does not stop a later allowed one; the refusal for landing has its own text", () => {
  const W = mundo(1);
  const [A] = W.gente;
  W.pump(4);
  W.pide(A, { activa: true });
  assert.deepEqual(A.avisos, [NO_SE_VUELA]);
  assert.deepEqual(A.vuela, [], "no «vuela» event on a refusal");
  W.inst.concederVuelo(A.s.entity);
  W.pump(TICK_HZ); // let the bucket refill
  W.pide(A, { activa: true });
  assert.equal(W.modo(A), MODO_VOLANDO);
  assert.deepEqual(A.vuela, [true]);
  assert.deepEqual(A.avisos, [NO_SE_VUELA], "no new refusal");
});

test("vuelo contract: the rate limit lets a burst of 3 through and drops the rest until the bucket refills", () => {
  const W = mundo(1, { vuelo: "todos" });
  const [A] = W.gente;
  W.pump(4);
  for (let i = 0; i < 6; i++) A.s.features.send("vuelo", "volar", { activa: i % 2 === 0 });
  W.pump(2);
  assert.equal(A.vuela.length, 3, "three answers out of six asks");
  assert.deepEqual(A.vuela, [true, false, true]);
  assert.equal(W.modo(A), MODO_VOLANDO);
  W.pump(TICK_HZ * 2);
  W.pide(A, { activa: false });
  assert.equal(A.vuela.length, 4, "after the refill it is heard again");
  assert.equal(W.modo(A), MODO_PIE);
});

test("vuelo contract: chat takes only the words «volar» and «aterrizar» (any case, extra words ignored); other commands are not consumed", () => {
  const W = mundo(1, { vuelo: "todos" });
  const [A] = W.gente;
  W.pump(4);
  W.decir(A, "/VOLAR ahora mismo");
  assert.equal(W.modo(A), MODO_VOLANDO);
  W.decir(A, "/volarx");
  W.decir(A, "/volando");
  assert.equal(A.vuela.length, 1, "similar words do nothing");
  assert.deepEqual(A.avisos, []);
  W.decir(A, "/Aterrizar por favor");
  assert.equal(W.modo(A), MODO_PIE);
  assert.deepEqual(A.vuela, [true, false]);
});

test("vuelo contract: landing is always allowed — a grant taken back while flying still lets the person land, and the world's `nadie` blocks only the next flight", () => {
  const W = mundo(1);
  const [A] = W.gente;
  W.pump(4);
  W.inst.concederVuelo(A.s.entity);
  W.decir(A, "/volar");
  assert.equal(W.modo(A), MODO_VOLANDO);
  W.inst.concederVuelo(A.s.entity, false);
  W.pump(TICK_HZ);
  assert.equal(W.modo(A), MODO_VOLANDO, "taking the grant back does not drop anyone from the air by itself");
  W.decir(A, "/aterrizar");
  assert.equal(W.modo(A), MODO_PIE);
  assert.deepEqual(A.avisos, []);
  W.decir(A, "/volar");
  assert.deepEqual(A.avisos, [NO_SE_VUELA]);
});

test("vuelo contract: after a person leaves, the server forgets they were flying — the next person on that entity may fly and is not told «already»", () => {
  const W = mundo(1, { vuelo: "todos" });
  const [A] = W.gente;
  W.pump(4);
  W.pide(A, { activa: true });
  const e = A.s.entity;
  assert.equal(W.modo(A), MODO_VOLANDO);
  W.inst.disconnect(e); W.pump(3);
  const t = W.inst.join(1);
  const log2: boolean[] = [];
  const s = new ClientSession(t, { features: [vueloCliente], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
  s.features.tap((f, ev, m) => { if (f === "vuelo" && ev === "vuela") log2.push(m.activa === true); });
  for (let k = 0; k < 4; k++) { s.tick(0, 0, 0); t.flush(); W.inst.tick(); t.flush(); }
  s.features.send("vuelo", "volar", { activa: true });
  for (let k = 0; k < 4; k++) { s.tick(0, 0, 0); t.flush(); W.inst.tick(); t.flush(); }
  assert.deepEqual(log2, [true]);
  assert.equal(getMotionExtra(W.inst.sim, s.entity).modo, MODO_VOLANDO);
  assert.equal(W.ordenes().length, 2, "a fresh order for the new person (the first was the first person's)");
});
