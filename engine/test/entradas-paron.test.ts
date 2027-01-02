// A02-M3B: after a stall that drops ticks, someone who never stops walking gets the input queue back to 1 within 2 s.
import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { Instance, RECUPERA_CADA } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { encodeInput } from "../packages/net/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { BTN_IMPULSO, BTN_JUMP, BTN_RUN, TICK_HZ } from "../packages/sim/src/index.ts";
import { presentado } from "./presentarse.ts";

const world = () => new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, reloj: () => 0, aparicion: { x: 0, z: 0, radio: 2 } });
function walker(inst: Instance) {
  let server: (b: Uint8Array) => void = () => {}, seq = 0;
  const e = inst.connect({ sentBytes: 0, send() {}, onMessage(f: (b: Uint8Array) => void) { server = f; } } as never);
  const conn = inst.conns.find((c) => c.entity === e)!, x0 = inst.sim.tf.cols.x[e];
  return {
    conn,
    send(n = 1, buttons = BTN_RUN): void { for (let i = 0; i < n; i++) server(encodeInput(++seq, 127, 0, buttons)); },
    went: (): number => inst.sim.tf.cols.x[e] - x0,
    y: (): number => inst.sim.tf.cols.y[e],
    imp: (): number => inst.sim.mo.cols.imp[e],
  };
}

test("1: after dropped ticks a walker who never stops is down to 1 queued input within 2 s, whatever the phase", () => {
  for (let phase = 0; phase < RECUPERA_CADA; phase++) for (const burst of [3, 8, 30]) {
    const inst = world(), p = walker(inst);
    for (let t = 0; t < 40 + phase; t++) { p.send(); inst.tick(); }
    inst.trasParon();
    p.send(burst);
    for (let t = 0; t < 2 * TICK_HZ; t++) { inst.tick(); p.send(); }
    inst.tick();
    assert.ok(p.conn.queue.length <= 1, `phase ${phase}, burst ${burst}: queue ${p.conn.queue.length}`);
  }
});

test("2: sending more inputs than a normal player never gets anyone ahead, stalls or not", () => {
  for (const n of [2, 5]) {
    const inst = world(), normal = walker(inst), other = walker(inst);
    for (let t = 0; t < 300; t++) {
      if (t % 30 === 0) inst.trasParon();
      normal.send(); other.send(n);
      inst.tick();
      assert.ok(other.went() <= normal.went(), `${n} a tick, tick ${t}`);
    }
  }
});

test("3: a jump or a dash waiting in the queue happens exactly once while the queue is cut down", () => {
  for (const button of [BTN_JUMP, BTN_IMPULSO]) for (const burst of [8, 30]) for (let i = 0; i < burst; i++) {
    const inst = world(), p = walker(inst);
    p.send(); inst.tick();
    inst.trasParon();
    for (let k = 0; k < burst; k++) p.send(1, k === i ? BTN_RUN | button : BTN_RUN);
    let times = 0, last = 0;
    for (let t = 0; t < 80; t++) {
      inst.tick(); p.send();
      const now = button === BTN_JUMP ? Number(p.y() > 0) : p.imp();
      if (now > last) times++;
      last = now;
    }
    assert.equal(times, 1, `button ${button}, burst ${burst}, input ${i}`);
  }
});

test("4: each correction the page gets is one step at most: 0.3 m running, 0.1 m walking", (t) => {
  for (const [buttons, step] of [[BTN_RUN, 0.3], [0, 0.1]]) {
    const inst = world(), up: Uint8Array[] = [], pulls: number[] = [];
    let server: (b: Uint8Array) => void = () => {};
    const client: ClientSession = new ClientSession({ sentBytes: 0, send: (b: Uint8Array) => up.push(b.slice()), onMessage() {} } as never);
    inst.connect({ sentBytes: 0, send: (b: Uint8Array) => {
      const x = client.predicho().x; client.handle(b.slice(), inst.sim.tick * 50);
      const d = Math.abs(client.predicho().x - x); if (inst.sim.tick > 40 && d > 0.01) pulls.push(d);
    }, onMessage(f: (b: Uint8Array) => void) { server = f; } } as never);
    for (let tick = 0; tick < 200; tick++) {
      client.tick(127, 0, buttons);
      if (tick === 67) inst.trasParon();
      if (tick < 60 || tick >= 67) for (const b of up.splice(0)) server(b);
      inst.tick();
    }
    assert.ok(inst.conns[0].queue.length <= 1 && pulls.length > 0);
    assert.ok(Math.max(...pulls) <= step + 0.01, `${pulls}`);
    t.diagnostic(`buttons ${buttons}: ${pulls.length} corrections, largest ${Math.max(...pulls).toFixed(3)} m`);
  }
});

test("server (real WebSocket): a real stall that drops ticks cuts the queue of someone who is moving", async () => {
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, sampleMs: 100, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    const ws = presentado(new WebSocket(`ws://127.0.0.1:${srv.port}/ws`));
    await new Promise((ok, ko) => { ws.on("open", ok); ws.on("error", ko); });
    const until = async (ok: () => boolean) => { for (let i = 0; i < 200 && !ok(); i++) await sleep(25); return ok(); };
    assert.ok(await until(() => srv.metrics().conectados === 1), "the server let the person in");
    let seq = 0;
    const cut = () => srv.metrics().entradas.descartadas > 0;
    for (let turn = 0; turn < 4 && !cut(); turn++) { // on a busy machine one stall may find the queue already served
      for (let i = 0; i < 8; i++) ws.send(encodeInput(++seq, 127, 0, BTN_RUN)); // they fit the queue: no overflow
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000); // the loop stalls before reading them
      for (let i = 0; i < 60 && !cut(); i++) await sleep(25);
    }
    assert.ok(srv.metrics().ticksDescartados > 0, "the stall dropped ticks");
    assert.ok(cut(), "moving inputs were cut");
    ws.close(1000);
  } finally { await srv.close(); }
});
