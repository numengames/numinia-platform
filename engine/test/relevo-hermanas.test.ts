import { test } from "node:test";
import assert from "node:assert/strict";
import { ClientSession } from "../packages/client/src/index.ts";
import { fxToFloat } from "../packages/core/src/index.ts";
import { defineFeature, RAYO_RATE, serverPart, type ServerApi } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { FUNCIONES_DE_ENLACE, loopbackPair, VOZ_MULAW, VOZ_TOPE } from "../packages/net/src/index.ts";
import { buildBvh, getMotionExtra, MODO_PIE, MODO_VOLANDO, quantizeTriangles, setMesh } from "../packages/sim/src/index.ts";
import gestos from "../features/gestos/server.ts";
import { crearSuelo } from "../features/suelo/server.ts";
import { crearVuelo, NO_SE_VUELA } from "../features/vuelo/server.ts";

const opts = { seed: 42, capacity: 16, k: 16, snapshotEvery: 1, aparicion: { x: 0, z: 0, radio: 1 } };
const probe = defineFeature({ id: "probe", version: 1, describe: "Observe events across a disconnect." });

function connect(inst: Instance, owner: number, enlace?: string[]) {
  const [server, client] = loopbackPair();
  const id = inst.connect(server, owner, undefined, enlace);
  const session = new ClientSession(client);
  client.flush();
  assert.equal(session.entity, id);
  return { id, session, server, client };
}

for (const replace of [false, true]) {
  test(`returns requested in onTick notify the original players in order (replacement: ${replace})`, () => {
    const suelo = { minimo: -5, vuelta: { x: 32, y: 0, z: 7, siempre: true } };
    const requested: boolean[] = [], notified: number[] = [];
    const part = serverPart(probe, (api) => {
      api.onTick((t) => {
        if (t === 1) for (const e of [...api.players()].reverse()) requested.push(api.volverASeguro(e));
      });
      api.onVuelta((v) => notified.push(v.entity));
    });
    const inst = new Instance({ ...opts, suelo, features: [crearSuelo(suelo), part] });
    const first = connect(inst, 1), a = connect(inst, 2), last = connect(inst, 3);
    inst.tick();
    assert.deepEqual(requested, [true, true, true]);
    assert.deepEqual(notified, []);
    if (replace) inst.disconnect(a.id);
    const next = replace ? connect(inst, 4) : a;
    assert.equal(next.id, a.id);
    inst.tick();
    for (const p of [first, next, last]) p.client.flush();
    const { x, z } = next.session.selfPosition(1), welcome = next.session.welcome;
    assert.ok(welcome);
    assert.deepEqual([x, z], replace ? [fxToFloat(welcome.x), fxToFloat(welcome.z)] : [32, 7]);
    const events = (p: typeof a) => p.session.features.log.map((l) => l.event);
    assert.deepEqual(events(next), replace ? [] : ["vuelta"]);
    assert.deepEqual(events(first), ["vuelta"]);
    assert.deepEqual(events(last), ["vuelta"]);
    assert.deepEqual(notified, replace ? [last.id, first.id] : [last.id, a.id, first.id]);
  });
}

const zone = { x: 0, y: 0, z: 0, radio: 5 };
function watchZone(x = 0) {
  const events: [number, string][] = [], leaves: number[] = [];
  const part = serverPart(probe, (api) => {
    api.zona({ ...zone, x });
    api.onZona((e, _z, type) => events.push([e, type]));
    api.onLeave((e) => leaves.push(e));
  });
  return { inst: new Instance({ ...opts, features: [part] }), events, leaves };
}

for (const gap of [false, true]) {
  test(`a zone sees the departing player leave and the replacement enter (tick between: ${gap})`, () => {
    const { inst, events } = watchZone();
    const a = connect(inst, 1);
    inst.tick();
    inst.disconnect(a.id);
    const atDisconnect = events.slice();
    if (gap) inst.tick();
    const b = connect(inst, 2);
    assert.equal(b.id, a.id);
    inst.tick();
    assert.deepEqual(events, [[a.id, "entra"], [a.id, "sale"], [b.id, "entra"]]);
    assert.deepEqual(atDisconnect, [[a.id, "entra"], [a.id, "sale"]]);
  });
}

test("disconnect outside every zone emits no zone event", () => {
  const { inst, events } = watchZone(20);
  const a = connect(inst, 1);
  inst.tick(); inst.disconnect(a.id); inst.tick();
  assert.deepEqual(events, []);
});

test("a link visit exits the zones that saw it even when the feature's leave hook is filtered", () => {
  const { inst, events, leaves } = watchZone();
  const visit = connect(inst, 1, [...FUNCIONES_DE_ENLACE]);
  inst.tick(); inst.disconnect(visit.id);
  assert.deepEqual(events, [[visit.id, "entra"], [visit.id, "sale"]]);
  assert.deepEqual(leaves, []);
});

