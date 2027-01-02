import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { aplicar, type Plegado } from "../packages/server/src/datos.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import { Obra, RESPUESTA_MS, type Resultado } from "../packages/agent/src/obra.ts";
import { crearObjetos } from "../features/objetos/server.ts";

const h = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos;
const bloque = { modelo: "bloque", nombre: "prueba", x: 2, z: 1 };

// Only the send can throw. The instance decides each result; tick and flush can share a task.
function mundo(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const expirar = () => t.mock.timers.tick(RESPUESTA_MS + 1);
  const ahora = () => Date.parse("2000-01-01T00:00:00Z"), firma = () => "f".repeat(24);
  const roles = crearRoles({ construir: true, habitante: (id) => id === h.id ? h : undefined, ahora, log: () => {} });
  const datos: Plegado = { version: 0, state: new Map(), store: new Map() };
  let semilla = 0;
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: () => "e".repeat(24), now: ahora, random: () => (++semilla * 23 % 61) / 61,
    agentes: { sign: firma, nombre: (id) => id === h.id ? h.nombre : null },
    features: [crearObjetos(), roles.part], puede: roles.puede, log: () => {},
    storage: { load: () => null, record: (f, _v, op) => { if (f === "objetos") aplicar(datos, op); } },
  });
  const cli = inst.join(0), c = new Cuerpo(cli, emitirAgente(firma, h.id, today(ahora()))), obra = new Obra(c, biblioteca);
  const [a, b] = [10, 20].map((n) => new ClientSession(inst.join(n), { identity: { load: () => null, save: () => {} } }));
  for (let i = 0; i < 5; i++) {
    c.paso();
    for (const s of [a, b]) { s.t.flush!(); s.tick(0, 0); }
    inst.tick();
  }
  assert.notEqual(a.who!.id, b.who!.id);
  const envios: (string | number)[] = [], recibos: string[] = [], hacer = c.hacer.bind(c);
  c.hacer = (f, v, m) => {
    if (f === "objetos") envios.push(v === "encargo" ? Number(m.por) : v);
    return hacer(f, v, m);
  };
  c.s.features.tap((f, e, m) => {
    if (f === "objetos" && (e === "hecho" || e === "rechazado")) recibos.push(String(m.accion ?? e));
  });
  const falla = async (entrega: boolean, enviar: () => Promise<Resultado>) => {
    const original = cli.send, error = new Error("entrega incierta");
    cli.send = (...args) => { if (entrega) original(...args); throw error; };
    try { await assert.rejects(async () => enviar(), (e) => e === error); }
    finally { cli.send = original; }
  };
  const leer = () => { inst.tick(); cli.flush(); };
  const confirmar = async (p: Promise<Resultado>) => { leer(); const r = await p; assert.ok(r.ok, r.motivo); return r.id!; };
  const autor = (id: string) => (datos.store.get(`a:${id}`) as { autor: string }).autor;
  const cupos = () => [a, b].map((s) => (datos.store.get(`e:${s.who!.id}`) as { n: number } | undefined)?.n ?? 0);
  const bloquear = async () => {
    const antes = envios.slice();
    const pendientes = [obra.encargo(b.entity, 5), obra.hacer("colocar", bloque)];
    assert.deepEqual(envios, antes, "no new intent while receipt ownership is uncertain");
    for (const r of await Promise.all(pendientes)) {
      assert.equal(r.ok, false);
      assert.equal(r.motivo, "falta la respuesta anterior del mundo");
    }
    assert.deepEqual([datos.state.size, ...cupos()], [0, 0, 0]);
  };
  const siguiente = async () => {
    await confirmar(obra.encargo(b.entity, 5));
    const id = await confirmar(obra.hacer("colocar", bloque));
    assert.equal(autor(id), b.who!.id);
    assert.deepEqual(cupos(), [0, 1]);
    await confirmar(obra.cerrarEncargo());
  };
  t.after(() => t.diagnostic(JSON.stringify({ envios, recibos, cupos: cupos(), objetos: datos.state.size })));
  return { inst, cli, c, obra, a, b, envios, recibos, falla, leer, expirar, confirmar, bloquear, siguiente, datos, autor, cupos };
}

