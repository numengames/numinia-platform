// contadores: the server contract, driven with raw intents (no client part). The clock, the zone, the cap, `manda`, the chat order and
// the team variant are in test/contadores.test.ts; here the edges a refactor could break: orders that must change nothing (bad id, bad
// number, no team, too far, not a director), the countdown's own arithmetic (adding seconds, reaching zero by an order, a finished
// one), a counter that counts down to its cap, the clock's ceiling, `pulsar`, the rate limit, and the chat order taking the
// sender from the connection.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import chatServer from "../features/chat/server.ts";
import { PUBLICA_CADA_TICKS, SEGUNDOS_MAX } from "../features/contadores/feature.ts";
import type { ContadorFichero } from "../features/contadores/feature.ts";
import { crearContadores } from "../features/contadores/server.ts";

type Ev = { event: string; msg: Record<string, unknown> };
const base = { x: 0, z: 0, donde: "panel", evento: "", manda: "todos", variante: "ninguna" } as const;
const CUENTA: ContadorFichero = { ...base, id: "cuenta", nombre: "Cuenta", tipo: "cuenta_atras", inicio: 30, tope: 0, evento: "cuenta-cero" };
const PUNTOS: ContadorFichero = { ...base, id: "puntos", nombre: "Puntos", tipo: "contador", inicio: 0, tope: 0 };
const BAJADA: ContadorFichero = { ...base, id: "bajada", nombre: "Bajada", tipo: "contador", inicio: 5, tope: 1, evento: "abajo" };
const RELOJ: ContadorFichero = { ...base, id: "reloj", nombre: "Reloj", tipo: "reloj", inicio: SEGUNDOS_MAX - 1, tope: 0 };
const JEFE: ContadorFichero = { ...base, id: "jefe", nombre: "Solo jefes", tipo: "contador", inicio: 0, tope: 0, manda: "dirige" };
const EQUIPOS: ContadorFichero = { ...base, id: "eq", nombre: "Equipos", tipo: "contador", inicio: 0, tope: 0, variante: "equipo" };
const TODOS = [CUENTA, PUNTOS, BAJADA, RELOJ, JEFE, EQUIPOS];

function mundo(n: number, lista: ContadorFichero[] = TODOS, directores: number[] = []) {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearContadores({ contadores: lista })], log: (l) => log.push(l),
    puede: (_w, accion, e) => accion === "dirigir" && directores.includes(e) });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), ev: Ev[] = [];
    const s = new ClientSession(t, {});
    s.features.tap((f, event, msg) => { if (f === "contadores") ev.push({ event, msg: msg as Record<string, unknown> }); });
    return { t, s, ev };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const est = (k: string) => new Map(inst.features.allState()).get(`contadores:${k}`) as Record<string, unknown> | undefined;
  const claves = () => [...inst.features.allState()].map(([k]) => k).filter((k) => k.startsWith("contadores:")).sort();
  pump(3);
  return { inst, pages, pump, place, est, claves, log };
}
const send = (p: { s: ClientSession }, intent: string, msg: Record<string, unknown>) => { try { p.s.features.send("contadores", intent, msg as never); } catch { /* refused before sending: also fine */ } };
const de = (p: { ev: Ev[] }, event: string) => p.ev.filter((x) => x.event === event).map((x) => x.msg);
const motivos = (p: { ev: Ev[] }) => de(p, "rechazado").map((m) => String(m.motivo));

test("contadores contract: an unknown, malformed or over-long id is refused with a reason, and creates nothing", () => {
  const W = mundo(1); const [a] = W.pages;
  const antes = W.claves();
  for (const id of ["nada", "CUENTA", "x".repeat(40), "", "../cuenta"]) { send(a, "suma", { id }); W.pump(12); }
  for (const id of [7, null]) { send(a, "arranca", { id }); W.pump(12); }
  assert.ok(motivos(a).length >= 4, motivos(a).join(" | "));
  assert.ok(motivos(a).every((m) => /No hay ningún contador/.test(m) && m.length <= 160));
  assert.ok(!motivos(a).some((m) => m.includes("xxxxxxxxxxxxxxxxx")), "an id over the 16-byte field never reaches the server's reason");
  assert.deepEqual(W.claves(), antes, "no state created or changed");
});

test("contadores contract: a number that is not a whole non-zero amount changes nothing and says nothing", () => {
  const W = mundo(1, [PUNTOS]); const [a] = W.pages;
  W.place(a, 0, 1); W.pump(2);
  const antes = JSON.stringify(W.est("puntos"));
  for (const cuanto of [0, 1.5, "tres", null, Number.NaN]) { send(a, "suma", { id: "puntos", cuanto }); W.pump(12); }
  assert.equal(JSON.stringify(W.est("puntos")), antes);
  assert.deepEqual(de(a, "hito"), [], "nothing was announced");
  send(a, "suma", { id: "puntos", cuanto: 4 }); W.pump(2);
  assert.equal(W.est("puntos")!.valor, 4);
  send(a, "suma", { id: "puntos" }); W.pump(2);
  assert.equal(W.est("puntos")!.valor, 5, "`cuanto` left out means one");
});

