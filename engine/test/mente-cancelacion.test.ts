import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Guion } from "../packages/agent/src/guion.ts";
import { Mente, type Modelo3D } from "../packages/agent/src/mente.ts";
import { Topes, type Cerebro } from "../packages/agent/src/cerebro.ts";
import { LINEA_TOPE } from "../packages/agent/src/tope-diario.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import chat from "../features/chat/server.ts";
import gestos from "../features/gestos/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";

const instante = Date.parse("2000-01-01T00:00:00Z"), firma = () => "f".repeat(24);
const ficha = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as Modelo3D[];
const cancelar = "Lía, cancela ahora. No muevas nada.";

// A real request over loopback. Only the brain waits for the test, ignoring abort even when its reply is stale.
async function pedir(topeDiario = 2) {
  const h: Habitante = { ...ficha, saludo: { ...ficha.saludo, radio: 0 }, cerebro: { ...ficha.cerebro!, obraPorPersona: 5, topeDiario } };
  const ahora = () => instante, reloj = (): number => inst.sim.tick * 50;
  const roles = crearRoles({ construir: true, habitante: (id) => id === h.id ? h : undefined, ahora, log: () => {} });
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: () => "e".repeat(24), now: ahora, agentes: { sign: firma, nombre: (id) => id === h.id ? h.nombre : null },
    features: [chat, gestos, crearObjetos(), roles.part], puede: (_w, accion) => accion === "construir", reloj, log: () => {},
  });
  const cuerpo = new Cuerpo(inst.join(0), emitirAgente(firma, h.id, today(instante)));
  const guion = new Guion(cuerpo, h);
  guion.modo = "quieta";
  const espera = Promise.withResolvers<void>(), llamadas: AbortSignal[] = [];
  const cerebro: Cerebro = { nombre: "prueba", pensar: async (_, signal) => {
    assert.ok(signal);
    llamadas.push(signal);
    await espera.promise;
    return { texto: "Bloque colocado.", acciones: [{ nombre: "colocar", entrada: { modelo: "bloque", x: 3, z: 2, escala_x: 2 } }], uso: { entrada: 7, salida: 2, cache: 0 } };
  } };
  const log: string[] = [], envios: string[] = [], respuestas: string[] = [], orden: string[] = [];
  const mente = new Mente({ guion, cerebro, topes: new Topes(), biblioteca, ahora, log: (l) => log.push(l) });
  const [srv, cli] = loopbackPair(), id = inst.connect(srv, 10);
  const s = new ClientSession(cli, { identity: { load: () => null, save: () => {} } });
  const decir = (texto: string, zona = false) => assert.ok(s.features.send("chat", zona ? "decirZona" : "decir", { texto }).ok);
  const avanzar = async (n: number) => {
    for (let i = 0; i < n; i++) { guion.paso(); cli.flush(); s.tick(0, 0); inst.tick(); await pausa(); }
  };
  const hacer = cuerpo.hacer.bind(cuerpo);
  cuerpo.hacer = (f, v, m) => {
    if (f === "objetos") envios.push(v === "encargo" ? `encargo:${m.por}` : v);
    return hacer(f, v, m);
  };
  s.features.tap((f, e, m) => {
    if (f === "chat" && (e === "dicho" || e === "zona") && m.quien === cuerpo.entidad) respuestas.push(String(m.texto));
  });
  await avanzar(4);
  decir("/nombre Prueba"); await avanzar(60);
  assert.equal(cuerpo.nombres.get(id), "Prueba");
  decir("Lía, pon un bloque de dos metros de ancho."); await avanzar(6);
  assert.deepEqual(envios, [`encargo:${id}`]);
  assert.equal(llamadas.length, 1);
  const signal = llamadas[0];
  signal.addEventListener("abort", () => orden.push("aborto"));
  cuerpo.s.features.tap((f, e, m) => {
    if (f === "objetos" && e === "hecho" && m.accion === "colocar") orden.push("acuse");
    if (f === "chat" && e === "nombre" && m.quien === id) orden.push(`nombre:${m.nombre}`);
  });
  return { inst, cuerpo, mente, id, srv, decir, avanzar, espera, llamadas, signal, log, envios, respuestas, orden };
}

for (const caso of ["control", "cancel", "rename", "cancel + rename after receipt", "cancel + rename before receipt"]) {
  test(`scaled placement: ${caso} — check actual sends, object scale and explicit close`, async () => {
    const w = await pedir();
    w.espera.resolve(); await pausa(); await w.avanzar(2);
    const abiertos = [`encargo:${w.id}`, `encargo:${w.id}`, "colocar"];
    assert.deepEqual(w.envios, abiertos);
    assert.deepEqual(w.orden, []);
    if (caso.includes("cancel")) w.decir(cancelar, true);
    if (caso.includes("rename")) w.decir("/nombre Otra");
    // Dispatch the requester's packets first, or let the agent's placement reach the server first.
    const antes = caso.endsWith("before receipt");
    if (antes) w.srv.flush();
    await w.avanzar(12);
    const control = caso === "control";
    const eventos = control ? [] : ["aborto", ...(caso.includes("rename") ? ["nombre:Otra"] : [])];
    assert.deepEqual(w.orden, antes ? [...eventos, "acuse"] : ["acuse", ...eventos]);
    assert.equal(w.respuestas.some((r) => r.includes("Cancelo lo pendiente")), caso.includes("cancel"));
    assert.equal(w.mente.ocupada, false);
    const escalas = [...w.cuerpo.s.features.stateOf("objetos").values()].map((o) => o.sx);
    assert.deepEqual({ envios: w.envios, escalas }, {
      envios: [...abiertos, ...(control ? ["mover"] : []), "encargo:-1"], escalas: [control ? 2 : 1],
    });
  });
}

