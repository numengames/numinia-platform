// A02-M3C: after a stall that drops ticks, someone who never stops flying also gets the input queue back to 1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fxToFloat } from "../packages/core/src/index.ts";
import { Instance, RECUPERA_CADA } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { encodeInput } from "../packages/net/src/index.ts";
import { getMotionExtra, BTN_BAJAR, BTN_JUMP, BTN_RUN, MODO_PIE, MODO_VOLANDO, TICK_HZ } from "../packages/sim/src/index.ts";

const world = () => new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, reloj: () => 0, vuelo: "todos", aparicion: { x: 0, z: 0, radio: 2 } });
function flyer(inst: Instance) {
  let server: (b: Uint8Array) => void = () => {}, seq = 0;
  const e = inst.connect({ sentBytes: 0, send() {}, onMessage(f: (b: Uint8Array) => void) { server = f; } } as never);
  const conn = inst.conns.find((c) => c.entity === e)!, x0 = inst.sim.tf.cols.x[e];
  assert.ok(inst.ordenar(e, { volar: true }));
  return {
    e, conn,
    send(n = 1, buttons = BTN_RUN, mx = 127): void { for (let i = 0; i < n; i++) server(encodeInput(++seq, mx, 0, buttons)); },
    went: (): number => fxToFloat(inst.sim.tf.cols.x[e] - x0),
    y: (): number => fxToFloat(inst.sim.tf.cols.y[e]),
    mode: (): number => getMotionExtra(inst.sim, e).modo,
  };
}

test("1: after dropped ticks someone who never stops flying is down to 1 queued input within 3 s, whatever the phase", () => {
  for (let phase = 0; phase < RECUPERA_CADA; phase++) for (const burst of [3, 8, 30]) for (const buttons of [0, BTN_RUN, BTN_RUN | BTN_JUMP]) {
    const inst = world(), p = flyer(inst);
    for (let t = 0; t < 40 + phase; t++) { p.send(1, buttons); inst.tick(); }
    inst.trasParon();
    p.send(burst, buttons);
    for (let t = 0; t < 3 * TICK_HZ; t++) { inst.tick(); p.send(1, buttons); }
    inst.tick();
    assert.equal(p.mode(), MODO_VOLANDO);
    assert.ok(p.conn.queue.length <= 1, `phase ${phase}, burst ${burst}, buttons ${buttons}: queue ${p.conn.queue.length}`);
  }
});

test("2: sending 2 or 5 inputs a tick never gets a flyer further or higher than flying with no stall", () => {
  for (const n of [1, 2, 5]) {
    const calm = world(), stalled = world(), a = flyer(calm), b = flyer(stalled);
    for (let t = 0; t < 200; t++) {
      if (t % 30 === 0) stalled.trasParon();
      a.send(1, BTN_RUN | BTN_JUMP); b.send(n, BTN_RUN | BTN_JUMP);
      calm.tick(); stalled.tick();
      assert.ok(b.went() <= a.went() && b.y() <= a.y(), `${n} a tick, tick ${t}: ${b.went()} > ${a.went()} or ${b.y()} > ${a.y()}`);
    }
  }
});

test("3: each correction the page gets is one flight step at most", (t) => {
  // walking pace / running pace, and running while climbing: the step is the diagonal of both
  for (const [buttons, step] of [[0, 0.5], [BTN_RUN, 1.5], [BTN_RUN | BTN_JUMP, Math.hypot(1.5, 0.9)]]) {
    const inst = world(), up: Uint8Array[] = [], pulls: number[] = [];
    let server: (b: Uint8Array) => void = () => {};
    const client: ClientSession = new ClientSession({ sentBytes: 0, send: (b: Uint8Array) => up.push(b.slice()), onMessage() {} } as never);
    const e = inst.connect({ sentBytes: 0, send: (b: Uint8Array) => {
      const a = client.predicho(); client.handle(b.slice(), inst.sim.tick * 50);
      const z = client.predicho(), d = Math.hypot(z.x - a.x, z.y - a.y, z.z - a.z); if (inst.sim.tick > 40 && d > 0.01) pulls.push(d);
    }, onMessage(f: (b: Uint8Array) => void) { server = f; } } as never);
    assert.ok(inst.ordenar(e, { volar: true }));
    for (let tick = 0; tick < 200; tick++) {
      client.tick(127, 0, buttons);
      if (tick === 67) inst.trasParon();
      if (tick < 60 || tick >= 67) for (const b of up.splice(0)) server(b);
      inst.tick();
    }
    assert.ok(client.volando() && inst.conns[0].queue.length <= 1 && pulls.length > 0);
    assert.ok(Math.max(...pulls) <= step + 0.01, `${pulls}`);
    t.diagnostic(`buttons ${buttons}: ${pulls.length} corrections, largest ${Math.max(...pulls).toFixed(3)} m`);
  }
});

test("4: a climb, a descent, a take-off and a landing during the recovery are not lost", () => {
  // one single input that climbs or descends, anywhere in the backlog, still moves the body; also among held climbs
  for (const [rest, one] of [[BTN_RUN, BTN_RUN | BTN_JUMP], [BTN_RUN, BTN_RUN | BTN_BAJAR], [BTN_RUN | BTN_JUMP, BTN_RUN | BTN_BAJAR]]) {
    for (const burst of [8, 30]) for (let i = 0; i < burst; i++) {
      const inst = world(), p = flyer(inst);
      for (let t = 0; t < 10; t++) { p.send(1, BTN_RUN | BTN_JUMP); inst.tick(); } // off the floor
      inst.trasParon();
      for (let k = 0; k < burst; k++) p.send(1, k === i ? one : rest);
      let up = 0, down = 0, y = p.y();
      for (let t = 0; t < 80; t++) {
        inst.tick(); p.send(1, rest);
        if (p.y() > y) up++; else if (p.y() < y) down++;
        y = p.y();
      }
      if (one & BTN_BAJAR) assert.ok(rest & BTN_JUMP ? up < 80 : down > 0, `descent lost: burst ${burst}, input ${i}`);
      else assert.ok(up > 0, `climb lost: burst ${burst}, input ${i}`);
    }
  }
  const inst = world(), p = flyer(inst);
  inst.ordenar(p.e, { volar: false });
  for (let t = 0; t < 10; t++) { p.send(); inst.tick(); }
  inst.trasParon(); p.send(8);
  assert.ok(inst.ordenar(p.e, { volar: true }));
  for (let t = 0; t < 10; t++) { inst.tick(); p.send(1, BTN_RUN | BTN_JUMP); }
  assert.ok(p.mode() === MODO_VOLANDO && p.y() > 0, "took off");
  inst.trasParon(); p.send(8);
  assert.ok(inst.ordenar(p.e, { volar: false }));
  for (let t = 0; t < 3 * TICK_HZ; t++) { inst.tick(); p.send(); }
  assert.ok(p.mode() === MODO_PIE && p.y() === 0, `landed: mode ${p.mode()}, y ${p.y()}`);
});
