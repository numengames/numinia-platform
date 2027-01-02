import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { DEFAULT_RATE } from "../packages/feature/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { aplicar, type Plegado } from "../packages/server/src/datos.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Guion } from "../packages/agent/src/guion.ts";
import { Mente } from "../packages/agent/src/mente.ts";
import { Topes } from "../packages/agent/src/cerebro.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import { Obra, RESPUESTA_MS, type Modelo3D } from "../packages/agent/src/obra.ts";
import chat from "../features/chat/server.ts";
import gestos from "../features/gestos/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { ENCARGO_TICKS, objetos } from "../features/objetos/feature.ts";

test("Obra: preserve the two-argument calls and check cancellation before sending", async () => {
  const [, cliente] = loopbackPair(), obra = new Obra(new Cuerpo(cliente, ""));
  const signal = AbortSignal.abort();
  for (const r of [await obra.hacer("deshacer", {}, signal), await obra.encargo(1, 2, signal)]) {
    assert.equal(r.ok, false);
    assert.equal(r.motivo, "encargo cancelado");
  }
  assert.equal(cliente.sentBytes, 0);
  assert.deepEqual([obra.hacer.length, obra.encargo.length, obra.cerrarEncargo.length], [2, 2, 0]);
});

const ficha = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const h: Habitante = { ...ficha, saludo: { ...ficha.saludo, radio: 0 }, cerebro: { ...ficha.cerebro!, obraPorPersona: 5, topeDiario: 10 } };
const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as Modelo3D[];
const bloque = { modelo: "bloque", nombre: "prueba", x: 2, z: 1 };

// Let the world process an intent while the body holds back its reader, never reordering packets.
async function mundo() {
  const ahora = () => Date.parse("2000-01-01T00:00:00Z"), firma = () => "f".repeat(24);
  const roles = crearRoles({ construir: true, habitante: (id) => id === h.id ? h : undefined, ahora, log: () => {} });
  const datos: Plegado = { version: 0, state: new Map(), store: new Map() };
  let semilla = 0;
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: () => "e".repeat(24), now: ahora, random: () => (++semilla * 23 % 61) / 61,
    agentes: { sign: firma, nombre: (id) => id === h.id ? h.nombre : null },
    features: [chat, gestos, crearObjetos(), roles.part], puede: roles.puede, log: () => {},
    storage: { load: () => null, record: (f, _v, op) => { if (f === "objetos") aplicar(datos, op); } },
  });
  const cli = inst.join(0), c = new Cuerpo(cli, emitirAgente(firma, h.id, today(ahora()))), g = new Guion(c, h);
  g.modo = "quieta";
  const envios: (string | number)[] = [], recibos: string[] = [], hacer = c.hacer.bind(c);
  c.hacer = (f, v, m) => {
    if (f === "objetos") envios.push(v === "encargo" ? Number(m.por) : v);
    return hacer(f, v, m);
  };
  c.s.features.tap((f, e, m) => {
    if (f === "objetos" && (e === "hecho" || e === "rechazado")) recibos.push(String(m.accion ?? e));
  });
  const conectar = (owner: number) => {
    const t = inst.join(owner), s = new ClientSession(t, { identity: { load: () => null, save: () => {} } });
    const pedir = () => assert.ok(s.features.send("chat", "decir", { texto: `${h.nombre}, pon un bloque.` }).ok);
    const cupo = () => (datos.store.get(`e:${s.who!.id}`) as { n: number } | undefined)?.n ?? 0;
    return { s, pedir, cupo, paso: () => { t.flush(); s.tick(0, 0); } };
  };
  const a = conectar(10), b = conectar(20);
  const avanzar = async (n: number, leer = true) => {
    for (let i = 0; i < n; i++) { if (leer) g.paso(); a.paso(); b.paso(); inst.tick(); await pausa(); }
  };
  return { inst, cli, c, g, a, b, envios, recibos, datos, avanzar };
}