for (const entrega of [false, true]) {
  for (const renovar of [false, true]) {
    test(`interrupted ${renovar ? "renewal" : "opening"} ${entrega ? "after" : "before"} delivery cannot grant work`, async (t) => {
      const { inst, cli, obra, a, falla, bloquear, confirmar, expirar, leer, siguiente, recibos } = mundo(t);
      if (renovar) await confirmar(obra.encargo(a.entity, 5));
      await falla(entrega, () => obra.encargo(a.entity, 5));
      inst.tick();
      await bloquear();
      // A confirmed turn owns its close. An orphaned opening must be released if it actually succeeded.
      const fin = renovar || !entrega ? obra.cerrarEncargo() : null;
      cli.flush();
      await bloquear();
      leer(); expirar();
      // The close carries its own operation number: its reply says «not open» whether or not the interrupted send left, so work goes on.
      if (fin) assert.ok((await fin).ok);
      if (!entrega) assert.deepEqual(recibos, renovar ? ["encargo", "encargo"] : ["encargo"]);
      await siguiente();
    });
  }

  test(`close retry after an interruption ${entrega ? "after" : "before"} delivery: one reply proves release, not an empty reader`, async (t) => {
    const { obra, inst, cli, a, confirmar, falla, bloquear, leer, expirar, siguiente, envios } = mundo(t);
    await confirmar(obra.encargo(a.entity, 5));
    await falla(entrega, () => obra.cerrarEncargo());
    inst.tick();
    const fin = obra.cerrarEncargo();
    cli.flush();
    await bloquear();
    leer(); expirar();
    assert.ok((await fin).ok);
    assert.deepEqual(envios, [a.entity, -1, -1]);
    await siguiente(); // the second close's own reply settles it, delivered or not the first
  });
}

test("an interrupted close drains without retry once its reply arrives", async (t) => {
  const { obra, a, confirmar, falla, bloquear, leer, siguiente } = mundo(t);
  await confirmar(obra.encargo(a.entity, 5));
  await falla(true, () => obra.cerrarEncargo());
  await bloquear();
  leer();
  await siguiente();
});

test("a second close interruption cannot start an unbounded chain of retries", async (t) => {
  const { obra, a, confirmar, falla, bloquear, leer, siguiente, envios } = mundo(t);
  await confirmar(obra.encargo(a.entity, 5));
  await falla(true, () => obra.cerrarEncargo());
  await falla(true, () => obra.cerrarEncargo());
  const otro = obra.cerrarEncargo();
  assert.deepEqual(envios, [a.entity, -1, -1]);
  assert.equal((await otro).ok, false);
  await bloquear();
  leer();
  await siguiente();
});

test("a refused interrupted first opening needs no release", async (t) => {
  const { obra, inst, a, falla, bloquear, leer, siguiente, envios, recibos } = mundo(t);
  assert.ok(inst.teletransportar(a.entity, { x: 90, y: 0, z: 0 }));
  await falla(true, () => obra.encargo(a.entity, 5));
  await bloquear();
  leer();
  assert.deepEqual(recibos, ["rechazado"]);
  assert.deepEqual(envios, [a.entity]);
  await siguiente();
});

for (const modo of ["tap", "flush"]) {
  test(`reopen from ${modo}: the old continuation cannot trigger the new scaled placement's close`, async (t) => {
    const { obra, c, inst, cli, a, b, confirmar, leer, envios, datos, autor, cupos } = mundo(t);
    await confirmar(obra.encargo(a.entity, 5));
    const primera = obra.hacer("colocar", bloque);
    inst.tick();
    const fin = obra.cerrarEncargo();
    const prematura = obra.encargo(b.entity, 5);
    let apertura: Promise<Resultado> | undefined;
    if (modo === "tap") c.s.features.tap((f, e, m) => {
      if (f === "objetos" && e === "hecho" && m.accion === "encargo" && !apertura) apertura = obra.encargo(b.entity, 5);
    });
    inst.tick(); cli.flush();
    if (modo === "flush") apertura = obra.encargo(b.entity, 5);
    assert.deepEqual(envios, [a.entity, "colocar", -1, b.entity]);
    leer();
    const segunda = obra.hacer("colocar", { ...bloque, x: 5, escala_x: 3 }), cierre = obra.cerrarEncargo();
    await pausa(); // Run the previous action's finally, not the new placement's reader.
    assert.ok((await fin).ok && (await apertura!).ok && !(await prematura).ok);
    assert.deepEqual(envios, [a.entity, "colocar", -1, b.entity, "colocar"]);
    leer(); await pausa(); leer();
    const r = await primera, s = await segunda;
    assert.ok(r.ok && s.ok && (await cierre).ok);
    assert.deepEqual(envios, [a.entity, "colocar", -1, b.entity, "colocar", "mover", -1]);
    assert.deepEqual([autor(r.id!), autor(s.id!), datos.state.get(s.id!)!.value.sx], [a.who!.id, b.who!.id, 3]);
    assert.deepEqual(cupos(), [1, 1]);
  });
}
