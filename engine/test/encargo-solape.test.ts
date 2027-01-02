import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { aplicar, type Plegado } from "../packages/server/src/datos.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import { Obra, RESPUESTA_MS, type Modelo3D, type Resultado } from "../packages/agent/src/obra.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { ENCARGO_TICKS } from "../features/objetos/feature.ts";

const h = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as Modelo3D[];
const bloque = { modelo: "bloque", nombre: "prueba", x: 2, z: 1 };

// Delay the body's reader, not the server. Inspect the actual stored signature and charge per request.
async function mundo(tope = 5) {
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
  const [srv, cli] = loopbackPair();
  inst.connect(srv, 0);
  const c = new Cuerpo(cli, emitirAgente(firma, h.id, today(ahora()))), obra = new Obra(c, biblioteca);
  const envios: (string | number)[] = [], recibos: string[] = [], hacer = c.hacer.bind(c);
  c.hacer = (f, v, m) => {
    if (f === "objetos") envios.push(v === "encargo" ? Number(m.por) : v);
    return hacer(f, v, m);
  };
  c.s.features.tap((f, e, m) => {
    if (f === "objetos" && (e === "hecho" || e === "rechazado")) recibos.push(String(m.accion ?? e));
  });
  const pasos = new Set<() => void>();
  const conectar = (owner: number) => {
    const t = inst.join(owner), s = new ClientSession(t, { identity: { load: () => null, save: () => {} } });
    const paso = () => { t.flush(); s.tick(0, 0); };
    pasos.add(paso);
    const cupo = () => (datos.store.get(`e:${s.who!.id}`) as { n: number } | undefined)?.n ?? 0;
    return { s, cupo, salir: () => { pasos.delete(paso); inst.disconnect(s.entity); } };
  };
  const a = conectar(10), b = conectar(20);
  const avanzar = async (n: number, leer = true) => {
    for (let i = 0; i < n; i++) { if (leer) c.paso(); for (const paso of pasos) paso(); inst.tick(); await pausa(); }
  };
  const confirmar = async (p: Promise<Resultado>) => {
    await avanzar(2);
    const r = await p;
    assert.ok(r.ok, r.motivo);
    return r.id!;
  };
  const autor = (id: string) => (datos.store.get(`a:${id}`) as { autor: string }).autor;
  await avanzar(5);
  assert.notEqual(a.s.who!.id, b.s.who!.id);
  await confirmar(obra.encargo(a.s.entity, tope));
  const siguiente = async () => {
    await confirmar(obra.encargo(b.s.entity, 5));
    const id = await confirmar(obra.hacer("colocar", { ...bloque, x: 5 }));
    assert.equal(autor(id), b.s.who!.id);
    assert.equal(b.cupo(), 1);
    await confirmar(obra.cerrarEncargo());
  };
  return { inst, srv, cli, obra, a, b, conectar, datos, envios, recibos, avanzar, confirmar, autor, siguiente };
}

for (const aceptada of [true, false]) {
  test(`close while the reader holds a ${aceptada ? "placement" : "refusal"}: one release and a new signature`, async (t) => {
    const { obra, a, b, envios, recibos, avanzar, autor, siguiente } = await mundo();
    const p = aceptada ? obra.hacer("colocar", bloque) : obra.hacer("deshacer", {});
    await avanzar(1, false);
    assert.deepEqual(recibos, ["encargo"]);
    const cierre = obra.cerrarEncargo();
    await avanzar(2);
    const r = await p, fin = await cierre;
    t.diagnostic(JSON.stringify({ r, fin, envios, recibos }));
    assert.equal(r.ok, aceptada);
    if (aceptada) assert.equal(autor(r.id!), a.s.who!.id);
    assert.ok(fin.ok);
    assert.deepEqual(envios, [a.s.entity, r.accion, -1]);
    await siguiente();
    assert.deepEqual([a.cupo(), b.cupo()], [aceptada ? 1 : 0, 1]);
  });
}

test("the close follows both intents of a scaled placement, even between receipt and continuation", async () => {
  const { obra, cli, a, b, envios, datos, avanzar, siguiente } = await mundo();
  const p = obra.hacer("colocar", { ...bloque, escala_x: 3 });
  await avanzar(1, false);
  cli.flush();
  const fin = obra.cerrarEncargo();
  const intento = obra.encargo(b.s.entity, 5), extra = obra.hacer("colocar", bloque);
  await avanzar(7);
  const r = await p;
  assert.ok(r.ok && (await fin).ok);
  assert.ok(!(await intento).ok && !(await extra).ok);
  assert.deepEqual(envios, [a.s.entity, "colocar", "mover", -1]);
  assert.equal(datos.state.get(r.id!)?.value.sx, 3);
  await siguiente();
});

