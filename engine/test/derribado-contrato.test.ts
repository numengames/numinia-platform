// derribado: the server contract, driven directly (no fight needed). A stand-in `lucha` says «jugadorCaido» for whoever a test names,
// the way lucha does after a blow; everything else is the real piece. The fight-driven path (a real fall, a lift, the clock, the 5 s
// fall of a world without the piece) is in test/derribado.test.ts; here: what `levantar` refuses and picks, identity from the
// connection, the help call's cooldown, the switch (default off, who may flip it, what it writes, what turning it off does), leaving.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { ENFRIAMIENTO_AYUDA_S, TIEMPO_S } from "../features/derribado/feature.ts";
import { crearDerribado, FICHERO, ESQUEMA, HZ } from "../features/derribado/server.ts";

type Ev = { f: string; event: string; msg: Record<string, unknown> };
const QUIEN = { kind: "int", min: 0, max: 65535 } as const;
/** Stands in for lucha: the intent `caer` says who fell, as lucha's `jugadorCaido` does (a test-only way to make anyone fall). */
const lucha = serverPart(defineFeature({
  id: "lucha", version: 1, level: "base", describe: "stand-in for lucha: says who fell",
  intents: { caer: { describe: "test: make someone fall", spoken: "caer", fields: { quien: { ...QUIEN, describe: "test field" }, otro: { describe: "test field", kind: "bool", default: false } } } },
  events: { jugadorCaido: { describe: "fell", fields: { quien: QUIEN }, announce: "silent" }, aletargado: { describe: "struck down", fields: { quien: QUIEN }, announce: "silent" } },
}), (api) => { api.on("caer", (_e, m) => { api.emit(m.otro === true ? "aletargado" : "jugadorCaido", { quien: Number(m.quien) }, "server"); }); });

function mundo(n: number, opts: Parameters<typeof crearDerribado>[0], o: { directores?: number[]; carpeta?: boolean } = {}) {
  const log: string[] = [], archivos = new Map<string, unknown>();
  const io = o.carpeta === false ? undefined : { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const dirigen = new Set(o.directores ?? []);
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [lucha, crearDerribado(opts, io)], log: (l) => log.push(l),
    puede: (_w, accion, e) => accion === "dirigir" && dirigen.has(e) });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), eventos: Ev[] = [];
    const s = new ClientSession(t, {});
    s.features.tap((f, event, msg) => { eventos.push({ f, event, msg: msg as Record<string, unknown> }); });
    return { t, s, eventos };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const evs = (p: { eventos: Ev[] }, event: string) => p.eventos.filter((x) => x.f === "derribado" && x.event === event).map((x) => x.msg);
  const motivos = (p: { eventos: Ev[] }) => evs(p, "rechazado").map((m) => String(m.motivo));
  const caidos = () => [...inst.features.allState()].map(([k]) => k).filter((k) => k.startsWith("derribado:")).sort();
  const caer = (p: { s: ClientSession }) => { pages[0].s.features.send("lucha", "caer", { quien: p.s.entity }); pump(2); };
  pump(2);
  return { inst, pages, pump, place, evs, motivos, caidos, caer, log, archivos };
}
const send = (p: { s: ClientSession }, intent: string, msg: Record<string, unknown> = {}) => { try { p.s.features.send("derribado", intent, msg as never); } catch { /* refused before sending: also fine */ } };

test("derribado contract: `levantar` with a malformed key, a bare entity, nobody there or from far refuses with a reason and leaves the person down", () => {
  const W = mundo(3, { reaparicion: { x: -20, y: 0, z: 5 } });
  const [a, b, c] = W.pages;
  W.place(a, 0, 0); W.place(b, 1, 0); W.place(c, 60, 0); W.pump(2);
  W.caer(a);
  assert.equal(W.caidos().length, 1);
  for (const malo of ["d:abc", "d:", "x", "D:" + a.s.entity, "d:-1", "d:" + a.s.entity + "0000000", 7, null, { y: 1 }]) { send(b, "levantar", { cosa: malo }); W.pump(12); }
  assert.ok(W.motivos(b).length >= 6, `each says why: ${W.motivos(b).join(" | ")}`);
  assert.ok(W.motivos(b).every((m) => /Ahí no hay nadie derribado|No hay nadie derribado/.test(m)), W.motivos(b).join(" | "));
  send(c, "levantar", { cosa: `d:${a.s.entity}` }); W.pump(12);
  assert.match(W.motivos(c).join(" "), /Acércate a/, "from far away");
  assert.deepEqual(W.caidos(), [`derribado:d:${a.s.entity}`], "still down after all of that");
  assert.deepEqual(W.evs(b, "levanta"), []);
});

