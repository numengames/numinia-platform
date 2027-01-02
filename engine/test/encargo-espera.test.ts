// A07-M11E — a cable's waiting step set off by an AI that builds on someone's request asks again when its time comes. Pressing asks nobody's
// permission, and a person, or an AI without a request, is as before. Headless, 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { razon } from "../packages/agent/src/recibo.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { ENCARGO_TICKS } from "../features/objetos/feature.ts";

const guests = signer("una-clave-de-invitados-larga"), agents = signer("otra-clave-de-agentes-larga");
const NOW = Date.parse("2026-12-08T12:00:00Z"), S = 20;
const rolesFalso = serverPart(defineFeature({ id: "roles", version: 1, describe: "test stand-in for the roles feature's event «ia»",
  events: { ia: { describe: "an AI is here", fields: { quien: { kind: "int", min: 0, max: 65535 }, escalon: { kind: "int", min: 0, max: 4, default: 0 } }, announce: "silent" } } }),
(api: ServerApi) => { api.onIdentify((e, w) => { if (w.id.startsWith("ia-")) api.emit("ia", { quien: e, escalon: 4 }, "server"); }); });
const suena = (sonido: string, espera = 0) => ({ accion: "suena", sonido, espera });
const CABLES = [
  { id: "boton", nombre: "Timbre", tipo: "boton", x: 0, z: 0, radio: 4, receptores: [suena("a"), suena("b", 2), suena("c", 2), suena("d", 2)] },
  { id: "largo", nombre: "Largo", tipo: "boton", x: 0, z: 0, radio: 4, receptores: [suena("a"), suena("z", 60)] },
  { id: "zona", nombre: "Zona", tipo: "zona", x: 20, z: 0, radio: 2, receptores: [suena("e"), suena("f", 2)], al_salir: [suena("g"), suena("h", 2)] },
  { id: "senal", nombre: "Aviso", tipo: "senal", senal: "ya", receptores: [suena("i"), suena("j", 2)] },
];