test("a throwing exit hook cannot block other zones, leave hooks or intent and ray cleanup", () => {
  const log: string[] = [], calls: string[] = [], zones: string[] = [];
  let api!: ServerApi;
  const part = serverPart(probe, (a) => {
    api = a;
    zones.push(api.zona(zone), api.zona({ ...zone, radio: 6 }));
    api.onZona((_e, z, type) => { if (type === "sale" && z === zones[0]) throw new Error("exit failed"); });
    api.onZona((_e, z, type) => { if (type === "sale") calls.push(z); });
    api.onLeave(() => calls.push("leave"));
  });
  const inst = new Instance({ ...opts, features: [part, gestos], log: (line) => log.push(line) });
  const a = connect(inst, 1);
  inst.tick();
  // Use a real floor so a missed ray after reuse would expose an exhausted bucket.
  setMesh(inst.sim, buildBvh(quantizeTriangles(new Float32Array([-5, 0, -5, 5, 0, -5, 0, 0, 5]))));
  const down = { x: 0, y: -1, z: 0 };
  for (let j = 0; j < RAYO_RATE.burst; j++) assert.ok(api.rayo(a.id, down));
  assert.equal(api.rayo(a.id, down), null);
  const burst = gestos.feature.intents!.hacer.rate!.burst;
  for (let j = 0; j < burst; j++) assert.ok(a.session.features.send("gestos", "hacer", { gesto: "saludar" }).ok);
  a.server.flush();
  assert.equal(inst.features.stats.received, burst);
  inst.disconnect(a.id);
  const b = connect(inst, 2);
  assert.equal(b.id, a.id);
  assert.ok(api.rayo(b.id, down));
  assert.ok(b.session.features.send("gestos", "hacer", { gesto: "bailar" }).ok);
  inst.tick(); b.client.flush();
  assert.equal(inst.features.stats.dropped, 0);
  assert.deepEqual(b.session.features.log.map((l) => l.msg.gesto), ["bailar"]);
  assert.equal(calls.at(-1), "leave");
  assert.deepEqual(calls.slice(0, -1).sort(), zones.sort());
  assert.equal(inst.features.stats.errors, 1);
  assert.match(log.join("\n"), /probe.*en onZona: exit failed/);
});

for (const near of [true, false]) {
  test(`with a full voice cap a reused id competes like a fresh one on the first frame (near: ${near})`, () => {
    function firstFrame(replace: boolean) {
      const inst = new Instance(opts), heard: number[] = [];
      function at(owner: number, x: number) {
        const p = connect(inst, owner);
        assert.ok(inst.ordenar(p.id, { poner: { x, y: 0, z: 0 } }));
        return p;
      }
      const listener = at(0, 0);
      listener.session.onVoice = (v) => heard.push(v.entidad);
      function speak(p: typeof listener) {
        heard.length = 0;
        assert.ok(p.session.sendVoice(VOZ_MULAW, new Uint8Array(10)));
        p.server.flush(); listener.client.flush();
        return heard.includes(p.id);
      }
      const group = Array.from({ length: VOZ_TOPE }, (_, j) => at(j + 1, j + 1));
      const far = VOZ_TOPE + 1, close = 0.5;
      const a = replace ? at(20, near ? far : close) : null;
      inst.tick(); listener.client.flush();
      for (const p of group) assert.ok(speak(p));
      if (a) {
        assert.equal(speak(a), !near);
        inst.disconnect(a.id);
      }
      const b = at(21, near ? close : far);
      if (a) assert.equal(b.id, a.id);
      assert.ok(!inst.conns[0].visible?.includes(b.id));
      inst.tick(); listener.client.flush();
      assert.ok(inst.conns[0].visible?.includes(b.id));
      return speak(b);
    }
    const fresh = firstFrame(false);
    assert.equal(fresh, near);
    assert.equal(firstFrame(true), fresh);
  });
}

test("a flight grant lasts while connected until explicitly revoked", () => {
  const inst = new Instance({ ...opts, vuelo: "nadie" });
  const a = connect(inst, 1);
  inst.concederVuelo(a.id);
  inst.tick();
  assert.equal(inst.puedeVolar(a.id), true);
  assert.ok(inst.ordenar(a.id, { volar: true }));
  inst.tick();
  assert.equal(getMotionExtra(inst.sim, a.id).modo, MODO_VOLANDO);
  inst.concederVuelo(a.id, false);
  assert.ok(inst.ordenar(a.id, { volar: false }));
  inst.tick();
  assert.equal(inst.puedeVolar(a.id), false);
  assert.equal(inst.ordenar(a.id, { volar: true }), false);
});

test("a replacement cannot fly on its predecessor's grant in a world set to nadie", () => {
  const inst = new Instance({ ...opts, vuelo: "nadie", features: [crearVuelo()] });
  const a = connect(inst, 1);
  inst.concederVuelo(a.id);
  assert.equal(inst.puedeVolar(a.id), true);
  inst.disconnect(a.id);
  const b = connect(inst, 2);
  assert.equal(b.id, a.id);
  const allowed = inst.puedeVolar(b.id);
  assert.ok(b.session.features.send("vuelo", "volar", { activa: true }).ok);
  inst.tick(); inst.tick(); b.client.flush(); // Dispatch the intent and apply any order it produced.
  const events = b.session.features.log.map((l) => [l.event, l.event === "permiso" ? l.msg.puede : l.msg.motivo]);
  assert.deepEqual({ allowed, mode: getMotionExtra(inst.sim, b.id).modo, events },
    { allowed: false, mode: MODO_PIE, events: [["permiso", false], ["rechazado", NO_SE_VUELA]] });
});
