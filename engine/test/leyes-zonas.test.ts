import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { createSim } from "../packages/sim/src/index.ts";
import { gravedad, ritmo, setLeyes } from "../packages/sim/src/leyes.ts";
import { fisicaActiva, leerLeyes } from "../features/entorno/leyes.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { crearCliente } from "../features/entorno/client.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as buttons } from "../features/disparadores/client.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";

const box = { x: 0, z: 0, ancho: 4, fondo: 4 };
const zones = [{ ...box, gravedad: 5 }, { ...box, x: 2, ritmo: 0.5, anomalia: true }];

test("each law follows its first explicit rectangle through overlap, shared edges and exit", () => {
  const sim = createSim(1, 0);
  const sample = (x: number) => [gravedad(sim, fx(x), 0), ritmo(sim, fx(x), 0, fx(1))];
  for (const zonas of [zones, [...zones].reverse()]) {
    const profile = leerLeyes({ gravedad: 12, ritmo: 1.5, zonas }, assert.fail);
    setLeyes(sim, [["entorno:zona", { fisica: fisicaActiva(profile, true, []) }]]);
    assert.deepEqual(sample(-1), [fx(5 / 400), fx(1.5)]);
    for (const x of [0, 1, 2]) assert.deepEqual(sample(x), [fx(5 / 400), fx(0.5)]);
    assert.deepEqual(sample(2.01), [fx(12 / 400), fx(0.5)]);
    assert.deepEqual(sample(4.01), [fx(12 / 400), fx(1.5)]);
  }
});

function run(language: string, rules: object) {
  const env = crearCliente(), d = buttons();
  const defs = leerDisparadores({ disparadores: ["start", "stop"].map(id =>
    ({ id, tipo: "boton", nombre: id, x: 0, z: 0, receptores: [{ accion: "mueve", objeto: "marker" }] })) });
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 1, puede: () => true,
    features: [crearEntorno(undefined, language, rules), crearDisparadores({ disparadores: defs.disparadores })] });
  const t = inst.join(0), session = new ClientSession(t, { features: [env.part, ...d.parts] });
  const pump = () => { for (let i = 0; i < 6; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  const move = (x: number) => { inst.sim.tf.cols.x[session.entity] = fx(x); inst.sim.tf.cols.z[session.entity] = 0; pump(); };
  const press = (id: string) => { assert.ok(d.disparadores.pulsar(id).ok); pump(); };
  return { move, press, pump, env: env.ambiente, notices: () => session.features.announcements.filter(a => a.event === "anomalia").map(a => a.text) };
}

test("switches restore live values once, not file defaults, and leave unrelated edits alone", () => {
  const { move, press, pump, env } = run("en", { iniciar: "start", restaurar: "stop", exposicion: 2, sueloEscala: 3, hora: 19 });
  move(0);
  assert.ok(env.ajustar({ exposicion: 1.25, sueloEscala: 1.5, hora: 8 }).ok); pump();
  const before = env.valores()!;
  assert.equal(Math.round(Number(before.sueloEscala) * 20), 30);
  press("start"); assert.equal(env.valores()!.exposicion, 2);
  press("start");
  assert.ok(env.poner({ ...env.valores(), ambiente: 0.4 }).ok); pump();
  press("stop"); press("stop");
  const v = env.valores()!;
  assert.deepEqual([v.exposicion, v.sueloEscala, v.hora, v.ambiente], [1.25, before.sueloEscala, 8, 0.4]);
});

for (const language of ["es", "en"]) test(`intentional anomalies announce only on transitions (${language})`, () => {
  const { move, notices } = run(language, { zonas: zones });
  move(-1); const before = notices().length;
  move(1); move(3); move(5); move(6);
  const changes = notices().slice(before);
  assert.equal(changes.length, 2);
  assert.match(changes[0], language === "es" ? /Anomalía deliberada.*ritmo/ : /Intentional anomaly.*pace/);
  assert.match(changes[1], language === "es" ? /Fin/ : /ended/);
});

test("an explicit global-equivalent value masks a marked zone until the switch releases it", () => {
  const { move, press, notices, env, pump } = run("en", { zonas: [
    { ...box, gravedad: 20, iniciar: "start", restaurar: "stop" },
    { ...box, gravedad: 6, anomalia: true },
  ] });
  move(0);
  assert.match(notices().at(-1)!, /gravity/);
  const n = notices().length;
  press("start"); press("start"); press("stop");
  assert.ok(env.restaurar().ok); pump();
  assert.deepEqual(notices().slice(n), ["Intentional anomaly ended.", "Intentional anomaly: gravity.", "Intentional anomaly ended."]);
  assert.equal(env.valores()!.fisica, "");
});

test("a global marker keeps light, clock and ground scale while a zone overrides gravity", () => {
  const { move, notices } = run("en", { gravedad: 8, hora: 12, ambiente: 0, sueloEscala: 2, anomalia: true, zonas: [zones[0]] });
  move(-5); assert.match(notices().at(-1)!, /gravity, light, solar clock, ground scale/);
  move(0); assert.equal(notices().at(-1), "Intentional anomaly: light, solar clock, ground scale.");
  move(5); assert.match(notices().at(-1)!, /gravity, light, solar clock, ground scale/);
});

test("invalid markers are rejected with a path instead of announcing unspecified laws", () => {
  for (const rules of [{ anomalia: 1 }, { anomalia: true }, { zonas: [{ ...box, anomalia: true }] }]) {
    const errors: string[] = [];
    assert.equal(leerLeyes(rules, m => errors.push(m)).fisica, "");
    assert.match(errors[0], /anomalia/);
  }
});

test("a late arrival gets the active anomaly without repeating it to the first visitor", () => {
  const rules = { zonas: [{ ...box, ancho: 100, fondo: 100, ritmo: 0.5, anomalia: true }] };
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 1, features: [crearEntorno(undefined, "en", rules)] });
  const join = () => {
    const t = inst.join(0), session = new ClientSession(t, { features: [crearCliente().part] });
    return { t, session, notices: () => session.features.announcements.filter(a => a.event === "anomalia").map(a => a.text) };
  };
  const first = join();
  first.t.flush(); inst.tick(); first.t.flush();
  assert.deepEqual(first.notices(), ["Intentional anomaly: pace."]);
  const late = join();
  const pump = () => { first.t.flush(); late.t.flush(); inst.tick(); first.t.flush(); late.t.flush(); };
  pump();
  assert.deepEqual(late.notices(), first.notices());
  inst.sim.tf.cols.x[late.session.entity] = fx(51);
  pump(); pump();
  assert.deepEqual(late.notices(), ["Intentional anomaly: pace.", "Intentional anomaly ended."]);
  assert.deepEqual(first.notices(), ["Intentional anomaly: pace."]);
});
