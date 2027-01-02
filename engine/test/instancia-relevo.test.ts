import { test } from "node:test";
import assert from "node:assert/strict";
import { fxToFloat } from "../packages/core/src/index.ts";
import { Instance, ORDENES_TICK_MAX, SNAPSHOT_BUFFER_MAX } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { loopbackPair, MSG } from "../packages/net/src/index.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";
import { crearSuelo } from "../features/suelo/server.ts";
import sueloClient from "../features/suelo/client.ts";

const opts = { seed: 42, capacity: 8, k: 50, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 } };

function conectar(inst: Instance, owner: number, opciones: ConstructorParameters<typeof ClientSession>[1] = {}) {
  const [server, client] = loopbackPair();
  const id = inst.connect(server, owner);
  const sesion = new ClientSession(client, opciones);
  client.flush();
  assert.equal(sesion.entity, id);
  assert.ok(sesion.welcome);
  const inicio = [fxToFloat(sesion.welcome.x), fxToFloat(sesion.welcome.z)];
  const posicion = () => { const { x, z } = sesion.selfPosition(1); return [x, z]; };
  const conn = inst.conns.find((c) => c.entity === id);
  assert.ok(conn);
  return { id, sesion, server, client, conn, inicio, posicion };
}

function hasta(inst: Instance, tick: number, ...gente: ReturnType<typeof conectar>[]) {
  while (inst.sim.tick < tick) {
    inst.tick();
    for (const p of gente) p.client.flush();
  }
}

test("suelo.volver moves the requester, never the next connection to reuse its entity", () => {
  const suelo = { minimo: -5, vuelta: { x: 32, y: 0, z: 7, siempre: true } };
  function vuelta(pedir: boolean, relevo: boolean) {
    const inst = new Instance({ ...opts, suelo, features: [crearSuelo(suelo)] });
    const a = conectar(inst, 10, { features: [sueloClient] });
    hasta(inst, 2, a);
    if (pedir) assert.ok(a.sesion.features.send("suelo", "volver", {}).ok);
    hasta(inst, 3, a); // the feature accepted it after the step; the order waits for tick 4
    if (pedir) assert.ok(a.sesion.features.log.some((l) => l.event === "vuelta" && l.msg.motivo === "pedido"));
    if (relevo) inst.disconnect(a.id);
    const p = relevo ? conectar(inst, 20, { features: [sueloClient] }) : a;
    assert.equal(p.id, a.id);
    hasta(inst, 4, p);
    assert.equal(p.sesion.stats.lastServerTick, 4);
    assert.equal(p.conn.ack, 0);
    assert.deepEqual(p.posicion(), [fxToFloat(inst.sim.tf.cols.x[p.id]), fxToFloat(inst.sim.tf.cols.z[p.id])]);
    return p;
  }
  const control = vuelta(false, true);
  assert.deepEqual(control.posicion(), control.inicio);
  assert.deepEqual(vuelta(true, false).posicion(), [32, 7]);
  const b = vuelta(true, true);
  assert.deepEqual(b.inicio, control.inicio);
  assert.deepEqual(b.posicion(), b.inicio);
});

test("disconnect drops whole orders on both sides of the tick cap and keeps the others in order", () => {
  const inst = new Instance({ ...opts, snapshotEvery: 1 });
  const a = conectar(inst, 10), otro = conectar(inst, 30);
  const poner = (id: number, x: number) => assert.ok(inst.ordenar(id, { poner: { x, y: 0, z: -x } }));
  poner(a.id, 31);
  for (let i = 1; i <= ORDENES_TICK_MAX; i++) poner(otro.id, i);
  assert.ok(inst.ordenar(a.id, { sentar: { x: 8, y: 1, z: 9 } }));
  poner(otro.id, -7);
  inst.disconnect(a.id);
  const b = conectar(inst, 20);
  assert.equal(b.id, a.id);
  hasta(inst, 1, b, otro);
  assert.deepEqual(otro.posicion(), [ORDENES_TICK_MAX, -ORDENES_TICK_MAX]);
  assert.deepEqual(b.posicion(), b.inicio);
  hasta(inst, 2, b, otro);
  assert.deepEqual(otro.posicion(), [-7, 7]);
  assert.deepEqual(b.posicion(), b.inicio);
});

function vecinos(pendiente: number) {
  const reloj = (): number => inst.sim.tick * 50;
  const inst = new Instance({ ...opts, features: [chatServer], reloj });
  const { part, chat } = crearCliente(reloj);
  const a = conectar(inst, 10, { features: [part] });
  hasta(inst, 2, a);
  assert.deepEqual(a.conn.visible, []);
  a.server.buffered = () => pendiente;
  const b = conectar(inst, 20, { features: [crearCliente(reloj).part] });
  // A selected neighbour ends up back at zero: comparing the array before and after would miss the work.
  let escrituras = 0;
  a.conn.viewer.priority = new Proxy(a.conn.viewer.priority, {
    get: (t, k) => Reflect.get(t, k, t),
    set(t, k, v) { escrituras++; return Reflect.set(t, k, v, t); },
  });
  a.sesion.ping();
  hasta(inst, 30, a, b);
  assert.ok(a.sesion.stats.rttMs >= 0, "the reliable pong still arrives");
  assert.equal(b.sesion.stats.lastServerTick, 30);
  assert.equal(b.sesion.stats.snapshots, 14);
  assert.equal(b.conn.saltados, 0);
  return { inst, a, b, chat, escrituras };
}

