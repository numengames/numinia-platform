import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { rngNext } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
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

const instante = Date.parse("2000-01-01T00:00:00Z");
const firma = signer("f".repeat(32));
const ficha = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const h: Habitante = { ...ficha, cerebro: { ...ficha.cerebro!, obraPorPersona: 5, topeDiario: 1 } };
const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as Modelo3D[];
const modelo = biblioteca.find((m) => m.id === "bloque")!.modelo;
const pedido = "Lía, mueve el banco a x 4.";
const cancela = "Lía, cancela ahora. No muevas nada.";

function entorno() {
  const ahora = () => instante, reloj = (): number => inst.sim.tick * 50;
  const semilla = new Uint32Array([3]);
  const roles = crearRoles({ construir: true, habitante: (id) => id === h.id ? h : undefined, ahora, log: () => {} });
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: signer("s".repeat(32)), now: ahora, random: () => rngNext(semilla) / 2 ** 32,
    agentes: { sign: firma, nombre: (id) => id === h.id ? h.nombre : null },
    features: [chatServer, gestos, crearObjetos(), roles.part], puede: (_w, accion) => accion === "construir",
    log: () => {}, reloj,
  });
  const pasos = new Set<() => void>();
  function conectar(owner: number) {
    const [srv, cli] = loopbackPair(), id = inst.connect(srv, owner);
    const { part, chat } = crearCliente(reloj);
    const s = new ClientSession(cli, { identity: { load: () => null, save: () => {} }, features: [part] });
    const paso = () => { cli.flush(); s.tick(0, 0); };
    pasos.add(paso);
    const decir = (texto: string) => assert.ok(s.features.send("chat", "decir", { texto }).ok);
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
  return { inst, conectar, avanzar, pasos };
}

async function turno(caso: "mismo" | "mismo-renombrado" | "relevo-sin-orden" | "relevo-homonimo") {
  const { inst, conectar, avanzar, pasos } = entorno();
  const a = conectar(10);
  const cuerpo = new Cuerpo(inst.join(0), emitirAgente(firma, h.id, today(instante)));
  const guion = new Guion(cuerpo, h);
  guion.modo = "quieta";
  pasos.add(() => guion.paso());
  const reten = Promise.withResolvers<Pensado>(), log: string[] = [], hechos: string[] = [];
  let peticiones = 0;
  // The reply ignores abort: even if it arrives late, it must neither act nor announce success.
  const cerebro = { nombre: "sintético", pensar: () => { peticiones++; return reten.promise; } };
  const mente = new Mente({ guion, cerebro, topes: new Topes(), biblioteca, ahora: () => instante, log: (l) => log.push(l) });
  cuerpo.s.features.tap((f, e, m) => { if (f === "objetos" && e === "hecho") hechos.push(String(m.accion)); });

  await avanzar(64);
  a.decir("/nombre Prueba");
  assert.ok(a.s.features.send("objetos", "colocar", { modelo, x: 2, y: 0, z: 3, ry: 0, nombre: "banco", decorado: false }).ok);
  await avanzar(40);
  const objetos = cuerpo.s.features.stateOf("objetos"), [id] = objetos.keys();
  assert.equal(objetos.get(id)?.x, 2);
  a.decir(pedido);
  await avanzar(40);
  assert.equal(mente.ocupada, true);
  assert.equal(peticiones, 1);
  assert.deepEqual(hechos, ["encargo"]);
  const inicial = cuerpo.oido.at(-1)!;
  assert.deepEqual([inicial.quien, inicial.nombre, inicial.texto], [a.id, "Prueba", pedido]);
  assert.ok(a.s.who);
  const actor = a.s.who.id;

  let b = a;
  if (caso === "mismo-renombrado") a.decir("/nombre Otra");
  if (caso.startsWith("relevo-")) {
    a.salir();
    b = conectar(20);
    await avanzar(12);
    assert.equal(b.id, a.id);
    assert.ok(b.s.who);
    assert.notEqual(b.s.who.id, actor);
    b.decir("/nombre Prueba");
  }
  await avanzar(40);
  const alias = caso === "mismo-renombrado" ? "Otra" : "Prueba";
  assert.equal(cuerpo.nombres.get(b.id), alias);
  if (caso !== "relevo-sin-orden") b.decir(cancela);
  await avanzar(40);
  const final = cuerpo.oido.at(-1)!;
  if (caso === "relevo-sin-orden") assert.equal(final, inicial);
  else assert.deepEqual([final.quien, final.nombre, final.texto], [a.id, alias, cancela]);
  if (b === a) assert.equal(b.s.who?.id, actor);

  reten.resolve({ texto: "Banco movido.", acciones: [{ nombre: "mover", entrada: { id, x: 4 } }], uso: { entrada: 7, salida: 2, cache: 0 } });
  await avanzar(84);
  assert.equal(mente.ocupada, false);
  assert.equal(peticiones, 1);
  assert.equal(objetos.get(id)?.x, 2);
  assert.ok(!hechos.includes("mover"), hechos.join(" → "));
  for (const { chat } of new Set([a, b])) assert.ok(!chat.lineas.some((l) => l.texto.includes("Banco movido.")));
  if (caso === "mismo-renombrado") assert.ok(log.some((l) => l.includes("invalidado")), log.join("\n"));
  if (caso === "relevo-homonimo") assert.ok(!b.chat.lineas.some((l) => l.texto.includes("Cancelo lo pendiente")));
}

test("mismo: the requester can cancel a move while the reply is pending", () => turno("mismo"));
test("mismo-renombrado: changing the requester's alias invalidates the pending move", () => turno("mismo-renombrado"));
test("relevo-sin-orden: leaving invalidates the move even if the replacement stays silent", () => turno("relevo-sin-orden"));
test("relevo-homonimo: reusing the entity and alias cannot cancel the departed requester's move", () => turno("relevo-homonimo"));