for (const tarde of [false, true]) {
  test(`A B B A: ${tarde ? "an uncertain opening closes without a charge" : "four confirmed requests"}`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { inst, g, a, b, envios, datos, avanzar } = await mundo();
    const herramientas: boolean[] = [];
    const mente = new Mente({ guion: g, biblioteca, topes: new Topes(), cerebro: {
      nombre: "prueba", pensar: async (p) => {
        herramientas.push(p.herramientas.some((x) => x.name === "colocar"));
        // Even a proposal made without the tool must not reach the server.
        return { texto: "Hecho.", acciones: [{ nombre: "colocar", entrada: bloque }], uso: { entrada: 1, salida: 1, cache: 0 } };
      },
    } });
    await avanzar(64);
    assert.notEqual(a.s.who!.id, b.s.who!.id);
    a.pedir(); await avanzar(2);
    assert.deepEqual(envios, [a.s.entity]);
    if (tarde) { await avanzar(61, false); t.mock.timers.tick(RESPUESTA_MS + 1); await pausa(); }
    await avanzar(ENCARGO_TICKS + 30);
    assert.equal(mente.ocupada, false);
    assert.deepEqual([a.cupo(), b.cupo(), datos.state.size], tarde ? [0, 0, 0] : [1, 0, 1]);
    for (const persona of [b, b, a]) { persona.pedir(); await avanzar(64); assert.equal(mente.ocupada, false); }
    t.diagnostic(JSON.stringify({ herramientas, envios, cupos: [a.cupo(), b.cupo()], objetos: datos.state.size }));
    assert.equal(inst.features.stats.dropped, 0);
    assert.deepEqual(herramientas, [!tarde, true, true, true]);
    assert.deepEqual([a.cupo(), b.cupo(), datos.state.size], tarde ? [1, 2, 3] : [2, 2, 4]);
    assert.equal(envios.filter((v) => v === -1).length, 4);
  });
}

test("a delayed close never grants the next opening, even if its own refusal is still in transit", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { inst, cli, c, a, b, envios, datos, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  const abierta = obra.encargo(a.s.entity, 5);
  await avanzar(2); assert.ok((await abierta).ok);
  const cierre = obra.cerrarEncargo();
  await avanzar(1, false);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  assert.equal((await cierre).ok, false);
  assert.ok(inst.teletransportar(b.s.entity, { x: 90, y: 0, z: 0 }));
  const siguiente = obra.encargo(b.s.entity, 5);
  cli.flush(); // only the previous close is available here
  await avanzar(4); // one more round: the lost close is asked again (op) before the opening goes
  const r = await siguiente;
  t.diagnostic(JSON.stringify({ envios, concedida: r.ok }));
  assert.equal(r.ok, false);
  assert.deepEqual([a.cupo(), b.cupo(), datos.state.size], [0, 0, 0]);
  assert.ok(inst.teletransportar(b.s.entity, { x: 2, y: 0, z: 0 }));
  const recuperada = obra.encargo(b.s.entity, 5);
  await avanzar(2); assert.ok((await recuperada).ok);
  const fin = obra.cerrarEncargo();
  await avanzar(2); assert.ok((await fin).ok);
});

for (const aceptada of [true, false]) {
  test(`a late ${aceptada ? "placement" : "refusal"} cannot settle the close`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { cli, c, a, envios, recibos, datos, avanzar } = await mundo();
    const obra = new Obra(c, biblioteca);
    await avanzar(5);
    const abierta = obra.encargo(a.s.entity, 5);
    await avanzar(2); assert.ok((await abierta).ok);
    const accion = aceptada ? obra.hacer("colocar", { ...bloque, escala_x: 2 }) : obra.hacer("deshacer", {});
    await avanzar(1, false);
    t.mock.timers.tick(RESPUESTA_MS + 1);
    assert.equal((await accion).ok, false);
    let terminado = false;
    const cierre = obra.cerrarEncargo().then((r) => { terminado = true; return r; });
    cli.flush(); await pausa(); // the world has not even received the close yet
    t.diagnostic(JSON.stringify({ envios, recibos, terminado }));
    assert.deepEqual(recibos, ["encargo", aceptada ? "colocar" : "rechazado"]);
    assert.equal(terminado, false);
    await avanzar(2); assert.ok((await cierre).ok);
    assert.deepEqual(envios, [a.s.entity, aceptada ? "colocar" : "deshacer", -1]);
    assert.deepEqual([a.cupo(), datos.state.size], aceptada ? [1, 1] : [0, 0]);
  });
}

