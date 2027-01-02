// ancestros: the server contract, headless (in-memory world, pages pumped by ticks). The happy path, the lit/asleep hysteresis, the law
// rotation and the walls are in test/ancestros.test.ts; here the edges a refactor could break: what `hablar` refuses (and that a refusal
// does not advance the turn), that WHO spoke comes from the connection, the rate limit, one counter per hologram, a bad hall/hologram
// line left out with a log line, and that leaving forgets who was near.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { CERCA_M, DESPIERTA_M, HABLAR_M, LEYES, NUESTRAS } from "../features/ancestros/feature.ts";
import { crearAncestros } from "../features/ancestros/server.ts";
import { crearCliente } from "../features/ancestros/client.ts";
import type { Holograma, Muro } from "../features/ancestros/server.ts";

type Ev = { event: string; msg: Record<string, unknown> };
const UNO: Holograma = { id: "uno", nombre: "Uno", x: 0, z: 0, radio: HABLAR_M };
const DOS: Holograma = { id: "dos", nombre: "Dos", x: 100, z: 0, radio: HABLAR_M };

function mundo(n: number, o: { hologramas?: Holograma[]; muros?: Muro[] } = { hologramas: [UNO], muros: [] }) {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearAncestros(o)], log: (l) => log.push(l) });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), cli = crearCliente(), ev: Ev[] = [];
    const s = new ClientSession(t, { features: cli.parts });
    s.features.tap((f, event, msg) => { if (f === "ancestros") ev.push({ event, msg: msg as Record<string, unknown> }); });
    return { t, s, ev };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const claves = () => [...inst.features.allState()].map(([k]) => k).sort();
  return { inst, pages, pump, place, log, claves };
}
const dice = (p: { ev: Ev[] }) => p.ev.filter((x) => x.event === "dice").map((x) => x.msg);
const rechazos = (p: { ev: Ev[] }) => p.ev.filter((x) => x.event === "rechazado").map((x) => String(x.msg.motivo));
const hablar = (p: { s: ClientSession }, msg: Record<string, unknown>) => { try { p.s.features.send("ancestros", "hablar", msg as never); } catch { /* a page may refuse before sending: also fine */ } };

test("ancestros contract: a malformed or unknown hologram key is refused with a reason, nobody hears a law, and the turn does not advance", () => {
  const W = mundo(2); const [a, b] = W.pages;
  W.pump(3); W.place(a, 0, 1); W.place(b, 2, 0); W.pump(6);
  for (const malo of ["", "nadie", "UNO", "../uno", "x".repeat(40), 7, null]) { hablar(a, { pnj: malo }); W.pump(30); } // 30 ticks = the burst refills between tries
  assert.deepEqual([dice(a).length, dice(b).length], [0, 0], "no law said to anybody");
  assert.ok(rechazos(a).length >= 4, `each refusal says why: ${rechazos(a).join(" | ")}`);
  assert.ok(rechazos(a).every((r) => r.length > 0 && r.length <= 160));
  assert.equal(rechazos(b).length, 0, "only the asker is told of a refusal");
  hablar(a, { pnj: "uno" }); W.pump(3);
  assert.equal(dice(a).length, 1);
  assert.equal(dice(a)[0].ley, 1, "after all the refusals the first law is still the first");
});

test("ancestros contract: a refusal from afar does not use up a law; the next person near hears the first", () => {
  const W = mundo(2); const [lejos, cerca] = W.pages;
  W.pump(3); W.place(lejos, 0, HABLAR_M + 6); W.place(cerca, 0, 1); W.pump(6);
  hablar(lejos, { pnj: "uno" }); W.pump(30);
  assert.match(rechazos(lejos).join(" "), /Acércate a Uno/);
  assert.deepEqual(dice(cerca), [], "the person near hears nothing of a refused call");
  hablar(cerca, { pnj: "uno" }); W.pump(3);
  assert.equal(dice(cerca)[0].ley, 1);
  assert.equal(dice(cerca)[0].regla, NUESTRAS[0].id);
});

