// Real button intents, server signals and replicated objects, with no world files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as buttons } from "../features/disparadores/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as objects } from "../features/objetos/client.ts";
import { keeper } from "./util/base.ts";
import { experimentControls, experimentRows } from "../apps/plaza/experiment-controls.ts";
import { fijarIdioma, idiomaActivo } from "../packages/feature/src/idioma.ts";
import { defineFeature, serverPart, type FeatureStorage, type Saved, type StorageOp } from "../packages/feature/src/index.ts";
import { conMundo } from "../features/mundo.ts";
import movers from "../features/movedores/server.ts";
import { crearCliente as moving } from "../features/movedores/client.ts";
import { crearFunciones } from "../features/funciones/server.ts";

const controls = { iniciar: "start", pausar: "pause", reiniciar: "reset", cerrar: "close" };
const pieces = [
  { id: "o1", base: { x: 2, animar: false, giraEje: "ninguno", giraVpm: 0 }, activo: { x: 8, animar: true, giraEje: "y", giraVpm: 10 } },
  { id: "o2", base: { oculto: false }, activo: { oculto: true } },
];
function setup(duration?: number, group: unknown = pieces, language = "es", storage?: FeatureStorage, switches?: string[], reverse = false, builders = 1,
  extra: { moversOff?: boolean; born?: Parameters<typeof crearObjetos>[2]; gate?: Record<string, unknown> } = {}) {
  const triggers = leerDisparadores({ disparadores: Object.values(controls).map(id => ({
    id, nombre: id, tipo: "boton", x: 0, z: 0, alcance: 8, receptores: [{ accion: "suena", sonido: "din" }],
  })) });
  assert.deepEqual(triggers.problemas, []);
  const seed = [2, 4].map(x => ({ modelo: "bloque", nombre: `block${x}`, x, y: 0, z: 0 }));
  const config = [{ id: "group", ...controls, duracion: duration, piezas: group,
    movedores: switches?.map(id => ({ id, base: "a", activo: "b" })) }];
  const parts = switches ? conMundo(reverse ? [movers, crearObjetos()] : [crearObjetos(), movers], file => {
    if (file === "experimentos.json") return config;
    if (file === "movedores.json") return { movedores: [{ id: "gate", nombre: "Gate", modelo: "block", tipo: "interruptor",
      ax: 3, ay: 0, az: 0, bx: 6, by: 0, bz: 0, duracion: 1, evento: "arrive", ...extra.gate }] };
    return undefined;
  }) : [crearObjetos(undefined, seed, extra.born ?? [], language, [], [], undefined, config)];
  if (extra.moversOff !== undefined) {
    // the server's order: the function list is wired before setup and stands between objects and movers
    const list = crearFunciones({ leer: () => ({ movedores: !extra.moversOff }) });
    list.enlace.conectar({ normas: null, presentes: ["movedores"] });
    parts.splice(parts.findIndex(p => p.feature.id === "movedores"), 0, list);
  }
  const events: string[] = [];
  const observer = serverPart(defineFeature({ id: "observer", version: 1, level: "base", describe: "Record signals", intents: {}, events: {} }), api => {
    api.listen("disparadores", "senal", m => { events.push(String(m.disparador)); });
    api.listen("movedores", "llegada", () => { events.push("arrival"); });
  });
  let allowed = true;
  const inst = new Instance({ seed: 1, capacity: 4, k: 3, snapshotEvery: 2,
    storage, features: [observer, ...parts, crearDisparadores({ disparadores: triggers.disparadores })],
    puede: (_w, action, e) => allowed && e < builders && (action === "construir" || action === "dirigir") });
  const connections: ReturnType<typeof inst.join>[] = [];
  function pump(n: number) {
    for (let i = 0; i < n; i++) {
      for (const t of connections) t.flush();
      inst.tick();
      for (const t of connections) t.flush();
    }
  }
  function join() {
    const e = connections.length, t = inst.join(e), d = buttons(), o = objects();
    connections.push(t);
    const s = new ClientSession(t, { identity: keeper(), features: [...d.parts, o.part, ...(switches ? moving().parts : [])],
      view: { label() {}, bounce() {}, place() {}, marcaSuelo() {}, tag() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    pump(3);
    inst.sim.tf.cols.x[e] = inst.sim.tf.cols.z[e] = 0;
    function press(id: string) { assert.ok(s.features.use("disparadores", id).ok); pump(2); }
    function get(id: string) { return s.features.stateOf("objetos").get(id)!; }
    function messages(event = "aviso") { return s.features.log.filter(l => l.feature === "objetos" && l.event === event).map(l => l.msg.motivo); }
    const source = { builder: o.constructor, wires: d.disparadores, here: () => ({ x: 0, y: 0, z: 0 }) };
    const notes: string[] = [];
    return { press, get, messages, s, source, notes, panel: () => experimentControls(source, m => notes.push(m)), wrist: () => experimentRows(source, m => notes.push(m)) };
  }
  return { ...join(), join, pump, events, solids: () => inst.solidosTotales, revoke: () => { allowed = false; }, leave: () => inst.disconnect(0) };
}

test("panel and wrist follow accepted commands, late joins, language switches and expiry", t => {
  const previous = idiomaActivo(); t.after(() => { fijarIdioma(previous); });
  fijarIdioma("en");
  const w = setup(3, pieces, "en", undefined, undefined, false, 2);
  const start = w.panel()[0].controls[0];
  assert.equal(w.wrist()[1].detalle, "Not running");
  start.press();
  assert.equal(w.panel()[0].status, "No command yet");
  w.pump(3);
  const second = w.join(), visitor = w.join();
  assert.equal(second.panel()[0].status, "Running");
  assert.deepEqual(visitor.wrist(), []);
  assert.ok(!visitor.s.features.log.some(l => l.event === "experimento"));
  second.wrist()[1].botones[0].accion(); w.pump(3);
  assert.equal(w.panel()[0].status, "Paused");
  start.press(); w.pump(3);
  assert.match(w.notes.at(-1)!, /State changed/);
  fijarIdioma("es");
  assert.equal(w.wrist()[0].botones[0].texto, "Reanudar");
  assert.equal(w.panel()[0].status, "En pausa");
  w.panel()[0].controls[0].press(); w.pump(65);
  assert.equal(second.panel()[0].status, "Cerrado");
  assert.equal(second.get("o1").x, 2);
  assert.ok(!visitor.s.features.log.some(l => l.event === "experimento"));
});

test("out-of-reach controls explain and recheck; a departed timer owner permits a new start", () => {
  const w = setup(2, pieces, "en", undefined, undefined, false, 2), second = w.join();
  const start = w.panel()[0].controls[0];
  w.source.here = () => ({ x: 50, y: 0, z: 0 });
  assert.equal(w.wrist()[0].botones[0].estilo, "desactivado");
  start.press(); w.pump(3);
  assert.equal(w.notes[0], w.wrist()[0].detalle);
  assert.equal(w.get("o1").x, 2);
  w.press("start"); w.leave(); w.pump(3);
  assert.equal(second.source.builder.experiments()[0].sinReloj, true);
  second.wrist()[0].botones[0].accion(); w.pump(3);
  assert.equal(second.source.builder.experiments()[0].sinReloj, false);
  second.panel()[0].controls[2].press(); w.pump(3);
  assert.equal(second.source.builder.experiments()[0].fase, "reiniciar");
  second.wrist()[3].botones[0].accion(); w.pump(3);
  assert.equal(second.source.builder.experiments()[0].fase, "cerrar");
});

test("the panel and wrist give matching reasons without firing unavailable wires", t => {
  const previous = idiomaActivo(); t.after(() => { fijarIdioma(previous); });
  fijarIdioma("en");
  const w = setup();
  const read = w.source.wires.buttonState;
  for (const [state, expected] of [[{ activa: false }, "Button switched off"], [{ agotado: true }, "Already used"],
    [{ enEspera: true }, "Cooling down"], [{ tipo: "zona" }, "Button unavailable"]] as const) {
    w.source.wires.buttonState = id => ({ ...read(id), ...state });
    assert.equal(w.panel()[0].controls[0].disabled, expected);
    assert.equal(w.wrist()[0].detalle, expected);
    w.panel()[0].controls[0].press(); w.pump(2);
    assert.equal(w.get("o1").x, 2);
  }
});

// Rebuild the feature from a durable prefix, never from live object references.
class Journal implements FeatureStorage {
  entries: StorageOp[] = [];
  version = 0;
  record(feature: string, version: number, op: StorageOp) {
    if (feature !== "objetos") return;
    this.version = version;
    this.entries.push(structuredClone(op));
  }
  load(feature: string): Saved | null {
    if (feature !== "objetos" || !this.entries.length) return null;
    const state = new Map<string, Saved["state"][number][1]>(), store = new Map<string, unknown>();
    for (const op of structuredClone(this.entries)) {
      if (op.op === "s") state.set(op.key, { value: op.value });
      if (op.op === "sd") state.delete(op.key);
      if (op.op === "k") store.set(op.key, op.value);
      if (op.op === "kd") store.delete(op.key);
    }
    return { version: this.version, state: [...state], store: [...store] };
  }
}

test("restart keeps the active phase and never repeats a reset confirmation", () => {
  const journal = new Journal();
  const boot = () => setup(undefined, pieces, "en", journal);
  boot().press("start");
  const restarted = boot();
  restarted.press("pause");
  assert.equal(restarted.get("o1").giraVpm, 0);
  restarted.press("reset");
  const base = boot();
  base.press("reset");
  assert.deepEqual(base.messages(), []);
});

const scenario = [{ id: "o1", base: { x: 2, solido: false }, activo: { x: 9, solido: true } }, pieces[1]];
function seeded() {
  const journal = new Journal();
  const w = setup(undefined, scenario, "es", journal);
  assert.ok(w.s.features.send("objetos", "ajustar", { id: "o1", solido: true,
    bx0: -1, by0: 0, bz0: -1, bx1: 1, by1: 1, bz1: 1 }).ok);
  w.pump(2); w.press("reset");
  return journal;
}

test("two interrupted resets restore the switch and both objects before join, without replaying signals", () => {
  const journal = seeded();
  for (let cycle = 0; cycle < 2; cycle++) {
    const boot = () => setup(undefined, scenario, "es", journal, ["gate"], cycle === 1);
    const w = boot();
    w.press("start");
    assert.deepEqual(w.events, ["start"]);
    assert.equal(w.s.features.stateOf("movedores").get("gate")?.lado, "b");
    const active = boot();
    const visitor = active.join();
    assert.equal(visitor.s.features.stateOf("movedores").get("gate")?.lado, "b");
    assert.deepEqual([visitor.get("o1").bx0, visitor.get("o1").bx1, visitor.get("o2").oculto, active.solids()], [8, 10, true, 1]);
    const mark = journal.entries.length;
    active.press("reset");
    assert.deepEqual(active.events, ["reset"]);
    assert.equal(visitor.s.features.stateOf("movedores").get("gate")?.lado, "a");
    const first = journal.entries.findIndex((op, i) => i >= mark && op.op === "s" && op.key === "o1");
    assert.ok(first >= mark);
    journal.entries.length = first + 1;
    const recovered = boot();
    const late = recovered.join();
    recovered.pump(24);
    assert.deepEqual(recovered.events, []);
    for (const page of [recovered, late]) {
      assert.deepEqual(page.s.features.log.filter(l => l.event === "llegada" || l.event === "disparado"), []);
      const gate = page.s.features.stateOf("movedores").get("gate")!;
      assert.deepEqual([gate.lado, gate.x, gate.marcha], ["a", 3, false]);
      assert.deepEqual([page.get("o1").x, page.get("o1").bx1, page.get("o2").oculto, recovered.solids()], [2, 0, false, 0]);
      assert.deepEqual(page.messages(), []);
    }
    const count = journal.entries.length;
    recovered.press("reset");
    assert.deepEqual(recovered.events, ["reset"]);
    assert.equal(journal.entries.length, count);
    assert.deepEqual(recovered.messages(), []);
  }
});

test("each durable start prefix restores either the entire base or the entire active group", () => {
  const journal = seeded();
  const w = setup(undefined, scenario, "es", journal, ["gate"]);
  const before = journal.entries.length;
  w.press("start");
  const all = journal.entries.slice();
  assert.ok(all.length > before + 2);
  for (let cut = before; cut <= all.length; cut++) {
    journal.entries = all.slice(0, cut);
    const restored = setup(undefined, scenario, "es", journal, ["gate"]);
    const gate = restored.s.features.stateOf("movedores").get("gate")!;
    assert.deepEqual([restored.get("o1").x, restored.get("o1").bx0, restored.get("o2").oculto, gate.lado, restored.solids()],
      cut === before ? [2, 0, false, "a", 0] : [9, 8, true, "b", 1]);
    assert.deepEqual(restored.events, []);
    assert.deepEqual(restored.messages(), []);
  }
});

test("an unavailable last switch prevents every group write", () => {
  const journal = seeded();
  const w = setup(undefined, scenario, "es", journal, ["gate", "missing"]);
  const count = journal.entries.length;
  w.press("start");
  assert.equal(journal.entries.length, count);
  assert.equal(w.get("o1").x, 2);
  assert.equal(w.s.features.stateOf("movedores").get("gate")?.lado, "a");
  assert.equal(w.messages("rechazado").length, 1);
});

test("untimed group: pause only declared motion, late join sees both pieces, reset and close are repeatable", () => {
  const w = setup();
  w.press("pause");
  assert.deepEqual(w.messages(), []);
  w.press("start");
  assert.equal(w.get("o1").x, 8);
  assert.equal(w.get("o1").giraVpm, 10);
  w.press("pause");
  const visitor = w.join();
  assert.equal(visitor.get("o1").animar, false);
  assert.equal(visitor.get("o1").giraVpm, 0);
  assert.equal(visitor.get("o2").oculto, true);
  assert.equal(visitor.get("o2").animar, true);
  visitor.press("reset");
  assert.equal(w.get("o1").x, 8);
  assert.deepEqual(visitor.messages(), []);
  w.pump(30);
  w.press("start");
  assert.equal(visitor.get("o1").animar, true);
  w.press("reset"); w.press("reset");
  assert.equal(visitor.get("o1").x, 2);
  assert.equal(visitor.get("o2").oculto, false);
  w.pump(30);
  w.press("start"); w.press("close"); w.press("close");
  assert.equal(w.get("o1").x, 2);
  assert.deepEqual(w.messages(), ["group: en marcha.", "group: en pausa.", "group: en marcha.", "group: estado inicial restaurado.", "group: en marcha.", "group: cerrado y restaurado."]);
});

test("duplicate start never extends a deadline; pause and resume retain fractional seconds", () => {
  const w = setup(2, pieces, "en");
  w.press("start"); w.pump(12); w.press("start"); w.pump(6);
  w.press("pause"); w.press("pause"); w.pump(50);
  assert.equal(w.get("o1").x, 8);
  w.press("start"); w.pump(12);
  assert.equal(w.get("o1").x, 8);
  w.pump(7);
  assert.equal(w.get("o1").x, 2);
  assert.deepEqual(w.messages(), ["group: running.", "group: paused.", "group: running.", "group: closed and restored."]);
});

test("a missing return box on the last piece prevents every write", () => {
  const w = setup(1, [pieces[0], { id: "o2", base: { solido: true }, activo: { solido: false } }]);
  w.press("start"); w.pump(25);
  assert.equal(w.get("o1").x, 2);
  assert.deepEqual(w.messages(), []);
  assert.match(String(w.messages("rechazado")[0]), /sin cambios/);
});

test("automatic close rechecks the current role", () => {
  const w = setup(1);
  w.press("start"); w.revoke(); w.pump(24);
  assert.equal(w.get("o1").x, 8);
  assert.equal(w.get("o2").oculto, true);
});

test("the timer is detached when the operator leaves", () => {
  const w = setup(1);
  const visitor = w.join();
  w.press("start"); w.leave(); w.pump(24);
  assert.equal(visitor.get("o1").x, 8);
  assert.equal(visitor.get("o2").oculto, true);
});

test("moving a box rebuilds its bounds, reset clears them and cancels pending closure", () => {
  const w = setup(1, [{ id: "o1", base: { x: 2, solido: false }, activo: { x: 9, solido: true } }]);
  assert.ok(w.s.features.send("objetos", "ajustar", { id: "o1", solido: true,
    bx0: -1, by0: 0, bz0: -1, bx1: 1, by1: 1, bz1: 1 }).ok);
  w.pump(2);
  w.press("start");
  const bounds = () => { const o = w.get("o1"); return [o.colision, o.solido, o.bx0, o.bx1]; };
  assert.deepEqual(bounds(), ["caja", true, 8, 10]);
  w.press("reset"); w.pump(25);
  assert.deepEqual(bounds(), ["ninguna", false, 0, 0]);
  assert.equal(w.messages().length, 2);
  w.press("start");
  assert.deepEqual(bounds(), ["caja", true, 8, 10]);
});

const restore = (w: ReturnType<typeof setup>) => { assert.ok(w.s.features.send("objetos", "reiniciar", {}).ok); w.pump(3); };
const things = (w: ReturnType<typeof setup>) => [...w.s.features.stateOf("objetos").entries()].map(([id, o]) => [id, o.nombre, o.x]);

test("restoring the world, then restarting, never revives or overwrites things of a saved experiment", () => {
  const born = [{ modelo: "bloque", nombre: "born", x: 5, y: 0, z: 0 }];
  for (const command of ["start", "pause", "reset"]) {
    const journal = new Journal();
    const boot = () => setup(undefined, pieces, "en", journal, undefined, false, 1, { born });
    const w = boot();
    w.press("start"); if (command !== "start") w.press(command);
    restore(w);
    const left = things(w);
    assert.deepEqual(left.map(t => t.slice(1)), [["born", 5]]);
    const restarted = boot();
    restarted.pump(24);
    const count = journal.entries.length;
    assert.deepEqual(things(restarted), left);
    assert.deepEqual(restarted.events, []);
    assert.deepEqual(restarted.messages(), []);
    for (const id of ["start", "reset", "close"]) restarted.press(id);
    assert.equal(journal.entries.length, count);
    assert.deepEqual(things(restarted), left);
    assert.equal(restarted.messages("rechazado").length, 3);
  }
});

const gateOf = (w: ReturnType<typeof setup>) => {
  const g = w.s.features.stateOf("movedores").get("gate")!;
  return [g.lado, g.x, g.marcha];
};
const phaseOf = (w: ReturnType<typeof setup>) => w.source.builder.experiments()[0].fase;

test("restoring the world returns linked switches and phases at once, and a restart agrees", () => {
  for (const command of ["start", "pause"]) {
    const journal = seeded();
    const boot = () => setup(undefined, scenario, "es", journal, ["gate"]);
    const w = boot();
    w.press("start"); if (command !== "start") w.press(command);
    w.events.length = 0;
    const heard = w.messages().length;
    restore(w);
    assert.deepEqual([gateOf(w), phaseOf(w), things(w), w.solids()], [["a", 3, false], "sinDatos", [], 0]);
    assert.deepEqual([w.events, w.messages().length], [[], heard]);
    assert.deepEqual(w.s.features.log.filter(l => l.event === "llegada"), []);
    assert.equal(journal.load("objetos")!.store.some(([k]) => k.startsWith("exp:")), false);
    const restarted = boot();
    const count = journal.entries.length;
    restarted.pump(24);
    assert.deepEqual([gateOf(restarted), phaseOf(restarted), things(restarted), journal.entries.length], [["a", 3, false], "sinDatos", [], count]);
  }
});

test("restoring the world disarms a running timer and clears the phase of an unlinked group", () => {
  const journal = new Journal();
  const w = setup(1, pieces, "en", journal);
  w.press("start");
  restore(w);
  const count = journal.entries.length;
  w.pump(30);
  assert.deepEqual([phaseOf(w), things(w), w.messages("rechazado"), journal.entries.length], ["sinDatos", [], [], count]);
});

function power(w: ReturnType<typeof setup>, activa: boolean) {
  assert.ok(w.s.features.send("funciones", "poner", { funcion: "movedores", activa }).ok); w.pump(24);
}
const restartOff = (journal: Journal) => setup(undefined, scenario, "es", journal, ["gate"], false, 1, { moversOff: true });
const picture = (w: ReturnType<typeof setup>) => {
  const gate = w.s.features.stateOf("movedores").get("gate");
  return [w.get("o1").x, w.get("o2").oculto, w.solids(), gate?.lado, gate?.x, w.source.builder.experiments()[0].fase];
};

test("restart with movers off writes nothing; switching them on recovers phase and switch without signals", () => {
  const journal = seeded();
  setup(undefined, scenario, "es", journal, ["gate"]).press("start");
  const w = restartOff(journal);
  const count = journal.entries.length;
  w.pump(24);
  assert.equal(w.s.features.stateOf("movedores").get("gate"), undefined);
  assert.equal(w.get("o1").x, 9);
  w.press("reset");
  assert.equal(journal.entries.length, count);
  assert.equal(w.messages("rechazado").length, 1);
  w.events.length = 0;
  power(w, true);
  assert.deepEqual(picture(w), [9, true, 1, "b", 6, "iniciar"]);
  assert.deepEqual([w.events, w.messages(), journal.entries.length], [[], [], count]);
  w.press("pause");
  assert.equal(w.source.builder.experiments()[0].fase, "pausar");
  // recovery happens once: a later off/on keeps whatever the switch holds
  w.press("reset"); w.pump(30); power(w, false); power(w, true);
  assert.deepEqual(picture(w).slice(0, 5), [2, false, 0, "a", 3]);
});

test("an interrupted start waits for the movers, then completes the whole group once", () => {
  const journal = seeded();
  const w = setup(undefined, scenario, "es", journal, ["gate"]);
  const before = journal.entries.length;
  w.press("start");
  journal.entries.length = before + 1; // only the intent reached disk
  const off = restartOff(journal);
  const booted = journal.entries.length;
  off.pump(24);
  assert.deepEqual([off.get("o1").x, off.get("o2").oculto, off.solids(), journal.entries.length], [2, false, 0, booted]);
  power(off, true);
  assert.deepEqual(picture(off), [9, true, 1, "b", 6, "iniciar"]);
  assert.deepEqual([off.events, off.messages()], [[], []]);
  const count = journal.entries.length;
  off.pump(24);
  assert.equal(journal.entries.length, count);
});

test("restoring the world while recovery waits for the movers drops it", () => {
  const journal = seeded();
  setup(undefined, scenario, "es", journal, ["gate"]).press("start");
  const w = restartOff(journal);
  restore(w);
  const count = journal.entries.length;
  power(w, true);
  assert.deepEqual([things(w), w.solids(), gateOf(w), phaseOf(w), journal.entries.length], [[], 0, ["a", 3, false], "sinDatos", count]);
});

test("restoring the world with movers switched off during the run: they come back at their initial side", () => {
  const journal = seeded();
  const w = setup(undefined, scenario, "es", journal, ["gate"], false, 1, { moversOff: false });
  w.press("start");
  assert.deepEqual(gateOf(w), ["b", 6, false]);
  power(w, false);
  restore(w);
  assert.equal(w.s.features.stateOf("movedores").get("gate"), undefined);
  const count = journal.entries.length;
  w.events.length = 0;
  power(w, true);
  assert.deepEqual([gateOf(w), phaseOf(w), things(w), w.solids(), w.events, journal.entries.length], [["a", 3, false], "sinDatos", [], 0, [], count]);
});

// A platform is far from everyone unless the test says otherwise.
const far = { plataforma: true, az: 20, bz: 20 };
const silent = (w: ReturnType<typeof setup>) => assert.deepEqual(w.s.features.log.filter(l => l.event === "llegada"), []);

test("a platform in a group rides there without an arrival, turns round mid-ride, and a repeated command changes nothing", () => {
  const journal = seeded();
  const w = setup(undefined, scenario, "es", journal, ["gate"], false, 1, { gate: far });
  w.press("start");
  w.pump(6);
  const [side, x, moving] = gateOf(w);
  assert.ok(side === "entre" && Number(x) > 3 && Number(x) < 6 && moving);
  const count = journal.entries.length;
  w.press("start");
  assert.equal(journal.entries.length, count);
  const before = Number(gateOf(w)[1]);
  w.press("reset");
  assert.ok(Math.abs(Number(gateOf(w)[1]) - before) <= 0.5, "it turns round where it is");
  w.pump(24);
  assert.deepEqual(gateOf(w), ["a", 3, false]);
  w.press("start"); w.pump(24);
  assert.deepEqual(gateOf(w), ["b", 6, false]);
  assert.deepEqual(w.events, ["start", "start", "reset", "start"]);
  silent(w);
});

test("a platform group cut at any point of the journal restarts whole, before anyone is in and without signals", () => {
  const journal = seeded();
  for (const [command, off, on] of [["start", "a", "b"], ["reset", "b", "a"]] as const) {
    const w = setup(undefined, scenario, "es", journal, ["gate"], false, 1, { gate: far });
    const before = journal.entries.length;
    w.press(command); // the ride is still on when the server dies
    assert.equal(gateOf(w)[2], true);
    const all = journal.entries.slice();
    assert.ok(all.length > before + 2);
    for (const reverse of [false, true]) for (let cut = before; cut <= all.length; cut++) {
      journal.entries = all.slice(0, cut);
      const restored = setup(undefined, scenario, "es", journal, ["gate"], reverse, 1, { gate: far });
      const side = cut === before ? off : on;
      assert.deepEqual([...gateOf(restored), restored.get("o1").x], side === "b" ? ["b", 6, false, 9] : ["a", 3, false, 2]);
      const count = journal.entries.length;
      restored.pump(24);
      assert.deepEqual([restored.events, restored.messages(), journal.entries.length], [[], [], count]);
      silent(restored);
    }
    journal.entries = all;
  }
});

test("a platform never enters a person: it waits, and restoring the world takes it back", () => {
  const w = setup(undefined, scenario, "es", seeded(), ["gate"], false, 1, { gate: { plataforma: true, ay: 1, by: 1, bx: 0 } });
  w.press("start"); w.pump(40);
  const [side, x, moving] = gateOf(w);
  assert.ok(side === "entre" && Number(x) > 0.5 && moving);
  w.events.length = 0;
  restore(w); w.pump(30);
  assert.deepEqual([gateOf(w), phaseOf(w), w.events], [["a", 3, false], "sinDatos", []]);
  silent(w);
});

test("movers switched on after a restart: the platform rides to the saved side instead of jumping", () => {
  const journal = seeded();
  setup(undefined, scenario, "es", journal, ["gate"], false, 1, { gate: far }).press("start");
  const w = setup(undefined, scenario, "es", journal, ["gate"], false, 1, { gate: far, moversOff: true });
  w.pump(24);
  assert.ok(w.s.features.send("funciones", "poner", { funcion: "movedores", activa: true }).ok); w.pump(6);
  assert.equal(gateOf(w)[0], "entre");
  w.pump(30);
  assert.deepEqual([gateOf(w), phaseOf(w), w.events], [["b", 6, false], "iniciar", []]);
  silent(w);
});

const mark = (j: Journal) => j.load("objetos")!.store.find(([k]) => k === "exp:group")![1] as Record<string, unknown>;
const ticksToClose = (w: ReturnType<typeof setup>) => { let n = 0; while (phaseOf(w) === "iniciar" && n < 200) { w.pump(1); n++; } return n; };

test("a count cut by a crash stands still after the restart and goes on with what was left", () => {
  const journal = new Journal();
  const boot = () => setup(3, pieces, "en", journal);
  const w = boot();
  w.press("start");
  const first = journal.entries.length;
  w.pump(45);
  assert.equal(journal.entries.length - first, 2, "one note per second");
  assert.deepEqual(Object.keys(mark(journal)).sort(), ["config", "mando", "pending", "resta"]);
  assert.equal(mark(journal).resta, 20);
  const back = boot();
  back.pump(80);
  assert.deepEqual([phaseOf(back), back.source.builder.experiments()[0].sinReloj, back.get("o1").x, back.events, back.messages()], ["iniciar", true, 8, [], []]);
  back.press("start");
  assert.equal(mark(journal).resta, 20);
  const n = ticksToClose(back);
  assert.ok(n >= 15 && n <= 22, `closed after ${n}`);
  assert.deepEqual([phaseOf(back), back.get("o1").x, back.events], ["cerrar", 2, ["start"]]);
  assert.equal(mark(journal).resta, undefined);
  assert.equal(phaseOf(boot()), "cerrar");
});

test("an orderly stop or a pause keeps the exact time left, across two restarts", () => {
  const journal = new Journal();
  const boot = () => setup(3, pieces, "en", journal);
  const w = boot();
  w.press("start"); w.pump(10); w.leave();
  const rest = Number(mark(journal).resta);
  assert.ok(rest > 40 && rest < 52, `left ${rest}`);
  const back = boot();
  back.press("pause"); back.pump(30);
  assert.equal(mark(journal).resta, rest);
  const again = boot();
  assert.equal(phaseOf(again), "pausar");
  again.press("start");
  const n = ticksToClose(again);
  assert.ok(n >= rest - 5 && n <= rest + 2, `closed after ${n}`);
});

test("a restarted count needs an allowed person, and an unusable mark falls back to a whole count", () => {
  const journal = new Journal();
  const boot = () => setup(3, pieces, "en", journal);
  boot().press("start");
  const w = boot(), count = journal.entries.length;
  w.revoke(); w.press("start"); w.pump(80);
  assert.deepEqual([w.get("o1").x, journal.entries.length], [8, count]);
  const saved = mark(journal);
  for (const resta of [undefined, -1, 1.5, 61, "20", null]) {
    journal.record("objetos", journal.version, { op: "k", key: "exp:group", value: { ...saved, resta } } as StorageOp);
    const back = boot();
    back.press("start");
    assert.equal(mark(journal).resta, 60, String(resta));
  }
});