test("contadores contract: a countdown takes seconds on and off by order, reaches zero by an order (llegada once), never goes below zero or above a day", () => {
  const W = mundo(1, [CUENTA]); const [a] = W.pages;
  W.place(a, 0, 1); W.pump(2);
  send(a, "suma", { id: "cuenta", cuanto: 10 }); W.pump(2);
  assert.equal(W.est("cuenta")!.valor, 40);
  assert.equal(W.est("cuenta")!.marcha, false, "adding time does not start it");
  send(a, "suma", { id: "cuenta", cuanto: SEGUNDOS_MAX }); W.pump(2);
  assert.equal(W.est("cuenta")!.valor, SEGUNDOS_MAX, "capped at a day");
  send(a, "suma", { id: "cuenta", cuanto: -SEGUNDOS_MAX * 2 }); W.pump(2);
  assert.equal(W.est("cuenta")!.valor, 0, "never negative");
  assert.equal(de(a, "llegada").length, 1);
  assert.deepEqual([de(a, "llegada")[0].evento, de(a, "llegada")[0].valor], ["cuenta-cero", 0]);
  send(a, "suma", { id: "cuenta", cuanto: -5 }); W.pump(2);
  assert.equal(de(a, "llegada").length, 1, "already at zero: taking more away says nothing");
  send(a, "arranca", { id: "cuenta" }); W.pump(2);
  assert.deepEqual([W.est("cuenta")!.valor, W.est("cuenta")!.marcha], [30, true], "starting a finished countdown starts it over from its beginning");
});

test("contadores contract: `pulsar` toggles a countdown, `reinicia` stops it and goes back to the start, `para` on a stopped one says nothing", () => {
  const W = mundo(1, [CUENTA]); const [a] = W.pages;
  W.place(a, 0, 1); W.pump(2);
  send(a, "para", { id: "cuenta" }); W.pump(2);
  assert.deepEqual(de(a, "hito"), [], "stopping a stopped one is silent");
  send(a, "pulsar", { id: "cuenta" }); W.pump(2);
  assert.equal(W.est("cuenta")!.marcha, true);
  W.pump(PUBLICA_CADA_TICKS * 3);
  assert.equal(W.est("cuenta")!.valor, 27);
  send(a, "pulsar", { id: "cuenta" }); W.pump(2);
  assert.deepEqual([W.est("cuenta")!.marcha, W.est("cuenta")!.valor], [false, 27], "pressed again: stopped where it was");
  send(a, "reinicia", { id: "cuenta" }); W.pump(2);
  assert.deepEqual([W.est("cuenta")!.marcha, W.est("cuenta")!.valor], [false, 30]);
});

test("contadores contract: a counter that counts down to its cap stops there with llegada; at the cap `arranca` does not run it", () => {
  const W = mundo(1, [BAJADA]); const [a] = W.pages;
  W.place(a, 0, 1); W.pump(2);
  send(a, "suma", { id: "bajada", cuanto: -2 }); W.pump(2);
  assert.equal(W.est("bajada")!.valor, 3);
  assert.equal(de(a, "llegada").length, 0);
  send(a, "suma", { id: "bajada", cuanto: -50 }); W.pump(2);
  assert.equal(W.est("bajada")!.valor, 1, "clamped to the cap, not below");
  assert.deepEqual(de(a, "llegada").map((m) => [m.evento, m.valor]), [["abajo", 1]]);
  send(a, "arranca", { id: "bajada" }); W.pump(2);
  assert.equal(W.est("bajada")!.marcha, false, "at its cap it does not start");
  send(a, "suma", { id: "bajada", cuanto: -1 }); W.pump(2);
  assert.equal(de(a, "llegada").length, 1, "no second llegada for a no-op");
  send(a, "reinicia", { id: "bajada" }); W.pump(2);
  assert.equal(W.est("bajada")!.valor, 5);
});

test("contadores contract: a clock stops by itself at a day", () => {
  const W = mundo(1, [RELOJ]); const [a] = W.pages;
  W.place(a, 0, 1); W.pump(2);
  send(a, "arranca", { id: "reloj" }); W.pump(2);
  assert.equal(W.est("reloj")!.marcha, true);
  W.pump(PUBLICA_CADA_TICKS + 2);
  assert.deepEqual([W.est("reloj")!.valor, W.est("reloj")!.marcha], [SEGUNDOS_MAX, false]);
  W.pump(PUBLICA_CADA_TICKS * 2);
  assert.equal(W.est("reloj")!.valor, SEGUNDOS_MAX, "it does not go on");
});

