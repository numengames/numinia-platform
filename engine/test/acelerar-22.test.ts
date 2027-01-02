// Card 22: a quest step is completed by what the server SAW the person do, never by where they stand. Over the real pieces (buttons, things to
// carry, the hoop, the dash) and the real simulation: each action counts when done and does not when only near, moved by something else, refused,
// done before its turn or claimed by the page. Then repetitions, streaks and compound quests (ordered steps, and a grupo in any order).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { checkWorld } from "../packages/cli/src/check-world.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { FeatureStorage, Saved, StorageOp } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { BTN_JUMP, BTN_RUN } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { crearBotones } from "../features/botones/server.ts";
import { crearCanasta } from "../features/canasta/server.ts";
import { FUERZA_IDEAL } from "../features/canasta/feature.ts";
import { crearCogibles } from "../features/cogibles/server.ts";
import { crearImpulso } from "../features/impulso/server.ts";
import { leerMision } from "../features/misiones/formato.ts";
import { crearMovimiento } from "../features/misiones/movimiento.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearTrepar } from "../features/trepar/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { keeper } from "./util/base.ts";

type Msg = Record<string, unknown>;
/** What the server would write to disk, in memory. */
class Kept implements FeatureStorage {
  readonly d = new Map<string, Saved>();
  load(f: string): Saved | null { return this.d.get(f) ?? null; }
  record(f: string, version: number, op: StorageOp): void {
    const x = this.d.get(f) ?? { version, state: [], store: [] };
    if (op.op === "k") x.store = [...x.store.filter(([k]) => k !== op.key), [op.key, op.value]];
    this.d.set(f, x);
  }
}
const H = (id: string, accion: string, extra: Msg = {}) => ({ id, tipo: "hace", texto: `Do ${accion}`, accion, ...extra });
const quest = (pasos: unknown[], id = "q") => ({ formato: "mision@1", id, titulo: id, descripcion: "A test errand.", pasos });
const guide = (ids: string[]) => ({ formato: "pnj@1", id: "guide", nombre: "Guide", posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: "n" }], nodos: { n: { texto: "Hello.", opciones: [...ids.map((m) => ({ texto: m, accion: { tipo: "dar_mision", mision: m } })), { texto: "Bye.", accion: { tipo: "despedir" } }] } } } });
// a stand-in for whatever moves people without their asking: a blast, a lift, a teleport
const mover = defineFeature({ id: "shover", version: 1, level: "base", describe: "Stand-in for the test.", intents: { up: { describe: "Up.", spoken: "up", fields: {} }, far: { describe: "Far.", spoken: "far", fields: {} } }, events: {} });
const moverServer = serverPart(mover, (api) => {
  api.on("up", (e) => { api.ordenar(e, { empujar: { vx: 0, vy: 8, vz: 0 } }); });
  api.on("far", (e) => { const p = api.position(e)!; api.ordenar(e, { poner: { x: p.x + 30, y: 0, z: p.z } }); });
});

