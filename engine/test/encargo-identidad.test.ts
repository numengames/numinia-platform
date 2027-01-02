import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { rngNext } from "../packages/core/src/index.ts";
import { Instance, SNAPSHOT_BUFFER_MAX } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession, type GuestKeeper } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { aplicar, type Plegado } from "../packages/server/src/datos.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Guion } from "../packages/agent/src/guion.ts";
import { Mente, type Modelo3D } from "../packages/agent/src/mente.ts";
import { Topes, type Pensado } from "../packages/agent/src/cerebro.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";
import gestos from "../features/gestos/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";

const instante = Date.parse("2000-01-01T00:00:00Z"), firma = signer("f".repeat(32));
const ficha = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const h: Habitante = { ...ficha, saludo: { ...ficha.saludo, radio: 0 }, cerebro: { ...ficha.cerebro!, obraPorPersona: 5 } };
const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as Modelo3D[];
const banco = { modelo: biblioteca.find((m) => m.id === "bloque")!.modelo, x: 2, y: 0, z: 3, ry: 0, nombre: "banco", decorado: false };
const pedido = "Lía, mueve el banco a x 4 y coloca un bloque.", cancela = "Lía, cancela ahora. No muevas nada.";

function mundo(k = 8) {
  const ahora = () => instante, reloj = (): number => inst.sim.tick * 50, semilla = new Uint32Array([3]);
  const roles = crearRoles({ construir: true, habitante: (id) => id === h.id ? h : undefined, ahora, log: () => {} });
  const datos: Plegado = { version: 0, state: new Map(), store: new Map() };
  const inst = new Instance({
    seed: 3, capacity: 16, k, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: signer("s".repeat(32)), now: ahora, random: () => rngNext(semilla) / 2 ** 32, reloj,
    agentes: { sign: firma, nombre: (id) => id === h.id ? h.nombre : null },
    features: [chatServer, gestos, crearObjetos(), roles.part], puede: roles.puede, log: () => {},
    storage: { load: () => null, record: (f, _v, op) => { if (f === "objetos") aplicar(datos, op); } },
  });
  const [srv, cli] = loopbackPair();
  inst.connect(srv, 0);
  const cuerpo = new Cuerpo(cli, emitirAgente(firma, h.id, today(instante))), guion = new Guion(cuerpo, h);
  guion.modo = "quieta";
  const respuesta = Promise.withResolvers<Pensado>(), consultas: AbortSignal[] = [];
  const mente = new Mente({ guion, topes: new Topes(), biblioteca, ahora, cerebro: {
    nombre: "sintético", pensar: (_p, signal) => { consultas.push(signal!); return respuesta.promise; },
  } });
  const hechos: string[] = [], rechazos: string[] = [], avisos: { tick: number; quien: number; nombre: string }[] = [];
  cuerpo.s.features.tap((f, e, m) => {
    if (f === "objetos" && e === "hecho") hechos.push(String(m.accion));
    if (f === "objetos" && e === "rechazado") rechazos.push(String(m.motivo));
    if (f === "chat" && e === "nombre") avisos.push({ tick: inst.sim.tick, quien: Number(m.quien), nombre: String(m.nombre) });
  });
  const pasos = new Set([() => guion.paso()]);
  function conectar(owner: number, identity: GuestKeeper = { load: () => null, save: () => {} }) {
    const [servidor, cliente] = loopbackPair(), id = inst.connect(servidor, owner);
    const { part, chat } = crearCliente(reloj);
    const s = new ClientSession(cliente, { identity, features: [part] });
    const paso = () => { cliente.flush(); s.tick(0, 0); };
    pasos.add(paso);
    const decir = (texto: string, zona = false) => assert.ok(s.features.send("chat", zona ? "decirZona" : "decir", { texto }).ok);
    const salir = () => { pasos.delete(paso); inst.disconnect(id); };
    return { id, s, chat, decir, salir };
  }
  async function avanzar(n: number) {
    for (let i = 0; i < n; i++) {
      for (const paso of pasos) paso();
      inst.tick();
      await pausa();
    }
  }
  const autor = (id: string) => (datos.store.get(`a:${id}`) as { autor: string } | undefined)?.autor;
  const cupo = (persona: string) => (datos.store.get(`e:${persona}`) as { n: number } | undefined)?.n ?? 0;
  return { inst, srv, cli, cuerpo, mente, conectar, avanzar, respuesta, consultas, hechos, rechazos, avisos, datos, autor, cupo };
}