function mundo(idioma = "es") {
  const no = new Set<string>(), log: string[] = [], hechos: { s: string; t: number }[] = [];
  const oido = serverPart(defineFeature({ id: "oido", version: 1, describe: "hears what the cables do", events: { senal: { describe: "a named signal", fields: { evento: { kind: "text", maxBytes: 16 }, quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" } } }),
    (api: ServerApi) => { api.listen("disparadores", "accion", (m) => { hechos.push({ s: String(m.sonido), t: api.tick() }); return true; }); senal = (quien) => api.emit("senal", { evento: "ya", quien }, "server"); });
  let senal: (quien: number) => void = () => {};
  const { disparadores, problemas } = leerDisparadores({ disparadores: CABLES }, idioma); assert.deepEqual(problemas, []);
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, log: (l) => log.push(l), identitySign: guests, now: () => NOW,
    features: [crearObjetos(undefined, [], [], idioma), crearDisparadores({ disparadores, idioma, fuentes: [{ feature: "oido", evento: "senal", campo: "evento" }] }), rolesFalso, oido],
    agentes: { sign: agents, nombre: (id) => id }, puede: (w, accion) => !no.has(`${w?.id} ${accion}`) });
  const pumps = new Set<() => void>();
  const pump = (n = 6) => { for (let i = 0; i < n; i++) { for (const p of pumps) p(); inst.tick(); } };
  const cerca = (e: number, x = 0) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(0); };
  const alta = (s: ClientSession, paso: () => void) => {
    const motivos: string[] = []; s.features.tap((f, e, m) => { if (f === "disparadores" && e === "rechazado") motivos.push(String(m.motivo)); });
    pumps.add(paso); pump(24); cerca(s.entity); pump();
    return { s, e: s.entity, motivos, pulsa: (id = "boton") => { assert.equal(s.features.send("disparadores", "pulsar", { disparador: id }).ok, true); pump(3); }, salir: () => { pumps.delete(paso); inst.disconnect(s.entity); } };
  };
  const persona = () => { const t = inst.join(0); let k: string | null = null; const s = new ClientSession(t, { identity: { load: () => k, save: (x) => { k = x; } } }); return alta(s, () => { t.flush(); s.tick(0, 0); }); };
  const ia = (id: string) => { const t = inst.join(0), c = new Cuerpo(t, emitirAgente(agents, id, today(NOW))); return alta(c.s, () => { t.flush(); c.paso(); }); };
  const ana = persona(), lia = ia("lia");
  const encargo = (quien = lia, por = ana.e) => { assert.equal(quien.s.features.send("objetos", "encargo", { por, tope: 5 }).ok, true); pump(3); };
  /** What ran since the last time it was asked, in order. */
  const sono = () => hechos.splice(0).map((h) => h.s).join("");
  const retiradas = () => log.filter((l) => l.includes("no se hace lo que esperaba"));
  return { inst, no, hechos, ana, lia, pump, cerca, persona, ia, encargo, sono, retiradas, senal: (q: number) => senal(q) };
}
type Mundo = ReturnType<typeof mundo>;
const CADUCADO = /^Ese encargo ya terminó/, AUSENTE = /^No te encuentro cerca/, SIN_CONSTRUIR = /^Tú no puedes construir/;

test("A07-M11E 1: all in order, every step runs at its time; a request that stopped being good stops the waiting steps", () => {
  const bien = mundo(); bien.encargo(); bien.lia.pulsa(); bien.pump(6 * S);
  const t = bien.hechos.map((h) => h.t - bien.hechos[0]!.t);
  assert.deepEqual(t, [0, 2 * S, 4 * S, 6 * S]); assert.equal(bien.sono(), "abcd"); assert.deepEqual(bien.lia.motivos, []);
  const casos: [string, RegExp, (m: Mundo) => void][] = [
    ["closed", CADUCADO, (m) => m.encargo(m.lia, -1)],
    ["closed and opened again: another request", CADUCADO, (m) => { m.encargo(m.lia, -1); m.encargo(); }],
    ["closed and opened for somebody else", CADUCADO, (m) => { const b = m.persona(); m.encargo(m.lia, -1); m.encargo(m.lia, b.e); }],
    ["the person left", AUSENTE, (m) => m.ana.salir()],
    ["the person is far", AUSENTE, (m) => m.cerca(m.ana.e, 90)],
    ["somebody else in the person's seat", AUSENTE, (m) => { m.ana.salir(); const b = m.persona(); assert.equal(b.e, m.ana.e, "the same seat"); }],
    ["the person may not build any more", SIN_CONSTRUIR, (m) => m.no.add(`${m.ana.s.who!.id} construir`)],
    ["the AI may not build any more", /^No puedes construir aquí/, (m) => m.no.add("ia-lia construir")],
  ];
  for (const [que, motivo, pasa] of casos) {
    const m = mundo(); m.encargo(); m.lia.pulsa(); assert.equal(m.sono(), "a", que);
    pasa(m); m.pump(7 * S);
    assert.equal(m.sono(), "", que); assert.equal(m.lia.motivos.length, 1, que); assert.match(m.lia.motivos[0]!, motivo, que); assert.equal(m.retiradas().length, 1, que);
  }
  const m = mundo(); m.encargo(); m.lia.pulsa("largo"); m.pump(61 * S);
  assert.equal(m.sono(), "a", "expired"); assert.match(m.lia.motivos[0]!, CADUCADO);
  // renewed in time, it is the same request
  const r = mundo(); r.encargo(); r.lia.pulsa("largo");
  for (let i = 0; i < 8; i++) { r.pump(ENCARGO_TICKS - 40); r.encargo(); }
  assert.equal(r.sono(), "az", "a renewed request goes on");
});

test("A07-M11E 1b: pressing with the request already expired is no way round: only what runs at once runs", () => {
  const m = mundo(); m.encargo(); m.pump(ENCARGO_TICKS + 5); m.lia.pulsa(); m.pump(7 * S);
  assert.equal(m.sono(), "a"); assert.equal(m.lia.motivos.length, 1);
});

test("A07-M11E 2: the AI leaves and another takes its seat, with a good request of its own: the steps do not run and it is told nothing", () => {
  const m = mundo(); m.encargo(); m.lia.pulsa(); m.lia.salir();
  const eva = m.ia("eva"); assert.equal(eva.e, m.lia.e, "the same seat"); m.encargo(eva); m.sono();
  m.pump(7 * S);
  assert.equal(m.sono(), ""); assert.deepEqual(eva.motivos, []); assert.equal(m.retiradas().length, 1); assert.match(m.retiradas()[0]!, /ia-lia/);
  eva.pulsa(); assert.equal(m.sono(), "a", "its own press is its own");
});

test("A07-M11E 3: a step taken out does not bring the next one forward, and what was taken out leaves room", () => {
  const m = mundo(), clave = `${m.ana.s.who!.id} construir`; m.encargo(); m.lia.pulsa();
  const t0 = m.hechos[0]!.t; m.no.add(clave); m.pump(2 * S); m.no.delete(clave); m.pump(5 * S);
  assert.deepEqual(m.hechos.map((h) => [h.s, h.t - t0]), [["a", 0], ["c", 4 * S], ["d", 6 * S]]); m.sono();
  // more presses than the list holds (512 steps), three waiting steps each, all taken out: the last chain still fits whole
  m.encargo(m.lia, -1); m.encargo(); m.no.add(clave);
  for (let i = 0; i < 180; i++) { m.lia.pulsa(); m.pump(17); }
  m.pump(7 * S); assert.equal(m.sono(), "a".repeat(180));
  m.no.delete(clave); m.ana.pulsa(); m.pump(6 * S); assert.equal(m.sono(), "abcd");
});

test("A07-M11E 4: a person with or without permission, an AI without a request, zones, the way out and signals: as before", () => {
  const m = mundo(), todos = [`${m.ana.s.who!.id} construir`, "ia-lia construir"];
  for (const quien of [m.ana, m.lia]) for (const antes of [false, true]) {
    m.no.clear(); if (antes) todos.forEach((x) => m.no.add(x));
    quien.pulsa(); todos.forEach((x) => m.no.add(x)); m.pump(7 * S);
    assert.equal(m.sono(), "abcd");
  }
  m.lia.pulsa(); m.lia.salir(); m.pump(7 * S); assert.equal(m.sono(), "abcd", "an AI without a request that leaves");
  const n = mundo(); n.encargo(); n.cerca(n.lia.e, 20); n.pump(3); n.cerca(n.lia.e); n.pump(3); n.senal(n.lia.e);
  n.encargo(n.lia, -1); n.pump(3 * S);
  assert.equal([...n.sono()].sort().join(""), "efghij"); assert.deepEqual(n.lia.motivos, []);
});

test("A07-M11E 5: one notice and one log line per chain, with the reason, in Spanish and in English", () => {
  for (const [idioma, dice] of [["es", /^Ese encargo ya terminó: .* Sin hacer: lo que esperaba en «Timbre»\.$/], ["en", /^That request is over: .* Not done: what was waiting in «Timbre»\.$/]] as const) {
    const m = mundo(idioma); m.encargo(); m.lia.pulsa(); m.lia.pulsa(); m.encargo(m.lia, -1); m.pump(7 * S);
    assert.equal(m.lia.motivos.length, 2, "two chains"); assert.equal(m.retiradas().length, 2);
    assert.match(m.lia.motivos[0]!, dice); assert.deepEqual(m.ana.motivos, []);
    if (idioma === "es") assert.match(razon(m.lia.motivos[0]!, "en"), /request is over/);
  }
});