function world(quests: ReturnType<typeof quest>[], storage?: Kept, extra: ReturnType<typeof serverPart>[] = []) {
  const file = (dir: string, x: { id: string }) => ({ fichero: `${dir}/${x.id}.json`, texto: JSON.stringify(x) });
  const log: string[] = [];
  const inst = new Instance({
    seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: (l) => log.push(l), identitySign: signer("a-long-enough-test-key"), storage, puede: () => false, // nobody here may build
    features: [
      crearBotones({ botones: [{ id: "red", nombre: "Red", x: 0, z: 0, radio: 3 }, { id: "blue", nombre: "Blue", x: 1, z: 0, radio: 3 }] }),
      crearCogibles({ cosas: [{ id: "box", nombre: "Box", x: 0, z: 1 }, { id: "key", nombre: "Key", x: 1, z: 1 }] }),
      crearCanasta({ sitios: [{ id: "hoop", nombre: "Hoop", x: 0, z: 0, radio: 4.5, remoto: true }] }),
      crearImpulso(), moverServer, ...extra,
      ...crearMisiones({ aventura: { misiones: quests.map((q) => file("misiones", q)), pnj: [file("pnj", guide(quests.map((q) => q.id)))], cosas: [] } }),
    ],
  });
  const id = keeper();
  const enter = () => {
    const t = inst.join(0), m = crearCliente(), seen: { f: string; ev: string; msg: Msg }[] = [];
    const s = new ClientSession(t, { identity: id, features: [...m.parts], view: { label() {}, bounce() {}, tag() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    s.features.tap((f, ev, msg) => { seen.push({ f, ev, msg }); });
    const pump = (n = 3, mx = 0, mz = 0, b = 0) => { for (let i = 0; i < n; i++) { s.tick(mx, mz, b); t.flush(); inst.tick(); t.flush(); } };
    const send = (f: string, intent: string, msg: Msg = {}) => { s.features.send(f, intent, msg); pump(); };
    const place = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); pump(1); };
    /** the step the book says is next, or "done" */
    const step = (q = "q") => { const l = m.misiones.libro().find((x) => x.id === q); return l?.estado === "hecha" ? "done" : l?.paso; };
    const jump = () => { pump(1, 0, 0, BTN_JUMP); pump(30); };
    const throwBall = (fuerza: number) => { pump(6); const n = shots().length; send("canasta", "lanzar", { sitio: "hoop", fuerza, giro: 0, via: "raton" }); assert.equal(shots().length, n + 1, "one throw, told once to the page"); return shots().at(-1)!.canasta === true; };
    const shots = () => seen.filter((x) => x.f === "canasta" && x.ev === "tiro").map((x) => x.msg);
    const notices = () => seen.filter((x) => x.f === "misiones" && x.ev === "aviso").map((x) => String(x.msg.texto));
    pump(4);
    return { t, s, m, pump, send, place, step, jump, throwBall, notices, seen };
  };
  const p = enter();
  const accept = () => quests.forEach((q, i) => { p.place(0, 0); p.send("pnj", "hablar", { pnj: "guide" }); p.send("pnj", "elegir", { pnj: "guide", opcion: i + 1 }); p.send("pnj", "adios", { pnj: "guide" }); p.pump(12); assert.equal(p.step(q.id), 0, `${q.id} is in the book`); });
  return { ...p, inst, log, enter, accept };
}
/** Throw until the server says what we want (its tremor is random but seeded): how many of each it took. */
const until = (w: { throwBall: (f: number) => boolean }, basket: boolean) => { for (let i = 0; i < 40; i++) if (w.throwBall(basket ? FUERZA_IDEAL : 0) === basket) return; assert.fail("never happened"); };

test("format: the new actions read with cual, veces and seguidas; a wrong mix says where and how to fix", () => {
  const read = (p: unknown) => leerMision(quest([p]));
  const wrong = (p: unknown, path: string) => { const r = read(p); assert.ok(!r.ok && r.issues.some((i) => i.path === `pasos[0].${path}`), `${JSON.stringify(p)} → ${path}`); };
  const ok = read(H("a", "encesta", { cual: "hoop", veces: 3, seguidas: true }));
  assert.ok(ok.ok, JSON.stringify(ok));
  assert.deepEqual(ok.value.pasos[0], H("a", "encesta", { cual: "hoop", veces: 3, seguidas: true }));
  assert.ok(read(H("a", "coloca", { modelo: "bloque", veces: 4 })).ok, "building actions repeat too");
  wrong(H("a", "salta", { cual: "red" }), "cual");
  wrong(H("a", "abre_cable", { veces: 2 }), "veces");
  for (const veces of [0, 51, 1.5, "3"]) wrong(H("a", "salta", { veces }), "veces");
  wrong(H("a", "encesta", { seguidas: true }), "seguidas");
  wrong(H("a", "tira_canasta", { veces: 3, seguidas: true }), "seguidas");
});

test("movement: walking, running, jumping, the air jump and the dash each count when the person does them", () => {
  const w = world([quest([H("a", "camina"), H("b", "corre"), H("c", "salta"), H("d", "doble_salto"), H("e", "impulso")])]);
  w.accept();
  w.pump(30, 0, 127, BTN_RUN);
  assert.equal(w.step(), 0, "running is not walking");
  w.pump(100, 0, -127); assert.equal(w.step(), 1, "walked");
  w.pump(100, 127, 0); assert.equal(w.step(), 1, "walking is not running");
  w.pump(100, -127, 0, BTN_RUN); w.pump(10); assert.equal(w.step(), 2, "ran");
  w.jump(); assert.equal(w.step(), 3, "jumped");
  w.jump(); assert.equal(w.step(), 3, "one jump is not two");
  w.pump(1, 0, 0, BTN_JUMP); w.pump(6); w.pump(1, 0, 0, BTN_JUMP); w.pump(40); assert.equal(w.step(), 4, "jumped again in the air");
  w.send("impulso", "impulso", { dx: 1, dz: 0 }); w.pump(5);
  assert.equal(w.step(), "done", "dashed");
});

test("movement: being moved is not moving — a teleport, a shove upwards, a stick against nothing pressed", () => {
  for (const accion of ["camina", "corre", "salta", "doble_salto", "impulso", "trepa"]) {
    const w = world([quest([H("a", accion)])]);
    w.accept();
    const x0 = w.inst.sim.tf.cols.x[w.s.entity]; let top = 0;
    for (let i = 0; i < 3; i++) { w.send("shover", "far"); w.pump(5); }
    for (let i = 0; i < 2; i++) { w.send("shover", "up"); top = Math.max(top, w.inst.sim.tf.cols.y[w.s.entity]); w.pump(50); }
    // carried along in small steps (a lift, a moving floor), with the person asking nothing
    for (let i = 0; i < 60; i++) { w.inst.sim.tf.cols.x[w.s.entity] += fx(0.25); w.pump(1); }
    assert.ok(w.inst.sim.tf.cols.x[w.s.entity] - x0 > fx(90) && top > fx(0.5), "the body did move");
    assert.equal(w.step(), 0, `${accion}: nothing was done`);
  }
});

test("movement: only what is done while the step is the one to do counts, and it starts from zero", () => {
  const w = world([quest([H("a", "pulsa_boton"), H("b", "camina"), H("c", "salta")])]);
  w.accept();
  w.pump(100, 0, 127); w.jump(); w.place(0, 0);
  assert.equal(w.step(), 0);
  w.send("botones", "pulsar", { boton: "red" });
  assert.equal(w.step(), 1);
  w.pump(20); assert.equal(w.step(), 1, "the walk before its turn is not kept");
  w.pump(100, 0, 127); assert.equal(w.step(), 2);
});

test("button and things: standing beside them, a refusal, another one or a drop does not count; pressing, taking and throwing do", () => {
  const w = world([quest([H("a", "pulsa_boton", { cual: "red" }), H("b", "coge_objeto", { cual: "box" }), H("c", "lanza_objeto")])]);
  w.accept();
  w.pump(60); assert.equal(w.step(), 0, "near is nothing");
  w.place(20, 20); w.send("botones", "pulsar", { boton: "red" }); assert.equal(w.step(), 0, "too far: the piece refused it");
  w.place(0, 0); w.send("botones", "pulsar", { boton: "blue" }); assert.equal(w.step(), 0, "another button");
  w.send("botones", "pulsar", { boton: "red" }); assert.equal(w.step(), 1);
  w.pump(30); assert.equal(w.step(), 1, "near the box is nothing");
  w.send("cogibles", "coger", { cosa: "key" }); assert.equal(w.step(), 1, "another thing");
  w.send("cogibles", "soltar", { cosa: "" }); w.pump(10);
  w.send("cogibles", "coger", { cosa: "box" }); assert.equal(w.step(), 2);
  w.send("cogibles", "soltar", { cosa: "" }); assert.equal(w.step(), 2, "dropping is not throwing");
  w.pump(10); w.send("cogibles", "coger", { cosa: "box" }); w.pump(10);
  w.send("cogibles", "lanzar", { cosa: "", fuerza: 50, dx: 0, dy: 0.3, dz: 1 }); assert.equal(w.step(), "done");
});

test("the page cannot claim them: the intent `hace` is refused for every action the server sees", () => {
  const w = world([quest([H("a", "salta")])]);
  w.accept();
  assert.equal(w.m.misiones.hace("salta").ok, false);
  for (const accion of ["salta", "encesta", "coge_objeto"]) w.s.features.send("misiones", "hace", { accion });
  w.pump(5);
  assert.equal(w.step(), 0);
  assert.ok(w.seen.some((x) => x.f === "misiones" && x.ev === "rechazado"));
});

test("hoop: attempts count whatever happens, baskets only when the server says it went in, a streak starts again on a miss", () => {
  const w = world([quest([H("a", "tira_canasta", { cual: "hoop", veces: 2 }), H("b", "encesta"), H("c", "encesta", { veces: 2, seguidas: true })])]);
  w.accept();
  w.send("canasta", "jugar", { sitio: "hoop", desde: "sitio" }); w.pump(30);
  assert.equal(w.step(), 0, "a wave without a throw is no attempt");
  until(w, false); assert.equal(w.step(), 0, "one of two");
  assert.deepEqual(w.notices().filter((x) => /^1\/2/.test(x)), ["1/2 · Do tira_canasta"], "the person is told how it goes");
  until(w, false); assert.equal(w.step(), 1, "two misses are two attempts");
  until(w, false); assert.equal(w.step(), 1, "a miss is no basket");
  until(w, true); assert.equal(w.step(), 2);
  until(w, false); until(w, true); w.throwBall(0); // basket, miss
  assert.equal(w.step(), 2);
  until(w, true); // at least one more basket: the streak is broken by the miss before it, so one is not enough
  assert.equal(w.step(), 2, "the basket before the miss no longer counts");
  for (let i = 0; i < 30 && w.step() === 2; i++) w.throwBall(FUERZA_IDEAL);
  assert.equal(w.step(), "done");
});

test("hoop: a throw from far away, which the piece tells twice, is one attempt", () => {
  const w = world([quest([H("a", "tira_canasta", { veces: 3 })])]);
  w.accept();
  w.place(60, 0); w.send("canasta", "jugar", { sitio: "hoop", desde: "lejos" });
  w.throwBall(0); w.throwBall(0);
  assert.equal(w.step(), 0);
  w.throwBall(0); assert.equal(w.step(), "done");
});

test("compound: a grupo in any order, then what must come after; one act completes one step of each quest", () => {
  const free = quest([H("a", "salta", { grupo: "g" }), H("b", "pulsa_boton", { grupo: "g", veces: 2 }), H("c", "coge_objeto", { grupo: "g" }), H("d", "pulsa_boton", { cual: "blue" })], "free");
  const two = quest([H("a", "pulsa_boton"), H("b", "pulsa_boton")], "two");
  const w = world([free, two]);
  w.accept();
  const did = () => w.m.misiones.libro().find((x) => x.id === "free")!.lista.map((s) => s.hecho);
  w.send("cogibles", "coger", { cosa: "box" }); assert.deepEqual(did(), [false, false, true, false]);
  w.send("botones", "pulsar", { boton: "blue" }); assert.deepEqual(did(), [false, false, true, false], "one of two, and the later step waits");
  assert.equal(w.step("two"), 1, "the same press counted once in the other quest");
  w.pump(12); w.jump(); assert.deepEqual(did(), [true, false, true, false]);
  w.send("botones", "pulsar", { boton: "red" }); assert.equal(w.step("two"), "done");
  assert.deepEqual(did(), [true, true, true, false]);
  w.pump(12); w.send("botones", "pulsar", { boton: "red" }); assert.notEqual(w.step("free"), "done", "not the blue one");
  w.pump(12); w.send("botones", "pulsar", { boton: "blue" }); assert.equal(w.step("free"), "done");
});

test("nothing new is stored, and the count of repetitions ends with the visit", () => {
  const storage = new Kept();
  const w = world([quest([H("a", "pulsa_boton", { veces: 2 }), H("b", "salta")])], storage);
  w.accept();
  w.send("botones", "pulsar", { boton: "red" });
  const saved = storage.d.get("misiones")!.store.map(([, v]) => (v as { activas?: { q?: object } }).activas?.q).find(Boolean)!;
  assert.deepEqual(Object.keys(saved).sort(), ["hechos", "paso", "tiene"], "the saved progress has the fields it always had");
  w.inst.disconnect(w.s.entity); w.inst.tick();
  const back = w.enter();
  assert.equal(back.step(), 0, "the quest is still there");
  back.place(0, 0); back.send("botones", "pulsar", { boton: "red" }); assert.equal(back.step(), 0, "the first of two again");
  back.pump(12); back.send("botones", "pulsar", { boton: "red" }); assert.equal(back.step(), 1);
});

test("movement, piece by piece: a lift with the stick held, flying up, and climbing (only the top reached, only who has the step)", () => {
  const run = (ticks: { p: [number, number, number]; m?: [number, number]; jump?: boolean; run?: boolean; floor?: boolean; climb?: "sube" | "corona" }[], who = new Set([1])) => {
    const got: string[] = []; let now = ticks[0];
    const mov = crearMovimiento({
      position: () => ({ x: now.p[0], y: now.p[1], z: now.p[2] }), enSuelo: () => now.floor !== false, impulsos: () => [], lanzamientos: () => [],
      mando: () => ({ x: now.m?.[0] ?? 0, z: now.m?.[1] ?? 0, corre: now.run === true, salta: now.jump === true }),
      trepas: () => (now.climb ? [{ entity: 1, que: now.climb, x: 0, y: 0, z: 0 }] : []),
    }, (_e, a) => { got.push(a); });
    ticks.forEach((t, i) => { now = t; mov.mirar(who, i); });
    return got;
  };
  const along = (n: number, d: number, m: [number, number]) => Array.from({ length: n }, (_, i) => ({ p: [i * d, 0, 0] as [number, number, number], m }));
  assert.deepEqual(run(along(60, 0.2, [1, 0])), ["camina"], "the control: walking the way the stick points");
  assert.deepEqual(run(along(60, 0.2, [-1, 0])), [], "a moving floor takes you the other way");
  assert.deepEqual(run(along(60, 0.2, [0, 1])), [], "or sideways, while you push against a wall");
  assert.deepEqual(run(Array.from({ length: 20 }, (_, i) => ({ p: [0, i * 0.3, 0] as [number, number, number], jump: true, floor: i === 0 }))), [], "flying up at a steady pace is no jump");
  assert.deepEqual(run([{ p: [0, 0, 0] }, { p: [0, 0, 0], climb: "sube" }]), [], "on the wall is not on top");
  assert.deepEqual(run([{ p: [0, 0, 0] }, { p: [0, 0, 0], climb: "corona" }]), ["trepa"]);
  assert.deepEqual(run([{ p: [0, 0, 0] }, { p: [0, 0, 0], climb: "corona" }], new Set([2])), []);
});

// a stand-in for the world's things: one 3 m block with its west face at x = 5 (the real flag lives in features/objetos)
const FX = { kind: "fixed", min: -100, max: 100, step: 1 / 64 } as const;
const solids = defineFeature({ id: "blocks", version: 1, level: "base", describe: "Stand-in for the test.", state: { describe: "Solid boxes.", fields: { solido: { kind: "bool", default: false }, trepable: { kind: "bool", default: false }, bx0: FX, by0: FX, bz0: FX, bx1: FX, by1: FX, bz1: FX } } });
const block = (trepable: boolean) => serverPart(solids, (api) => { api.state.set("b1", { solido: true, trepable, bx0: 5, by0: 0, bz0: -2, bx1: 8, by1: 3, bz1: 2 }); });

test("climbing, in the real server and simulation: the step counts on reaching the top, not on the wall nor against a plain one", () => {
  const climbing = (trepable: boolean) => {
    const w = world([quest([H("a", "trepa")])], undefined, [block(trepable), crearTrepar({ activa: true })]);
    w.accept();
    w.place(4.6, 0);
    const y = () => w.inst.sim.tf.cols.y[w.s.entity];
    return { ...w, y };
  };
  const yes = climbing(true);
  yes.pump(10, 127, 0);
  assert.ok(yes.y() > fx(0.3) && yes.y() < fx(3), "on the wall");
  assert.equal(yes.step(), 0, "half way up is not climbed");
  yes.pump(35, 127, 0); yes.pump(8);
  assert.equal(yes.y(), fx(3), "on top");
  assert.equal(yes.step(), "done");
  const no = climbing(false);
  no.pump(60, 127, 0); no.pump(8);
  assert.equal(no.y(), 0, "a wall the world did not flag");
  assert.equal(no.step(), 0);
});

test("world check: a `cual` the world lacks is said with its path; hoops that are born while playing are not", async () => {
  const root = mkdtempSync(join(tmpdir(), "cual-"));
  const put = (path: string, data: unknown) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), JSON.stringify(data)); };
  const check = () => spawnSync(process.execPath, ["tools/aventura.ts", join(root, "aventura")], { encoding: "utf8" });
  const steps = (cual: string[][]) => put("aventura/misiones/q.json", quest(cual.map(([accion, id], i) => H(`s${i}`, accion, { cual: id }))));
  const faults = async () => (await checkWorld(root)).issues.filter((i) => i.at.endsWith(".cual")).map((i) => `${i.path}:${i.at}`);
  const fault = (i: number) => `aventura/misiones/q.json:pasos[${i}].cual`;
  steps([["pulsa_boton", "red"], ["coge_objeto", "box"], ["encesta", "hoop"], ["encesta", "cap-7-1"], ["encesta", "cap-7-2"], ["tira_canasta", "canasta-10"]]);
  assert.equal(check().status, 0, "an adventure alone has no known targets");
  assert.deepEqual(await faults(), [0, 1, 2].map(fault), "a world without entorno has no fixed targets");
  put("entorno/interacciones.json", { botones: [{ id: "red", nombre: "Red", x: 0, z: 0 }], cosas: [{ id: "box", nombre: "Box", x: 0, z: 1 }] });
  put("entorno/canasta.json", { sitios: [{ id: "hoop", x: 0, z: 0 }] });
  steps([["pulsa_boton", "red"], ["coge_objeto", "box"], ["lanza_objeto", "box"], ["encesta", "hoop"], ["tira_canasta", "canasta"], ["encesta", "canasta-2"], ["encesta", "cap-7"]]);
  const good = check();
  assert.equal(good.status, 0, good.stdout + good.stderr);
  steps([["pulsa_boton", "box"], ["coge_objeto", "red"], ["lanza_objeto", "nothing"], ["encesta", "hop"], ["tira_canasta", "red"], ["encesta", "cap-typo"], ["encesta", "canasta-1"], ["coge_objeto", "cap-7"]]);
  assert.deepEqual(await faults(), [0, 1, 2, 3, 4, 5, 6, 7].map(fault));
  const bad = check();
  assert.equal(bad.status, 1, bad.stdout + bad.stderr);
  for (let i = 0; i < 5; i++) assert.ok(bad.stdout.includes(`misiones/q: pasos[${i}].cual`), bad.stdout);
});