test("the reserved close reaches the world even when the reader stops after the placement id", async () => {
  const { obra, cli, a, envios, recibos, avanzar, siguiente } = await mundo();
  const p = obra.hacer("colocar", { ...bloque, escala_x: 3 }), fin = obra.cerrarEncargo();
  await avanzar(2);
  await avanzar(1, false);
  assert.deepEqual(recibos, ["encargo", "colocar"]);
  assert.deepEqual(envios, [a.s.entity, "colocar", "mover", -1]);
  cli.flush();
  assert.deepEqual(recibos, ["encargo", "colocar", "mover", "encargo"]);
  assert.ok((await p).ok && (await fin).ok);
  await siguiente();
});

test("a lost action receipt is not a success or a stray deadline after the close", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { obra, srv, a, envios, recibos, avanzar, siguiente } = await mundo();
  const p = obra.hacer("colocar", bloque);
  const enviar = srv.send;
  srv.send = () => {}; // lose that tick only
  await avanzar(1, false);
  srv.send = enviar;
  assert.equal(a.cupo(), 1);
  const fin = obra.cerrarEncargo();
  await avanzar(2);
  assert.deepEqual(envios, [a.s.entity, "colocar", -1]);
  assert.deepEqual(recibos, ["encargo", "encargo"]);
  assert.ok(!(await p).ok && (await fin).ok);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  await siguiente();
});

test("the close alone releases the next opener, without waiting for the action promise", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { obra, cli, srv, a, b, envios, avanzar, confirmar, autor } = await mundo();
  const enviar = srv.send;
  const p = obra.hacer("deshacer", {});
  srv.send = () => {};
  await avanzar(1, false);
  srv.send = enviar;
  const fin = obra.cerrarEncargo();
  await avanzar(1, false);
  cli.flush();
  assert.ok((await fin).ok);
  const apertura = obra.encargo(b.s.entity, 5);
  assert.deepEqual(envios, [a.s.entity, "deshacer", -1, b.s.entity]);
  assert.equal((await obra.encargo(a.s.entity, 5)).ok, false);
  assert.equal((await obra.hacer("colocar", bloque)).ok, false);
  await confirmar(apertura);
  assert.equal((await p).ok, false);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  const id = await confirmar(obra.hacer("colocar", bloque));
  assert.equal(autor(id), b.s.who!.id);
  await confirmar(obra.cerrarEncargo());
  assert.deepEqual(envios, [a.s.entity, "deshacer", -1, b.s.entity, "colocar", -1]);
});

test("one waiting placement keeps its scale and position; saturation cannot take the close slot", async (t) => {
  const { obra, a, b, envios, datos, autor, avanzar, siguiente } = await mundo();
  const p = obra.hacer("colocar", { ...bloque, escala_x: 2 });
  const entrada = { ...bloque, x: 4, escala_x: 3 };
  const q = obra.hacer("colocar", entrada);
  entrada.x = 9;
  for (let i = 0; i < 32; i++) assert.equal((await obra.hacer("colocar", bloque)).ok, false);
  const fin = obra.cerrarEncargo();
  const extras = [obra.cerrarEncargo(), obra.encargo(b.s.entity, 5), obra.hacer("colocar", bloque)];
  await avanzar(1, false);
  assert.deepEqual(envios, [a.s.entity, "colocar"]);
  await avanzar(10);
  const [r, s, cierre] = await Promise.all([p, q, fin]);
  t.diagnostic(JSON.stringify({ r, s, cierre, envios, cupo: a.cupo() }));
  assert.ok(r.ok && s.ok && cierre.ok);
  assert.deepEqual(envios, [a.s.entity, "colocar", "mover", "colocar", "mover", -1]);
  for (const extra of extras) assert.equal((await extra).ok, false);
  assert.deepEqual([r.id!, s.id!].map((id) => {
    const v = datos.state.get(id)!.value;
    return [v.x, v.sx, autor(id)];
  }), [[2, 2, a.s.who!.id], [4, 3, a.s.who!.id]]);
  assert.equal(a.cupo(), 2);
  await siguiente();
});

for (const primera of [true, false]) {
  test(`a refusal belongs to the ${primera ? "first" : "second"} overlapping action, not the close`, async () => {
    const { obra, a, envios, recibos, avanzar, siguiente } = await mundo(1);
    const p = primera ? obra.hacer("deshacer", {}) : obra.hacer("colocar", bloque);
    const q = obra.hacer("colocar", bloque);
    const fin = obra.cerrarEncargo();
    await avanzar(8);
    assert.deepEqual([(await p).ok, (await q).ok, (await fin).ok], [!primera, primera, true]);
    assert.deepEqual(envios, [a.s.entity, primera ? "deshacer" : "colocar", "colocar", -1]);
    assert.deepEqual(recibos, ["encargo", ...(primera ? ["rechazado", "colocar"] : ["colocar", "rechazado"]), "encargo"]);
    assert.equal(a.cupo(), 1);
    await siguiente();
  });
}