test("derribado contract: a blank `cosa` lifts the nearest downed person in reach; with none in reach it says so", () => {
  const W = mundo(4, { reaparicion: { x: -20, y: 0, z: 5 } });
  const [a, b, c, d] = W.pages;
  W.place(a, 0, 0); W.place(b, 5, 0); W.place(c, 1, 0); W.place(d, 50, 0); W.pump(2);
  W.caer(a); W.caer(b);
  assert.equal(W.caidos().length, 2);
  send(d, "levantar", { cosa: "" }); W.pump(12);
  assert.match(W.motivos(d).join(" "), /No hay nadie derribado a tu alcance/);
  send(c, "levantar", { cosa: "" }); W.pump(12);
  assert.deepEqual(W.caidos(), [`derribado:d:${b.s.entity}`], "the nearer one (a, 1 m) stood up; b (4 m) is still down");
  assert.equal(W.evs(c, "levanta")[0].quien, a.s.entity);
});

test("derribado contract: who lifts comes from the connection — a message naming another lifter, or another downed key, changes nothing", () => {
  const W = mundo(3, { reaparicion: { x: -20, y: 0, z: 5 } });
  const [a, b, c] = W.pages;
  W.place(a, 0, 0); W.place(b, 1, 0); W.place(c, 2, 0); W.pump(2);
  W.caer(a);
  send(b, "levantar", { cosa: `d:${a.s.entity}`, por: c.s.entity, quien: c.s.entity });
  W.pump(3);
  const l = W.evs(c, "levanta");
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].quien, l[0].por], [a.s.entity, b.s.entity], "the lifter is the sender");
  assert.deepEqual(W.caidos(), []);
});

test("derribado contract: a downed person cannot lift, lifting oneself is refused, and falling again while down changes nothing", () => {
  const W = mundo(3, { reaparicion: { x: -20, y: 0, z: 5 } });
  const [a, b, c] = W.pages;
  W.place(a, 0, 0); W.place(b, 1, 0); W.place(c, 40, 0); W.pump(2);
  W.caer(a); W.caer(b);
  send(a, "levantar", { cosa: `d:${b.s.entity}` }); W.pump(12);
  assert.match(W.motivos(a).join(" "), /Estás derribado/, "from the floor nobody is lifted");
  W.caer(a); W.caer(a);
  assert.equal(W.evs(a, "derribado").length, 1, "one fall, told once");
  assert.equal(W.caidos().length, 2, "no duplicate card");
  assert.deepEqual(W.evs(a, "derribado")[0], { segundos: TIEMPO_S, seguro: true });
  assert.equal(W.evs(c, "cae").length, 2, "who is within 40 m hears each of the two falls, once");
});

test("derribado contract: the help call is heard by who is near, never twice inside the cooldown, and again after it; a person on their feet is refused", () => {
  const W = mundo(3, { reaparicion: { x: -20, y: 0, z: 5 }, tiempoS: 120 });
  const [a, b, lejos] = W.pages;
  W.place(a, 0, 0); W.place(b, 10, 0); W.place(lejos, 500, 0); W.pump(2);
  send(b, "pedirAyuda"); W.pump(12);
  assert.match(W.motivos(b).join(" "), /Solo quien está derribado puede pedir ayuda/);
  W.caer(a);
  send(a, "pedirAyuda"); W.pump(2); send(a, "pedirAyuda"); W.pump(2);
  assert.equal(W.evs(b, "ayuda").length, 1, "the second call inside the cooldown is silent");
  assert.deepEqual(W.evs(lejos, "ayuda"), [], "out of range: nobody");
  assert.deepEqual(W.evs(b, "ayuda")[0].quien, a.s.entity);
  W.pump(ENFRIAMIENTO_AYUDA_S * HZ + 2);
  send(a, "pedirAyuda"); W.pump(2);
  assert.equal(W.evs(b, "ayuda").length, 2, "after the cooldown it is heard again");
});