test("contadores contract: the rate limit holds — a flood in one instant lets only the burst of 8 `suma` through", () => {
  const W = mundo(1, [PUNTOS]); const [a] = W.pages;
  W.place(a, 0, 1); W.pump(2);
  for (let i = 0; i < 30; i++) send(a, "suma", { id: "puntos", cuanto: 1 });
  W.pump(3);
  assert.equal(W.est("puntos")!.valor, 8);
});

test("contadores contract: a counter of `dirige` obeys only who directs, from anywhere; a counter of `todos` only who is within reach", () => {
  const W = mundo(3, [JEFE, PUNTOS], [1]); const [a, jefe, lejos] = W.pages;
  W.place(a, 0, 1); W.place(jefe, 400, 400); W.place(lejos, 30, 0); W.pump(14);
  send(a, "suma", { id: "jefe", cuanto: 3 }); W.pump(12);
  assert.match(motivos(a).join(" "), /quien dirige/);
  send(jefe, "suma", { id: "jefe", cuanto: 3 }); W.pump(2);
  assert.equal(W.est("jefe")!.valor, 3, "who directs does it from far away");
  send(lejos, "suma", { id: "puntos", cuanto: 3 }); W.pump(2);
  assert.match(motivos(lejos).join(" "), /Acércate a Puntos/);
  assert.equal(W.est("puntos")!.valor, 0);
  send(jefe, "suma", { id: "puntos", cuanto: 3 }); W.pump(2);
  assert.match(motivos(jefe).join(" "), /Acércate a Puntos/, "directing does not give reach to a `todos` counter");
});

test("contadores contract: teams — no team is refused and creates nothing; the name is lower-cased; a team named on a plain counter is ignored", () => {
  const W = mundo(1, [EQUIPOS, PUNTOS]); const [a] = W.pages;
  W.place(a, 0, 1); W.pump(2);
  const antes = W.claves();
  for (const eq of [undefined, "", "Rojo Fuerte", "x".repeat(20), "a/b"]) { send(a, "suma", { id: "eq", ...(eq === undefined ? {} : { equipo: eq }) }); W.pump(12); }
  assert.ok(motivos(a).length >= 4 && motivos(a).every((m) => /Di el equipo/.test(m)), motivos(a).join(" | "));
  assert.deepEqual(W.claves(), antes, "no team created by a refused order");
  send(a, "suma", { id: "eq", equipo: "ROJO", cuanto: 2 }); W.pump(2);
  assert.equal(W.est("eq:rojo")!.valor, 2, "stored under the lower-case name");
  assert.equal(W.est("eq:ROJO"), undefined);
  send(a, "suma", { id: "puntos", equipo: "rojo", cuanto: 2 }); W.pump(2);
  assert.equal(W.est("puntos")!.valor, 2);
  assert.equal(W.est("puntos:rojo"), undefined, "a plain counter has no teams");
});

test("contadores contract: the chat order takes the sender from the connection — a far person is refused, a bad number is told, an empty world says so", () => {
  const W = mundo(2, [PUNTOS]); const [a, lejos] = W.pages;
  W.place(a, 0, 1); W.place(lejos, 30, 0); W.pump(14);
  const di = (p: { s: ClientSession }, t: string) => { p.s.features.send("chat", "decir", { texto: t, alcance: "cerca" }); W.pump(3); W.pump(40); };
  di(lejos, "/contador puntos suma 5");
  assert.equal(W.est("puntos")!.valor, 0, "the far person's order did nothing");
  assert.match(motivos(lejos).join(" "), /Acércate a Puntos/);
  assert.deepEqual(motivos(a), [], "and the near one was told nothing");
  di(a, "/contador puntos suma 5");
  assert.equal(W.est("puntos")!.valor, 5);
  di(a, "/contador puntos suma tres");
  assert.match(motivos(a).join(" "), /How much|Cuánto|número entero|whole number/i);
  assert.equal(W.est("puntos")!.valor, 5);
  di(a, "/contador puntos resta 2");
  assert.equal(W.est("puntos")!.valor, 3);
  di(a, "/contador nada arranca");
  assert.match(motivos(a).join(" "), /No hay ningún contador «nada»/);
  const V = mundo(1, []); V.place(V.pages[0], 0, 1); V.pump(2);
  V.pages[0].s.features.send("chat", "decir", { texto: "/contadores", alcance: "cerca" }); V.pump(3);
  assert.equal(motivos(V.pages[0]).length, 1, "a world with none says so, once");
});