test("a late receipt before the continuation cannot restore the rest of the build", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { g, cli, a, envios, datos, avanzar } = await mundo();
  const mente = new Mente({ guion: g, biblioteca, topes: new Topes(), cerebro: {
    nombre: "prueba", pensar: async () => ({ texto: "Hecho.", uso: { entrada: 1, salida: 1, cache: 0 },
      acciones: [bloque, bloque].map((entrada) => ({ nombre: "colocar", entrada })) }),
  } });
  await avanzar(64); a.pedir();
  for (let i = 0; i < 12 && !envios.includes("colocar"); i++) await avanzar(1);
  assert.deepEqual(envios, [a.s.entity, a.s.entity, "colocar"]);
  await avanzar(1, false);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  cli.flush(); // consume the late receipt in the same task as the deadline
  await pausa(); await avanzar(12);
  t.diagnostic(JSON.stringify({ envios, objetos: datos.state.size, cupo: a.cupo() }));
  assert.equal(mente.ocupada, false);
  assert.deepEqual([datos.state.size, a.cupo()], [1, 1]);
  assert.deepEqual(envios, [a.s.entity, a.s.entity, "colocar", -1]);
});

test("a dropped action has no reply; a distinct close receipt ends the uncertainty", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { inst, c, a, b, recibos, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  const abierta = obra.encargo(a.s.entity, 5);
  await avanzar(2); assert.ok((await abierta).ok);
  for (let i = 0; i < DEFAULT_RATE.burst; i++) assert.ok(c.hacer("objetos", "deshacer", {}).ok);
  await avanzar(2); recibos.length = 0;
  const accion = obra.hacer("deshacer", {});
  await avanzar(8);
  assert.equal(inst.features.stats.dropped, 1); assert.deepEqual(recibos, []);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  assert.equal((await accion).ok, false);
  const cierre = obra.cerrarEncargo();
  await avanzar(2); t.mock.timers.tick(RESPUESTA_MS + 1);
  const r = await cierre;
  t.diagnostic(JSON.stringify({ descartes: inst.features.stats.dropped, recibos, cerrado: r.ok }));
  assert.deepEqual(recibos, ["encargo"]); assert.ok(r.ok);
  const nueva = obra.encargo(b.s.entity, 5);
  await avanzar(2); assert.ok((await nueva).ok);
  const fin = obra.cerrarEncargo();
  await avanzar(2); assert.ok((await fin).ok);
});

test("a close reply that names its own operation settles an opening the world dropped: building goes on", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { inst, c, a, b, envios, recibos, datos, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  const burst = objetos.intents!.encargo.rate!.burst;
  for (let i = 0; i < burst; i++) assert.ok(c.hacer("objetos", "encargo", { por: -1, tope: 0 }).ok);
  await avanzar(2); envios.length = 0; recibos.length = 0;
  const intento = obra.encargo(a.s.entity, 5);
  await avanzar(8);
  assert.equal(inst.features.stats.dropped, 1);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  assert.equal((await intento).ok, false);
  await avanzar(2); t.mock.timers.tick(RESPUESTA_MS + 1);
  assert.deepEqual(recibos, ["encargo"]);
  assert.deepEqual(envios, [a.s.entity, -1]);
  const nueva = obra.encargo(b.s.entity, 5);
  await avanzar(3); assert.ok((await nueva).ok);
  assert.deepEqual([a.cupo(), b.cupo(), datos.state.size], [0, 0, 0]);
  await avanzar(12); // the per-player rate of the world refills
  const fin = obra.cerrarEncargo();
  await avanzar(2); assert.ok((await fin).ok);
});

