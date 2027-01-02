import { test } from "node:test";
import assert from "node:assert/strict";
import { fxToFloat } from "../packages/core/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import gestos from "../features/gestos/server.ts";
import { crearSuelo } from "../features/suelo/server.ts";

const opts = { seed: 42, capacity: 8, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 } };

function conectar(inst: Instance, owner: number, enlace?: string[]) {
  const [server, client] = loopbackPair();
  const id = inst.connect(server, owner, undefined, enlace);
  const sesion = new ClientSession(client);
  client.flush();
  assert.equal(sesion.entity, id);
  assert.ok(sesion.welcome);
  const inicio = [fxToFloat(sesion.welcome.x), fxToFloat(sesion.welcome.z)];
  return { id, sesion, server, client, inicio };
}

test("suelo.volver received before disconnect only moves and notifies the original requester", () => {
  const suelo = { minimo: -5, vuelta: { x: 32, y: 0, z: 7, siempre: true } };
  function vuelta(relevo: boolean) {
    const inst = new Instance({ ...opts, suelo, features: [crearSuelo(suelo)] });
    const a = conectar(inst, 10);
    inst.tick(); inst.tick(); a.client.flush();
    assert.ok(a.sesion.features.send("suelo", "volver", {}).ok);
    a.server.flush(); // Receive the intent without advancing to dispatch.
    assert.equal(inst.features.stats.received, 1);
    assert.equal(inst.features.stats.dropped, 0);
    if (relevo) inst.disconnect(a.id);
    const p = relevo ? conectar(inst, 20) : a;
    assert.equal(p.id, a.id);
    inst.tick(); inst.tick(); p.client.flush();
    assert.equal(p.sesion.stats.lastServerTick, 4);
    const { x, z } = p.sesion.selfPosition(1);
    const aviso = p.sesion.features.log.some((l) => l.event === "vuelta" && l.msg.motivo === "pedido");
    return { inicio: p.inicio, fin: { posicion: [x, z], aviso } };
  }
  assert.deepEqual(vuelta(false).fin, { posicion: [32, 7], aviso: true });
  const b = vuelta(true);
  assert.deepEqual(b.fin, { posicion: b.inicio, aviso: false });
});

test("a departing link visit loses all pending gestures without reordering other players' intents", () => {
  function recibidos(relevo: boolean) {
    const inst = new Instance({ ...opts, features: [gestos] });
    const a = conectar(inst, 10), b = conectar(inst, 20), visita = conectar(inst, 30, ["gestos"]);
    function hacer(p: typeof a, gesto: string) {
      assert.ok(p.sesion.features.send("gestos", "hacer", { gesto }).ok);
      p.server.flush();
    }
    hacer(a, "saludar");
    if (relevo) hacer(visita, "bailar");
    hacer(b, "bailar");
    if (relevo) hacer(visita, "saludar");
    hacer(a, "parar");
    assert.equal(inst.features.stats.received, relevo ? 5 : 3);
    assert.equal(inst.features.stats.dropped, 0);
    if (relevo) {
      inst.disconnect(visita.id);
      assert.equal(conectar(inst, 40).id, visita.id);
    }
    inst.tick(); a.client.flush();
    return a.sesion.features.log.map((l) => l.msg);
  }
  const control = recibidos(false);
  assert.equal(control.length, 3);
  assert.deepEqual(recibidos(true), control);
});

test("with K=1 a replacement for an unselected neighbour starts with the same priority as a fresh id", () => {
  function escena(relevo: boolean) {
    const inst = new Instance({ ...opts, k: 1, snapshotEvery: 1 });
    function situar(owner: number, x: number) {
      const p = conectar(inst, owner);
      assert.ok(inst.ordenar(p.id, { poner: { x, y: 0, z: 0 } }));
      return p;
    }
    const a = situar(10, 0), b = situar(20, 1);
    const anterior = relevo ? situar(30, 2) : null;
    const observador = inst.conns.find((c) => c.entity === a.id);
    assert.ok(observador);
    inst.tick(); a.client.flush();
    assert.deepEqual(observador.visible, [b.id]);
    if (anterior) {
      assert.ok(observador.viewer.priority[anterior.id] > 0);
      inst.disconnect(anterior.id);
    }
    const nuevo = situar(40, 2);
    if (anterior) assert.equal(nuevo.id, anterior.id);
    const credito = observador.viewer.priority[nuevo.id];
    inst.tick(); a.client.flush();
    assert.equal(a.sesion.stats.lastServerTick, 2);
    if (!relevo) assert.deepEqual(observador.visible, [b.id]);
    return { credito, visible: observador.visible };
  }
  const control = escena(false);
  assert.equal(control.credito, 0);
  assert.deepEqual(escena(true), control);
});

for (const relevo of [false, true]) {
  test(`messages delivered after heartbeat expiry are ignored (replacement: ${relevo})`, () => {
    let ahora = 0;
    const inst = new Instance({ ...opts, features: [gestos], reloj: () => ahora });
    const a = conectar(inst, 10), otro = conectar(inst, 20);
    a.sesion.latido(); a.server.flush();
    assert.ok(a.sesion.features.send("gestos", "hacer", { gesto: "bailar" }).ok);
    a.sesion.ping(); // Both messages are still in the transport, not in the instance.
    ahora = 300;
    assert.deepEqual(inst.expirarSilencio(100), [a.id]);
    const b = relevo ? conectar(inst, 30) : null;
    if (b) assert.equal(b.id, a.id);

    assert.ok(otro.sesion.features.send("gestos", "hacer", { gesto: "saludar" }).ok);
    otro.server.flush();
    a.server.flush(); a.client.flush();
    if (b) {
      assert.ok(b.sesion.features.send("gestos", "hacer", { gesto: "parar" }).ok);
      b.server.flush();
    }
    const recibidas = inst.features.stats.received;
    inst.tick(); otro.client.flush();
    const vistos = otro.sesion.features.log.map((l) => [l.msg.quien, l.msg.gesto]);
    const esperados = [[otro.id, "saludar"]];
    if (b) esperados.push([b.id, "parar"]);
    assert.deepEqual({ recibidas, vistos, pong: a.sesion.stats.rttMs >= 0 },
      { recibidas: esperados.length, vistos: esperados, pong: false });
  });
}

test("a live transport can deliver a buffered ping while registering the listener", () => {
  const inst = new Instance(opts);
  const [server, client] = loopbackPair();
  const sesion = new ClientSession(client);
  sesion.ping();
  const listen = server.onMessage.bind(server);
  server.onMessage = (cb) => { listen(cb); server.flush(); };
  const id = inst.connect(server, 10);
  client.flush();
  assert.equal(sesion.entity, id);
  assert.ok(sesion.stats.rttMs >= 0);
});