test("cancelling the waiting action just after the first receipt prevents its send", async () => {
  const { obra, cli, a, envios, avanzar, siguiente } = await mundo();
  const control = new AbortController();
  const p = obra.hacer("colocar", bloque), q = obra.hacer("colocar", bloque, control.signal);
  const fin = obra.cerrarEncargo();
  await avanzar(1, false);
  cli.flush(); control.abort();
  await avanzar(4);
  assert.ok((await p).ok && (await fin).ok);
  assert.equal((await q).motivo, "encargo cancelado");
  assert.deepEqual(envios, [a.s.entity, "colocar", -1]);
  assert.equal(a.cupo(), 1);
  await siguiente();
});

test("the wait cannot outlive one deadline even when each part of the first placement is timely", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { obra, a, envios, avanzar, siguiente } = await mundo();
  const p = obra.hacer("colocar", { ...bloque, escala_x: 2 });
  let resuelta = false;
  const q = obra.hacer("colocar", bloque).then((r) => { resuelta = true; return r; });
  const fin = obra.cerrarEncargo();
  t.mock.timers.tick(RESPUESTA_MS - 1);
  await avanzar(2);
  assert.equal(resuelta, false);
  t.mock.timers.tick(2); await pausa();
  assert.equal(resuelta, true);
  await avanzar(6);
  assert.deepEqual([(await p).ok, (await q).ok, (await fin).ok], [true, false, true]);
  assert.deepEqual(envios, [a.s.entity, "colocar", "mover", -1]);
  await siguiente();
});

test("an expired action cancels a later waiter before the held receipt is read, but keeps the close", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { obra, cli, a, envios, datos, avanzar, siguiente } = await mundo();
  const p = obra.hacer("colocar", { ...bloque, escala_x: 2 });
  await avanzar(1, false);
  t.mock.timers.tick(RESPUESTA_MS - 1);
  const q = obra.hacer("colocar", bloque), fin = obra.cerrarEncargo();
  t.mock.timers.tick(2);
  cli.flush();
  await avanzar(5);
  assert.deepEqual([(await p).ok, (await q).ok, (await fin).ok], [false, false, true]);
  assert.deepEqual(envios, [a.s.entity, "colocar", -1]);
  assert.equal([...datos.state.values()][0].value.sx, 1);
  await siguiente();
});

test("direct work cannot queue behind an already expired receipt and run when it arrives", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { obra, cli, a, envios, avanzar, confirmar, siguiente } = await mundo();
  await confirmar(obra.cerrarEncargo());
  const p = obra.hacer("colocar", bloque);
  await avanzar(1, false);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  assert.equal((await p).ok, false);
  const q = obra.hacer("colocar", bloque), r = obra.hacer("colocar", bloque);
  cli.flush();
  await avanzar(4);
  assert.deepEqual([(await q).ok, (await r).ok], [false, false]);
  assert.deepEqual(envios, [a.s.entity, -1, "colocar"]);
  await siguiente();
});

test("a failed send cannot transfer its receipt to a waiting placement", async () => {
  const { obra, cli, a, envios, avanzar, siguiente } = await mundo();
  const enviar = cli.send;
  cli.send = (...args) => { enviar(...args); throw new Error("transporte interrumpido"); };
  const fallo = assert.rejects(obra.hacer("colocar", bloque), /transporte interrumpido/);
  cli.send = enviar;
  const q = obra.hacer("colocar", bloque), cierre = obra.cerrarEncargo();
  await avanzar(6); await fallo;
  assert.deepEqual([(await q).ok, (await cierre).ok], [false, true]);
  assert.deepEqual(envios, [a.s.entity, "colocar", -1]);
  assert.equal(a.cupo(), 1);
  await siguiente();
});

for (const relevo of [false, true]) {
  test(`queued placement after ${relevo ? "entity reuse" : "request expiry"} never falls back to the body`, async () => {
    const { obra, inst, a, datos, conectar, envios, avanzar, autor, siguiente } = await mundo();
    const p = obra.hacer("colocar", bloque), q = obra.hacer("colocar", bloque), fin = obra.cerrarEncargo();
    await avanzar(1, false);
    if (relevo) {
      a.salir();
      const otra = conectar(30);
      await avanzar(3, false);
      assert.equal(a.s.entity, otra.s.entity);
      assert.notEqual(a.s.who!.id, otra.s.who!.id);
      await avanzar(8);
      assert.equal(otra.cupo(), 0);
    } else {
      await avanzar(ENCARGO_TICKS + 1, false);
      await avanzar(8);
    }
    const r = await p;
    assert.deepEqual([r.ok, (await q).ok, (await fin).ok], [true, false, true]);
    assert.deepEqual(envios, [a.s.entity, "colocar", "colocar", -1]);
    assert.deepEqual([autor(r.id!), a.cupo(), datos.state.size, inst.features.stats.dropped], [a.s.who!.id, 1, 1, 0]);
    await siguiente();
  });
}