test("an expired opening and close drain separately, even after both deadlines", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { cli, c, a, b, envios, recibos, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  const intento = obra.encargo(a.s.entity, 5);
  await avanzar(1, false);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  assert.equal((await intento).ok, false);
  assert.deepEqual(envios, [a.s.entity, -1]);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  cli.flush(); await pausa();
  assert.deepEqual(recibos, ["encargo"]);
  assert.equal((await obra.hacer("colocar", bloque)).ok, false); // nothing is sent while the world's answer to the last close is missing
  assert.deepEqual(envios, [a.s.entity, -1]);
  // The close's own reply is late, not lost: asking again is safe (the world repeats nothing) and its reply, by number, ends the doubt.
  const nueva = obra.encargo(b.s.entity, 5);
  await avanzar(4); assert.ok((await nueva).ok);
  assert.deepEqual(envios, [a.s.entity, -1, -1, b.s.entity]);
  const fin = obra.cerrarEncargo();
  await avanzar(2); assert.ok((await fin).ok);
});

test("a failed close send cannot throw from the opening deadline or grant new work", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { cli, c, a, b, envios, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  const intento = obra.encargo(a.s.entity, 5);
  await avanzar(1, false);
  const enviar = cli.send;
  cli.send = () => { throw new Error("transporte interrumpido"); };
  assert.doesNotThrow(() => t.mock.timers.tick(RESPUESTA_MS + 1));
  assert.equal((await intento).ok, false);
  cli.send = enviar; cli.flush();
  assert.equal((await obra.encargo(b.s.entity, 5)).ok, false);
  assert.deepEqual(envios, [a.s.entity, -1]);
});

test("if sending a confirmed request's close fails, building stays disabled until explicit close", async () => {
  const { cli, c, a, datos, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  const intento = obra.encargo(a.s.entity, 5);
  await avanzar(2); assert.ok((await intento).ok);
  const enviar = cli.send;
  cli.send = () => { throw new Error("transporte interrumpido"); };
  await assert.rejects(async () => obra.cerrarEncargo(), /transporte interrumpido/);
  cli.send = enviar;
  const accion = obra.hacer("colocar", bloque);
  await avanzar(2);
  assert.deepEqual([(await accion).ok, a.cupo(), datos.state.size], [false, 0, 0]);
  const fin = obra.cerrarEncargo();
  await avanzar(2); assert.ok((await fin).ok);
});

test("an expired renewal still belongs to the confirmed turn: exactly one close and no work", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { g, a, b, envios, datos, avanzar } = await mundo();
  const mente = new Mente({ guion: g, biblioteca, topes: new Topes(), cerebro: {
    nombre: "prueba", pensar: async () => ({ texto: "Hecho.", uso: { entrada: 1, salida: 1, cache: 0 },
      acciones: [{ nombre: "colocar", entrada: bloque }] }),
  } });
  await avanzar(64); a.pedir();
  for (let i = 0; i < 12 && envios.length < 2; i++) await avanzar(1);
  assert.deepEqual(envios, [a.s.entity, a.s.entity]);
  await avanzar(1, false);
  t.mock.timers.tick(RESPUESTA_MS + 1); await pausa();
  await avanzar(64);
  assert.equal(mente.ocupada, false);
  assert.deepEqual(envios, [a.s.entity, a.s.entity, -1]);
  assert.deepEqual([a.cupo(), datos.state.size], [0, 0]);
  b.pedir(); await avanzar(64);
  assert.deepEqual([a.cupo(), b.cupo(), datos.state.size], [0, 1, 1]);
});

test("a local failure or timely refusal never forces a close", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { c, a, b, envios, recibos, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  assert.equal((await obra.encargo(a.s.entity, -1)).ok, false);
  const rechazada = obra.encargo(c.entidad, 5);
  await avanzar(2); assert.equal((await rechazada).ok, false);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  assert.deepEqual(recibos, ["rechazado"]);
  assert.ok(!envios.includes(-1));
  const nueva = obra.encargo(b.s.entity, 5);
  await avanzar(2); assert.ok((await nueva).ok);
  const fin = obra.cerrarEncargo();
  await avanzar(2); assert.ok((await fin).ok);
});
