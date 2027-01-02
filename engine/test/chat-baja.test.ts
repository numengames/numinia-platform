import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { rngNext } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { encodeIdentityRequest } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Guion } from "../packages/agent/src/guion.ts";
import { Mente } from "../packages/agent/src/mente.ts";
import { Topes, cerebroEco } from "../packages/agent/src/cerebro.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import { CERCA_VENTANA_TICKS } from "../features/chat/feature.ts";
import chatServer from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";

const instante = Date.parse("2000-01-01T00:00:00Z"), firma = signer("f".repeat(32));
const ficha = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const h: Habitante = { ...ficha, saludo: { ...ficha.saludo, radio: 0 }, cerebro: { ...ficha.cerebro!, obraPorPersona: 5 } };
const pedido = "Lía, pon el bloque.";

function mundo(escalon: Habitante["escalon"] = h.escalon) {
  const habitante = { ...h, escalon };
  const ahora = () => instante, semilla = new Uint32Array([3]);
  const roles = crearRoles({ construir: true, habitante: (id) => id === h.id ? habitante : undefined, ahora, log: () => {} });
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: signer("s".repeat(32)), now: ahora, random: () => rngNext(semilla) / 2 ** 32,
    agentes: { sign: firma, nombre: (id) => id === h.id ? h.nombre : null },
    features: [chatServer, crearObjetos(), roles.part], puede: roles.puede, log: () => {},
  });
  const pasos = new Set<() => void>();
  function conectar(owner: number, agente = false) {
    // An empty ticket joins as a new guest. The body reads exactly the live chat events, not history.
    const c = new Cuerpo(inst.join(owner), agente ? emitirAgente(firma, h.id, today(instante)) : "");
    const g = agente ? new Guion(c, habitante) : null;
    if (g) g.modo = "quieta";
    const paso = () => { if (g) g.paso(); else c.paso(); };
    pasos.add(paso);
    const salir = () => { pasos.delete(paso); inst.disconnect(c.entidad); };
    const decir = (texto: string) => assert.ok(c.decir(texto).ok);
    return { c, g, decir, salir, textos: () => c.oido.map((o) => o.texto) };
  }
  async function avanzar(n: number) {
    for (let i = 0; i < n; i++) {
      for (const paso of pasos) paso();
      inst.tick();
      await pausa();
    }
  }
  return { inst, conectar, avanzar };
}

for (const relevo of [false, true]) {
  test(`queued near chat: remove departed speakers for every listener ${relevo ? "with" : "without"} entity reuse`, async () => {
    const { inst, conectar, avanzar } = mundo();
    const ia = conectar(0, true), a = conectar(10), r = conectar(30), s = conectar(40), oyente = conectar(50);
    const cerebro = cerebroEco(), hechos: string[] = [];
    const mente = new Mente({ guion: ia.g!, cerebro, topes: new Topes(), ahora: () => instante });
    ia.c.s.features.tap((f, e, m) => { if (f === "objetos" && e === "hecho") hechos.push(String(m.accion)); });
    await avanzar(63);
    assert.ok(inst.teletransportar(s.c.entidad, { x: 10, y: 0, z: 0 }));
    r.decir("uno"); r.decir("dos"); await avanzar(2);
    // Only two slots remain. The three lines wait, and the request would win on distance at the window boundary.
    a.decir(pedido); s.decir("tres"); s.decir("cuatro"); await avanzar(2);
    for (const p of [ia, oyente]) assert.deepEqual(p.textos(), ["uno", "dos"]);
    assert.equal(mente.ocupada, false);
    a.salir();
    const b = relevo ? conectar(20) : null;
    await avanzar(2);
    if (b) {
      assert.equal(b.c.entidad, a.c.entidad);
      assert.notEqual(b.c.s.who!.id, a.c.s.who!.id);
      assert.deepEqual(b.textos(), [], "the departed listener's queue is not inherited either");
    }
    const antesDelCierre = ia.textos();
    r.decir("sin sitio"); // dropping a queued line must not refund an already delivered one
    await avanzar(CERCA_VENTANA_TICKS + 8);
    assert.deepEqual({ frases: ia.textos(), hechos, consultas: cerebro.vistas.length },
      { frases: ["uno", "dos", "tres", "cuatro"], hechos: [], consultas: 0 });
    assert.deepEqual(antesDelCierre, ia.textos(), "once the remaining lines fit, they leave at the next tick");
    assert.deepEqual(oyente.textos(), ia.textos());
    r.decir("ventana nueva"); await avanzar(2);
    assert.equal(ia.textos().at(-1), "ventana nueva");
  });
}