// Exercise the server even when the body has not acted on a pending cancellation yet.
for (const caso of ["relevo", "reconexion", "otra entidad"] as const) {
  test(`encargo: ${caso} cannot renew or rebind an open request before explicit close`, async () => {
    const w = mundo();
    let token: string | null = null;
    const keeper: GuestKeeper = { load: () => token, save: (t) => { token = t; } };
    const a = w.conectar(10, keeper);
    await w.avanzar(4);
    const encargo = (por: number) => assert.ok(w.cuerpo.hacer("objetos", "encargo", { por, tope: 5 }).ok);
    encargo(a.id); await w.avanzar(2);
    assert.deepEqual(w.hechos, ["encargo"]);
    if (caso !== "otra entidad") a.salir();
    const b = w.conectar(20, caso === "reconexion" ? keeper : undefined);
    await w.avanzar(3);
    assert.equal(b.id === a.id, caso !== "otra entidad");
    assert.equal(b.s.who!.id === a.s.who!.id, caso === "reconexion");
    encargo(b.id); encargo(a.id);
    assert.ok(w.cuerpo.hacer("objetos", "colocar", banco).ok);
    await w.avanzar(3);
    assert.deepEqual(w.hechos, ["encargo"], "neither renewal nor a subsequent placement may be accepted");
    assert.equal(w.rechazos.length, 3);
    for (const motivo of w.rechazos.slice(0, 2)) assert.match(motivo, /No te encuentro cerca/);
    assert.equal(w.datos.state.size, 0);
    assert.equal(w.cupo(b.s.who!.id), 0);
    encargo(-1); encargo(b.id);
    assert.ok(w.cuerpo.hacer("objetos", "colocar", banco).ok);
    await w.avanzar(3);
    assert.deepEqual(w.hechos, ["encargo", "encargo", "encargo", "colocar"]);
    const [id] = w.datos.state.keys();
    assert.equal(w.autor(id), b.s.who!.id);
    assert.equal(w.cupo(b.s.who!.id), 1);
  });
}

test("encargo: losing the requester during a build never falls back to the body's own permission", async () => {
  const w = mundo(), a = w.conectar(10);
  await w.avanzar(4);
  assert.ok(w.cuerpo.hacer("objetos", "encargo", { por: a.id, tope: 5 }).ok);
  await w.avanzar(2);
  assert.ok(w.inst.teletransportar(a.id, { x: 90, y: 0, z: 0 }));
  for (let i = 0; i < 2; i++) assert.ok(w.cuerpo.hacer("objetos", "colocar", banco).ok);
  await w.avanzar(3);
  assert.deepEqual(w.hechos, ["encargo"], "the second placement must also be refused");
  assert.equal(w.rechazos.length, 2);
  assert.equal(w.datos.state.size, 0);
});

type Modo = "rapido" | "atasco" | "zona" | "fuera-k" | "conocido";
async function preparar(modo: Modo) {
  const w = mundo(modo === "fuera-k" ? 1 : 8);
  await w.avanzar(60);
  if (modo === "atasco") w.srv.buffered = () => SNAPSHOT_BUFFER_MAX + 1;
  if (modo === "fuera-k") w.conectar(30);
  const a = w.conectar(10);
  await w.avanzar(1);
  if (modo === "fuera-k") assert.ok(w.inst.teletransportar(a.id, { x: 10, y: 0, z: 0 }));
  a.decir("/nombre Prueba");
  assert.ok(a.s.features.send("objetos", "colocar", banco).ok);
  await w.avanzar(2);
  if (modo === "zona") assert.ok(w.inst.teletransportar(a.id, { x: 40, y: 0, z: 0 }));
  if (modo === "zona" || modo === "conocido") await w.avanzar(40);
  if (modo === "atasco") assert.ok(w.inst.snapshotsSaltados > 0);
  if (modo === "fuera-k") assert.equal(w.inst.conns[0].visible?.includes(a.id), false);
  assert.equal(w.cuerpo.nombres.has(a.id), modo === "conocido");
  const [id] = w.datos.state.keys();
  assert.equal(w.autor(id), a.s.who!.id);
  const soltar = async () => {
    // Even a late answer that ignores abort must not change anything for a different occupant.
    w.respuesta.resolve({ texto: "Cambio hecho.", acciones: [
      { nombre: "mover", entrada: { id, x: 4 } },
      { nombre: "colocar", entrada: { modelo: "bloque", nombre: "nuevo", x: 3, z: 2 } },
    ], uso: { entrada: 7, salida: 2, cache: 0 } });
    await w.avanzar(20);
    assert.equal(w.mente.ocupada, false);
  };
  const resultado = (persona: string) => ({
    x: w.datos.state.get(id)?.value.x, objetos: w.datos.state.size, cupo: w.cupo(persona),
    firmas: [...w.datos.state.keys()].filter((k) => w.autor(k) === persona).length,
  });
  a.decir(pedido, modo === "zona");
  return { ...w, a, soltar, resultado };
}

async function pendiente(modo: Modo) {
  const w = await preparar(modo);
  await w.avanzar(3);
  assert.equal(w.cuerpo.oido.at(-1)?.texto, pedido);
  assert.equal(w.cuerpo.oido.at(-1)?.nombre, "Prueba");
  assert.deepEqual(w.hechos, ["encargo"]);
  assert.equal(w.consultas.length, 1);
  assert.ok(w.mente.ocupada && !w.consultas[0].aborted);
  w.avisos.length = 0;
  return w;
}