test("an aborted turn cannot be cancelled a second time while its reply is still pending", async () => {
  const w = await pedir();
  w.decir(cancelar); await w.avanzar(42);
  assert.equal(w.signal.aborted, true);
  assert.match(w.respuestas[0], /Cancelo lo pendiente/);
  w.decir(cancelar); await w.avanzar(4);
  w.espera.resolve(); await w.avanzar(8);
  assert.deepEqual(w.envios, [`encargo:${w.id}`, "encargo:-1"]);
  assert.deepEqual(w.respuestas.slice(1), ["No tengo ningún encargo tuyo pendiente."]);
});

for (const cancelaPendiente of [false, true]) {
  test(`daily cap after a ${cancelaPendiente ? "cancelled" : "completed"} turn: three idle cancellations get one notice, then silence`, async () => {
    const w = await pedir(1);
    assert.equal(w.mente.turnos.usados(ficha.id, instante), 1);
    if (cancelaPendiente) {
      w.decir(cancelar); await w.avanzar(4);
      assert.equal(w.signal.aborted, true, "the spent budget must not prevent a real cancellation");
      assert.match(w.respuestas[0], /Cancelo lo pendiente/);
    }
    w.espera.resolve(); await w.avanzar(54);
    assert.equal(w.mente.ocupada, false);
    assert.equal(w.mente.turnos.avisado(ficha.id, instante), false);
    assert.equal(w.envios.at(-1), "encargo:-1");
    const desde = w.cuerpo.oido.length, respuestas: string[][] = [];
    for (let i = 0; i < 3; i++) {
      const n = w.respuestas.length;
      w.decir(cancelar, cancelaPendiente && i === 0); await w.avanzar(42);
      respuestas.push(w.respuestas.slice(n));
    }
    assert.deepEqual(w.cuerpo.oido.slice(desde).map((o) => o.texto), [cancelar, cancelar, cancelar]);
    assert.equal(w.llamadas.length, 1, "no new brain calls");
    assert.deepEqual(respuestas, [[LINEA_TOPE], [], []]);
    assert.equal(w.mente.turnos.avisado(ficha.id, instante), true);
  });
}

for (const alias of ["Otra", ""]) {
  const causa = alias ? "changing alias" : "moving beyond the name retention radius without leaving";
  test(`${causa} invalidates the request without logging aliases or entity number`, async () => {
    const w = await pedir(1);
    if (alias) w.decir(`/nombre ${alias}`);
    else assert.ok(w.inst.teletransportar(w.id, { x: 40, y: 0, z: 0 }));
    await w.avanzar(14);
    assert.deepEqual(w.orden, ["aborto", `nombre:${alias}`]);
    assert.equal(w.cuerpo.nombres.get(w.id), alias || undefined);
    // The same connection can still talk across the zone, but the invalidated request is no longer cancellable.
    w.decir(cancelar, true); await w.avanzar(6);
    assert.equal(w.cuerpo.oido.at(-1)?.quien, w.id);
    assert.equal(w.cuerpo.oido.at(-1)?.nombre, alias || "Prueba");
    assert.equal(w.respuestas.length, 1);
    assert.match(w.respuestas[0], /No tengo ningún encargo tuyo pendiente\.$/);
    w.espera.resolve(); await w.avanzar(12);
    assert.equal(w.mente.ocupada, false);
    assert.deepEqual(w.envios, [`encargo:${w.id}`, "encargo:-1"]);
    assert.equal(w.cuerpo.s.features.stateOf("objetos").size, 0);
    const registro = w.log.join("\n");
    assert.doesNotMatch(registro, /Prueba|Otra|#\d+|salió/);
    assert.match(registro, /encargo pendiente invalidado.*rótulo.*cambió o se perdió/);
  });
}

const aceptadas = [
  "Lía, cancela.", "Lía, cancela ahora.", "Lía, cancela mi encargo.", "Lía, cancela el encargo.",
  "Lía, cancela. No muevas nada.", cancelar, "Lía, cancela mi encargo. No muevas nada.", "Lía, cancela el encargo. No muevas nada.",
  "Cancela, Lía.", "Lía Lía, cancela ahora.", "Lía, «cancela».", "¿Lía, cancela?", "¿Lía, «cancela»?",
];
const rechazadas = [
  "Lía, no canceles.", "Lía, cancela mi encargo ahora.", "Lía, cancela, por favor.",
  "Lía, ¿qué significa «cancela ahora»?", "Cancela ahora. No muevas nada.",
];
for (const frase of [...aceptadas, ...rechazadas]) {
  const cancela = aceptadas.includes(frase);
  test(`cancellation grammar: ${cancela ? "accept" : "reject"} «${frase}»`, async () => {
    const w = await pedir();
    w.decir(frase); await w.avanzar(42);
    assert.equal(w.cuerpo.oido.at(-1)?.texto, frase);
    assert.equal(w.signal.aborted, cancela);
    assert.equal(w.respuestas.some((r) => r.includes("Cancelo lo pendiente")), cancela);
    w.espera.resolve(); await w.avanzar(12);
    assert.equal(w.mente.ocupada, false);
    assert.equal(w.cuerpo.s.features.stateOf("objetos").size, cancela ? 0 : 1);
  });
}