test("derribado contract: a world without the piece has it off by default — no falls, every verb says so — and `encender` is only for who directs", () => {
  const W = mundo(3, null, { directores: [1] });
  const [a, b, c] = W.pages;
  assert.deepEqual(W.evs(a, "encendido"), [{ activa: false }], "told on joining: off");
  assert.deepEqual([W.evs(a, "permiso"), W.evs(b, "permiso")], [[{ encender: false }], [{ encender: true }]], "only the person who directs is shown the switch");
  W.place(a, 0, 0); W.place(c, 1, 0); W.pump(2);
  W.caer(a);
  assert.deepEqual([W.caidos(), W.evs(a, "derribado")], [[], []], "off: nobody is downed");
  send(c, "levantar", { cosa: `d:${a.s.entity}` }); W.pump(12);
  assert.match(W.motivos(c).join(" "), /apagado/);
  send(a, "rendirse"); W.pump(12);
  assert.match(W.motivos(a).join(" "), /Solo quien está derribado/);
  send(a, "encender", { activa: true }); W.pump(2);
  assert.match(W.motivos(a).join(" "), /Encender o apagar una pieza/, "a plain person is refused");
  assert.equal(W.archivos.size, 0, "and nothing was written");
  assert.deepEqual(W.evs(c, "encendido"), [{ activa: false }], "nobody was told of a change that did not happen");
});

test("derribado contract: who directs turns it on (written to the world's file, told to all), it then works, and a repeat is refused", () => {
  const W = mundo(3, null, { directores: [1] });
  const [a, b, c] = W.pages;
  W.place(a, 0, 0); W.place(c, 1, 0); W.pump(2);
  send(b, "encender", { activa: "true" }); W.pump(3);
  assert.equal(W.archivos.size, 0, "a non-boolean `activa` never reaches the switch: nothing written");
  assert.deepEqual(W.evs(a, "encendido"), [{ activa: false }], "and nobody is told of a change");
  send(b, "encender", { activa: true }); W.pump(3);
  assert.deepEqual(W.archivos.get(FICHERO), { schema: ESQUEMA, activa: true });
  for (const p of [a, b, c]) assert.deepEqual(W.evs(p, "encendido").at(-1), { activa: true }, "everybody is told");
  send(b, "encender", { activa: true }); W.pump(3);
  assert.match(W.motivos(b).join(" "), /ya está encendido/);
  W.caer(a);
  assert.equal(W.caidos().length, 1, "on: the fall holds");
  assert.equal(W.evs(a, "derribado").length, 1);
  const tarde = W.inst.join(9), ev: Ev[] = [], s = new ClientSession(tarde, {});
  s.features.tap((f, event, msg) => { ev.push({ f, event, msg: msg as Record<string, unknown> }); });
  tarde.flush(); W.inst.tick(); tarde.flush();
  assert.deepEqual(ev.find((x) => x.event === "encendido")?.msg, { activa: true }, "someone who joins later is told it is on");
});

test("derribado contract: turning it off puts everybody on their feet where they are (each told as lifted by themselves); no folder = it lasts this run", () => {
  const W = mundo(3, { reaparicion: { x: -20, y: 0, z: 5 } }, { directores: [2], carpeta: false });
  const [a, b, c] = W.pages;
  W.place(a, 0, 0); W.place(b, 3, 0); W.place(c, 20, 0); W.pump(2);
  W.caer(a); W.caer(b);
  assert.equal(W.caidos().length, 2);
  send(a, "encender", { activa: false }); W.pump(3);
  assert.equal(W.caidos().length, 2, "a person who does not direct changed nothing");
  assert.match(W.motivos(a).join(" "), /Encender o apagar una pieza/);
  send(c, "encender", { activa: false }); W.pump(3);
  assert.deepEqual(W.caidos(), []);
  assert.equal(W.evs(a, "levanta")[0].por, a.s.entity);
  assert.equal(W.evs(b, "reaparece").length, 0, "standing is not reappearing: nobody is moved");
  assert.equal(W.archivos.size, 0, "no folder to write");
  W.caer(a);
  assert.equal(W.caidos().length, 0, "off: a new fall is not held");
});

test("derribado contract: a struck-down person (lucha's top rung) is the same fall; leaving the world drops the card", () => {
  const W = mundo(2, { reaparicion: { x: -20, y: 0, z: 5 } });
  const [a, b] = W.pages;
  W.place(a, 0, 0); W.place(b, 1, 0); W.pump(2);
  b.s.features.send("lucha", "caer", { quien: b.s.entity, otro: true }); W.pump(2);
  assert.deepEqual(W.caidos(), [`derribado:d:${b.s.entity}`]);
  assert.equal(W.evs(b, "derribado").length, 1);
  W.inst.disconnect(b.s.entity); W.pump(3);
  assert.deepEqual(W.caidos(), [], "gone with the avatar: no card left standing");
  assert.equal(W.log.filter((l) => /reaparece/.test(l)).length, 0, "and nothing was «reappeared»");
});