for (const modo of ["rapido", "atasco", "zona", "fuera-k"] as const) {
  for (const cancelar of [false, true]) {
    test(`${modo}: the same entity and alias cannot ${cancelar ? "cancel" : "inherit"} the previous request`, async () => {
      const w = await pendiente(modo), baja = w.inst.sim.tick;
      w.a.salir();
      const b = w.conectar(20);
      await w.avanzar(1);
      b.decir("/nombre Prueba"); await w.avanzar(1);
      assert.equal(b.id, w.a.id);
      assert.notEqual(b.s.who!.id, w.a.s.who!.id);
      if (cancelar) b.decir(cancela);
      await w.avanzar(46);
      await w.soltar();
      if (cancelar) {
        assert.equal(w.cuerpo.oido.at(-1)?.texto, cancela);
        assert.ok(!b.chat.lineas.some((l) => l.texto.includes("Cancelo lo pendiente")), "accepted another person's cancellation");
        assert.ok(b.chat.lineas.some((l) => l.texto.includes("ningún encargo tuyo pendiente")));
      }
      assert.deepEqual(w.resultado(b.s.who!.id), { x: 2, objetos: 1, cupo: 0, firmas: 0 });
      assert.deepEqual(w.avisos.find((m) => m.quien === w.a.id), { tick: baja, quien: w.a.id, nombre: "" });
      assert.ok(w.consultas[0].aborted);
      assert.deepEqual(w.hechos, ["encargo", "encargo"], "open and explicit close only");
      if (modo === "rapido" && !cancelar) {
        b.decir(pedido); await w.avanzar(20);
        assert.equal(w.consultas.length, 2);
        assert.deepEqual(w.resultado(b.s.who!.id), { x: 2, objetos: 2, cupo: 1, firmas: 1 }); // A06-M8: the earlier thing is another person's: it stays
      }
    });
  }
}

for (const modo of ["conocido", "atasco", "zona"] as const) {
  test(`${modo}: renaming invalidates the turn on that tick without disclosing an unknown alias`, async () => {
    const w = await pendiente(modo);
    w.a.decir("/nombre Otra"); await w.avanzar(1);
    w.cli.flush();
    const aviso = { tick: w.inst.sim.tick, quien: w.a.id, nombre: modo === "conocido" ? "Otra" : "" };
    assert.deepEqual(w.avisos.filter((m) => m.quien === w.a.id), [aviso]);
    assert.ok(w.consultas[0].aborted);
    w.a.decir(cancela, true); await w.avanzar(46);
    assert.equal(w.cuerpo.oido.at(-1)?.nombre, "Otra");
    assert.ok(w.a.chat.lineas.some((l) => l.texto.includes("ningún encargo tuyo pendiente")));
    await w.soltar();
    assert.deepEqual(w.resultado(w.a.s.who!.id), { x: 2, objetos: 1, cupo: 0, firmas: 1 });
  });
}

test("leave before the first opening: the notice precedes the opening receipt", async () => {
  const w = await preparar("rapido");
  await w.avanzar(1); // the line is on its way, but the body has not read it yet
  assert.equal(w.mente.ocupada, false);
  w.avisos.length = 0;
  w.a.salir();
  const b = w.conectar(20);
  assert.equal(b.id, w.a.id);
  await w.avanzar(6);
  assert.notEqual(b.s.who!.id, w.a.s.who!.id);
  await w.soltar();
  assert.equal(w.consultas.length, 0, "the opening receipt must not start a turn for the replacement");
  assert.deepEqual(w.hechos, ["encargo", "encargo"]);
  assert.deepEqual(w.resultado(b.s.who!.id), { x: 2, objetos: 1, cupo: 0, firmas: 0 });
});

test("without a handover the original request is built, signed and charged to its author", async () => {
  const w = await pendiente("rapido");
  await w.soltar();
  assert.deepEqual(w.resultado(w.a.s.who!.id), { x: 4, objetos: 2, cupo: 1, firmas: 2 });
});

test("repeating the same alias does not invalidate a request before the first name pass", async () => {
  const w = await pendiente("rapido");
  w.a.decir("/nombre Prueba"); await w.avanzar(2);
  assert.ok(!w.consultas[0].aborted, "the speaker has not changed their alias");
  await w.soltar();
  assert.deepEqual(w.resultado(w.a.s.who!.id), { x: 4, objetos: 2, cupo: 1, firmas: 2 });
});

test("the original requester can cancel the pending work", async () => {
  const w = await pendiente("rapido");
  w.a.decir(cancela); await w.avanzar(5);
  assert.ok(w.a.chat.lineas.some((l) => l.texto.includes("Cancelo lo pendiente")));
  await w.soltar();
  assert.deepEqual(w.resultado(w.a.s.who!.id), { x: 2, objetos: 1, cupo: 0, firmas: 1 });
});