for (const escalon of [0, 2, 4] as const) {
  test(`every connected inhabitant at step ${escalon} forgets an unseen speaker, not the next guest in its slot`, async () => {
    const { conectar, avanzar } = mundo(escalon);
    const uno = conectar(0, true), dos = conectar(1, true), a = conectar(10);
    await avanzar(2);
    const avisos = (c: Cuerpo) => {
      const lista: string[] = [];
      c.s.features.tap((f, e, m) => { if (f === "chat" && e === "nombre" && m.quien === a.c.entidad) lista.push(String(m.nombre)); });
      return lista;
    };
    const primero = avisos(uno.c), segundo = avisos(dos.c);
    a.decir("/nombre Otra"); await avanzar(2);
    uno.salir();
    const b = conectar(20), tercero = avisos(b.c);
    await avanzar(2);
    assert.equal(b.c.entidad, uno.c.entidad);
    a.salir(); await avanzar(1);
    assert.deepEqual({ primero, segundo, tercero }, { primero: [""], segundo: ["", ""], tercero: [] });
  });
}

for (const caso of ["leave", "rename"] as const) {
  const canal = caso === "leave" ? "cerca" : "zona";
  test(`a ${caso} between the inhabitant joining and identifying invalidates a ${canal} line already in transit`, async () => {
    const { inst, conectar, avanzar } = mundo();
    const a = conectar(10);
    await avanzar(3);
    const ia = conectar(0, true), cerebro = cerebroEco();
    const mente = new Mente({ guion: ia.g!, cerebro, topes: new Topes(), ahora: () => instante });
    // Let the server deliver the line before the new connection has received its welcome and shown its ticket.
    assert.ok(a.c.decir(pedido, canal).ok); inst.tick();
    assert.equal(ia.c.nombre, null);
    if (caso === "leave") { a.salir(); conectar(20); }
    else { a.decir("/nombre Otra"); inst.tick(); }
    await avanzar(12);
    assert.ok(ia.c.nombre);
    assert.deepEqual(ia.textos(), [pedido]);
    assert.equal(mente.ocupada, false);
    assert.equal(cerebro.vistas.length, 0, "a stale pre-identification request reached the brain");
  });
}

test("a delayed identity replaces the speaker's temporary name before the opening receipt", async () => {
  const { inst, conectar, avanzar } = mundo();
  const ia = conectar(0, true), cerebro = cerebroEco();
  const mente = new Mente({ guion: ia.g!, cerebro, topes: new Topes(), ahora: () => instante });
  const t = inst.join(10), s = new ClientSession(t);
  t.flush(); await avanzar(3);
  assert.equal(inst.who(s.entity), null);
  assert.ok(s.features.send("chat", "decir", { texto: pedido }).ok);
  await avanzar(1);
  t.send(encodeIdentityRequest(""), true);
  await avanzar(12);
  assert.ok(inst.who(s.entity));
  assert.equal(ia.c.oido[0]?.nombre, `Robot ${s.entity}`);
  assert.equal(mente.ocupada, false);
  assert.equal(cerebro.vistas.length, 0, "a request under the temporary alias reached the brain");
});

test("an unidentified listener that joined after the last live line gets no unrelated invalidations", async () => {
  const { inst, conectar, avanzar } = mundo();
  const a = conectar(10);
  await avanzar(2);
  a.decir("antes"); await avanzar(1);
  const t = inst.join(20), s = new ClientSession(t), avisos: number[] = [];
  s.features.tap((f, e, m) => { if (f === "chat" && e === "nombre") avisos.push(Number(m.quien)); });
  t.flush();
  a.decir("/nombre Otra"); await avanzar(1);
  a.salir(); t.flush();
  assert.deepEqual(avisos, [], "no live line could have reached this listener");
});