test("ancestros contract: who spoke comes from the connection — a message naming someone else changes nothing", () => {
  const W = mundo(3); const [a, b, lejos] = W.pages;
  W.pump(3); W.place(a, 0, 1); W.place(b, 2, 2); W.place(lejos, 0, CERCA_M + 20); W.pump(6);
  hablar(a, { pnj: "uno", quien: b.s.entity, x: 500, z: 500, ley: 3, texto: "otra cosa" });
  W.pump(3);
  for (const p of [a, b]) {
    assert.equal(dice(p).length, 1);
    assert.equal(dice(p)[0].quien, a.s.entity, "always the sender");
    assert.equal(dice(p)[0].texto, LEYES[0], "the text is the server's, not the message's");
    assert.deepEqual([dice(p)[0].x, dice(p)[0].z], [UNO.x, UNO.z], "the place is the hologram's");
  }
  assert.deepEqual(dice(lejos), [], "out of CERCA_M: nothing");
});

test("ancestros contract: the rate limit holds — a flood in one instant lets only the burst of 2 through", () => {
  const W = mundo(1); const [a] = W.pages;
  W.pump(3); W.place(a, 0, 1); W.pump(6);
  for (let i = 0; i < 8; i++) hablar(a, { pnj: "uno" });
  W.pump(3);
  assert.equal(dice(a).length, 2, "burst 2");
  assert.deepEqual(dice(a).map((d) => d.ley), [1, 2], "in turn");
  W.pump(30);
  hablar(a, { pnj: "uno" }); W.pump(3);
  assert.equal(dice(a).length, 3, "refilled");
});

test("ancestros contract: each hologram keeps its own turn, and a bad hologram or wall line is left out with a log line", () => {
  const malos: Holograma[] = [{ id: "UNO!", nombre: "x", x: 5, z: 5 }, { id: "sin-sitio", nombre: "x", x: Number.NaN, z: 0 }];
  const murosMalos: Muro[] = [{ id: "Mal Id", x0: 0, z0: 0, x1: 1, z1: 1 }, { id: "plano", x0: 2, z0: 2, x1: 2, z1: 3 }, { id: "bueno", x0: 10, z0: 10, x1: 11, z1: 12 }];
  const W = mundo(1, { hologramas: [UNO, DOS, ...malos], muros: murosMalos });
  const [a] = W.pages;
  assert.deepEqual(W.claves(), ["ancestros:dos", "ancestros:muro-bueno", "ancestros:uno"], "only the good lines are in the world");
  assert.equal(W.log.filter((l) => /no tiene una caja válida y no se pone/.test(l)).length, 2, `two walls said: ${W.log.join(" | ")}`);
  assert.equal(W.log.filter((l) => /no tiene clave o sitio y no se pone/.test(l)).length, 2, "two holograms said");
  assert.ok(W.log.some((l) => /con 2 holograma\(s\)/.test(l)));
  W.pump(3); W.place(a, 0, 1); W.pump(6);
  hablar(a, { pnj: "uno" }); W.pump(30); hablar(a, { pnj: "uno" }); W.pump(3);
  W.place(a, 100, 1); W.pump(6);
  hablar(a, { pnj: "dos" }); W.pump(3);
  assert.deepEqual(dice(a).map((d) => [d.pnj, d.ley]), [["uno", 1], ["uno", 2], ["dos", 1]], "«dos» starts at the first law, whatever «uno» said");
});

test("ancestros contract: the wake-up is told once per approach and only to who came; leaving the world forgets who was near", () => {
  const W = mundo(2); const [a, b] = W.pages;
  W.pump(3); W.place(a, 0, DESPIERTA_M - 1); W.place(b, 0, 40); W.pump(12);
  const despierta = (p: { ev: Ev[] }) => p.ev.filter((x) => x.event === "despierta").map((x) => x.msg);
  assert.deepEqual(despierta(a), [{ pnj: "uno", nombre: "Uno" }], "told once, though many looks passed");
  assert.deepEqual(despierta(b), []);
  W.inst.disconnect(a.s.entity); W.pump(8);
  assert.equal(W.claves().length, 1);
  const c = W.inst.join(5), cs = new ClientSession(c, { features: crearCliente().parts }), ev: Ev[] = [];
  cs.features.tap((f, event, msg) => { if (f === "ancestros") ev.push({ event, msg: msg as Record<string, unknown> }); });
  W.pages.push({ t: c, s: cs, ev });
  W.pump(2); W.place({ s: cs }, 0, 2); W.pump(12);
  assert.equal(despierta({ ev }).length, 1, "a person who arrives later is told as well, whatever the one who left was");
});