test("skipping a snapshot spends no priority and gives chat no new neighbour until the next send", () => {
  const { inst, a, b, chat, escrituras } = vecinos(SNAPSHOT_BUFFER_MAX + 1);
  assert.equal(inst.snapshotsSaltados, 14);
  assert.equal(a.conn.saltados, 14);
  assert.equal(a.sesion.stats.lastServerTick, 2);
  assert.equal(a.sesion.stats.visible, 0);
  assert.deepEqual({ visibles: a.conn.visible, nombres: [...chat.nombres], escrituras }, { visibles: [], nombres: [], escrituras: 0 });

  a.server.buffered = () => 0;
  const send = a.server.send.bind(a.server);
  a.server.send = (bytes, reliable) => {
    if (bytes[0] === MSG.SNAPSHOT) assert.deepEqual(a.conn.visible, [], "publish only after handing off the snapshot");
    send(bytes, reliable);
  };
  hasta(inst, 32, a, b);
  a.server.send = send;
  assert.equal(a.sesion.stats.lastServerTick, 32);
  assert.deepEqual(a.sesion.remotePositions().map((p) => p.id), [b.id]);
  assert.deepEqual(a.conn.visible, [b.id]);
  assert.equal(chat.nombres.size, 0);
  hasta(inst, 40, a, b);
  assert.equal(chat.nombres.get(b.id), `Robot ${b.id}`);
  assert.equal(inst.snapshotsSaltados, 14);
});

test("at the buffer cap snapshots and names arrive; a later stall preserves the last nonempty list", () => {
  const { inst, a, b, chat, escrituras } = vecinos(SNAPSHOT_BUFFER_MAX);
  assert.equal(inst.snapshotsSaltados, 0);
  assert.ok(escrituras > 0);
  assert.equal(a.sesion.stats.lastServerTick, 30);
  assert.deepEqual(a.conn.visible, [b.id]);
  assert.equal(chat.nombres.get(b.id), `Robot ${b.id}`);
  a.server.buffered = () => SNAPSHOT_BUFFER_MAX + 1;
  const c = conectar(inst, 30, { features: [crearCliente().part] });
  hasta(inst, 32, a, b, c);
  assert.equal(a.sesion.stats.lastServerTick, 30);
  assert.deepEqual(a.conn.visible, [b.id]);
  assert.deepEqual(b.conn.visible, [a.id, c.id]);
});

test("disconnect removes a departing neighbour from stalled observers' lists until the replacement's first snapshot", async () => {
  const { signer } = await import("../packages/server/src/secret.ts");
  const { crearRoles } = await import("../packages/server/src/roles-mundo.ts");
  const { rngNext } = await import("../packages/core/src/index.ts");
  const { crearObjetos } = await import("../features/objetos/server.ts");
  const { default: gestos } = await import("../features/gestos/server.ts");
  const ahora = () => Date.parse("2000-01-01T00:00:00Z"), reloj = (): number => inst.sim.tick * 50;
  const semilla = new Uint32Array([3]);
  const roles = crearRoles({ construir: true, ahora, log: () => {} });
  const inst = new Instance({
    ...opts, seed: 3, capacity: 16, k: 8, reloj, now: ahora, random: () => rngNext(semilla) / 2 ** 32,
    identitySign: signer("s".repeat(32)), features: [chatServer, gestos, crearObjetos(), roles.part],
    puede: (_w, accion) => accion === "construir", log: () => {},
  });
  const identity = { load: () => null, save: () => {} };
  const { part, chat } = crearCliente(reloj);
  const a = conectar(inst, 10, { identity, features: [part] });
  const b = conectar(inst, 20, { identity, features: [crearCliente(reloj).part] });
  hasta(inst, 12, a, b);
  assert.ok(b.sesion.features.send("chat", "decir", { texto: "/nombre Antes" }).ok);
  hasta(inst, 40, a, b);
  assert.equal(chat.nombres.get(b.id), "Antes");
  assert.ok(b.sesion.who);
  const foto = a.sesion.stats.lastServerTick;
  assert.equal(foto, 40);

  a.server.buffered = () => SNAPSHOT_BUFFER_MAX + 1;
  inst.disconnect(b.id);
  const c = conectar(inst, 30, { identity, features: [crearCliente(reloj).part] });
  assert.equal(c.id, b.id);
  hasta(inst, 44, a, c);
  assert.ok(c.sesion.who);
  assert.notEqual(c.sesion.who.id, b.sesion.who.id);
  assert.equal(chat.nombres.has(c.id), false);
  assert.ok(c.sesion.features.send("chat", "decir", { texto: "/nombre Despues" }).ok);
  hasta(inst, 68, a, c);
  assert.equal(inst.snapshotsSaltados, 14);
  assert.equal(a.sesion.stats.lastServerTick, foto);
  assert.equal(chat.nombres.has(c.id), false, `name before the first snapshot: ${chat.nombres.get(c.id)}`);
  assert.ok(!a.conn.visible?.includes(c.id));

  a.server.buffered = () => 0;
  hasta(inst, 82, a, c);
  assert.equal(chat.nombres.get(c.id), "Despues");
  assert.ok(a.sesion.stats.lastServerTick > 68);
});
