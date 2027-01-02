// A03-M1: after a cut the input queue drains back to 1 at the player's first pause, by throwing away inputs that do nothing: never two
// applied in a tick, so nobody gains anything, and never a moving one for being late, so a runner is not pulled back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ATRASO_QUIETAS_TICKS, Instance, MAX_QUEUE } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { encodeInput } from "../packages/net/src/index.ts";
import { BTN_IMPULSO, BTN_JUMP, BTN_RUN, IMPULSO_ENFRIA_TICKS } from "../packages/sim/src/index.ts";

/** Someone on a hand-held link; `send(n)` delivers n inputs (running east) before the next tick. */
function walker(inst: Instance) {
  let server: (b: Uint8Array) => void = () => {}, seq = 0;
  const e = inst.connect({ sentBytes: 0, send() {}, onMessage(f: (b: Uint8Array) => void) { server = f; } } as never);
  const conn = inst.conns.find((c) => c.entity === e)!, x0 = inst.sim.tf.cols.x[e];
  return {
    conn,
    send(n = 1, mx = 127, buttons = BTN_RUN): void { for (let i = 0; i < n; i++) server(encodeInput(++seq, mx, 0, buttons)); },
    went: (): number => inst.sim.tf.cols.x[e] - x0,
    y: (): number => inst.sim.tf.cols.y[e],
    imp: (): number => inst.sim.mo.cols.imp[e],
  };
}
const world = () => new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, reloj: () => 0, aparicion: { x: 0, z: 0, radio: 2 } });
type Plan = (t: number) => [n: number, mx: number];

/** `plan(t)` = what the second walker delivers at tick t; the first sends one a tick, standing while `t < start`. The most it was ever ahead. */
function race(ticks: number, plan: Plan, start = 0): number {
  const inst = world(), normal = walker(inst), other = walker(inst);
  let ahead = 0;
  for (let t = 0; t < ticks; t++) {
    normal.send(1, t < start ? 0 : 127);
    other.send(...plan(t));
    const before = other.conn.queue.length, lost = other.conn.dropped;
    inst.tick();
    assert.ok(before - other.conn.queue.length - (other.conn.dropped - lost) <= 1, `tick ${t}: two inputs applied`);
    ahead = Math.max(ahead, other.went() - normal.went());
  }
  return ahead;
}

for (const cut of [2, 4, 8, 20]) test(`cut of ${cut} ticks: the backlog stays while moving and goes at the first pause`, () => {
  const inst = world(), p = walker(inst), back = 40 + cut, pause = 200, kept = Math.min(cut, MAX_QUEUE - 1);
  let overflow = 0, drained = -1;
  for (let t = 0; t < 300; t++) {
    const mx = t >= pause && t < pause + 20 ? 0 : 127;
    if (t < 40 || t >= back) p.send(t === back ? cut + 1 : 1, mx);
    inst.tick();
    if (t === back) overflow = p.conn.dropped; // only what did not fit in the queue
    if (t >= back && t < pause) assert.deepEqual([p.conn.queue.length, p.conn.dropped], [kept, overflow], `tick ${t}, moving`);
    if (t >= pause && drained < 0 && p.conn.queue.length <= 1) drained = t - pause;
    if (drained >= 0) assert.ok(p.conn.queue.length <= 1, `tick ${t}: queue ${p.conn.queue.length}`);
  }
  assert.equal(overflow, Math.max(0, cut + 1 - MAX_QUEUE));
  assert.ok(drained >= 0 && drained < MAX_QUEUE, `drained ${drained} ticks into the pause`);
});

test("never stopping, to keep a backlog on purpose: never ahead, never more than the cap, never more waiting than a plain queue", () => {
  for (const [silent, period] of [[0, 1], [2, 4], [7, 8], [8, 200], [20, 40], [100, 120]] as const) {
    const plan: Plan = (t) => [t % period < silent ? 0 : t % period === silent ? silent + 1 : 1, 127];
    assert.equal(race(600, plan), 0, `${silent}/${period}`);
    const inst = world(), p = walker(inst);
    let plain = 0; // first in, first out, MAX_QUEUE at most, one a tick
    for (let t = 0; t < 600; t++) {
      const [n, mx] = plan(t);
      p.send(n, mx);
      plain = Math.max(0, Math.min(plain + n, MAX_QUEUE) - 1);
      inst.tick();
      assert.equal(p.conn.queue.length, plain, `${silent}/${period}, tick ${t}`);
    }
  }
});

test("the review's case: silent while standing, then twice as fast at the start signal, is never ahead (was 2.10 m)", () => {
  assert.equal(race(120, (t) => (t < 33 ? [1, 0] : t < 40 ? [0, 0] : t < 50 ? [2, 127] : [1, 127]), 40), 0);
});

test("silent while walking, cuts provoked on purpose, bursts and two a tick: never ahead", () => {
  assert.equal(race(400, () => [2, 127]), 0);
  for (const [silent, period] of [[1, 2], [2, 4], [7, 8], [7, 20], [20, 40], [100, 120]] as const) {
    assert.equal(race(400, (t) => [t % period < silent ? 0 : 2, 127]), 0, `${silent}/${period}`);
  }
  assert.equal(race(400, (t) => [t % 30 === 29 ? 100 : 0, 127]), 0);
  let r = 7;
  const random = (n: number): number => { r = (r * 75 + 74) % 65537; return r % n; };
  for (let k = 0; k < 50; k++) assert.equal(race(200, (t) => [random(3) === 0 ? random(12) : 0, t % 40 < 30 ? 127 : 0]), 0, `plan ${k}`);
});

test("a second dash never comes sooner than the cooldown", () => {
  for (const silent of [0, 7, 20]) {
    const inst = world(), p = walker(inst), dashes: number[] = [];
    let last = 0;
    for (let t = 0; t < 200; t++) {
      p.send(t % 40 < silent ? 0 : 2, 127, BTN_IMPULSO);
      inst.tick();
      if (p.imp() > last) dashes.push(t);
      last = p.imp();
    }
    assert.ok(dashes.length > 1);
    for (let i = 1; i < dashes.length; i++) assert.ok(dashes[i] - dashes[i - 1] >= IMPULSO_ENFRIA_TICKS, `silent ${silent}: ${dashes}`);
  }
});

test("late by up to one tick, as irregularly as it likes: nothing is thrown away", () => {
  for (const late of [(t: number) => t % 2, (t: number) => (t % 7 === 3 ? 1 : 0), (t: number) => (((t * 75 + 74) % 65537) >> 3) % 2]) {
    const inst = world(), p = walker(inst);
    let sent = 0;
    for (let t = 0; t < 600; t++) {
      while (sent <= t && sent + late(sent) <= t) { p.send(); sent++; }
      inst.tick();
    }
    assert.equal(p.conn.dropped, 0);
  }
});

test("a short bunch (three at once, then nothing for two ticks) drains by itself and costs nothing", () => {
  const inst = world(), p = walker(inst);
  for (let t = 0; t < 600; t++) { p.send(t % 30 === 10 ? 3 : t % 30 === 11 || t % 30 === 12 ? 0 : 1); inst.tick(); }
  assert.equal(p.conn.dropped, 0);
});

/** A jump (or dash) pressed in the i-th input of a burst happens exactly once, whether that input is applied or thrown away. */
for (const [name, button] of [["jump", BTN_JUMP], ["dash", BTN_IMPULSO]] as const) test(`a ${name} inside the backlog happens exactly once`, () => {
  for (const burst of [8, 30]) for (let i = 0; i < burst; i++) {
    const inst = world(), p = walker(inst);
    p.send(); inst.tick();
    for (let k = 0; k < burst; k++) p.send(1, 127, k === i ? button : 0);
    let times = 0, last = 0;
    for (let t = 0; t < 80; t++) {
      inst.tick(); p.send(1, 127, 0);
      const now = button === BTN_JUMP ? Number(p.y() > 0) : p.imp();
      if (now > last) times++;
      last = now;
    }
    assert.equal(times, 1, `burst ${burst}, input ${i}`);
  }
});

/** A stable backlog of `n` inputs on top of the one in flight: a first tick without inputs, then a burst, then one a tick. */
function backlog(inputs: [mx: number, buttons: number][]) {
  const inst = world(), p = walker(inst);
  p.send(); inst.tick();
  for (const [mx, buttons] of inputs) p.send(1, mx, buttons);
  return { inst, p };
}

test("an input that neither moves nor does anything goes after a short stable backlog; a moving one is never thrown for being late", () => {
  for (const [mx, at] of [[0, ATRASO_QUIETAS_TICKS], [127, -1]]) {
    const { inst, p } = backlog(Array.from({ length: 4 }, () => [mx, 0]));
    let first = -1;
    for (let t = 0; t < 600; t++) {
      inst.tick();
      if (first < 0 && p.conn.dropped) first = t;
      p.send(1, mx, 0);
    }
    assert.equal(first, at, `stick ${mx}`);
  }
});

test("at the first pause a stable backlog goes one input a tick, never at once", () => {
  const { inst, p } = backlog(Array.from({ length: 7 }, () => [127, 0]));
  const ticks: number[] = [];
  for (let t = 0; t < 120; t++) {
    const lost = p.conn.dropped;
    p.send(1, t < 40 ? 127 : 0, 0); inst.tick();
    assert.ok(p.conn.dropped - lost <= 1, `tick ${t}`);
    if (p.conn.dropped > lost) ticks.push(t);
  }
  assert.ok(ticks[0] >= 40 && p.conn.queue.length <= 1, `${ticks}, queue ${p.conn.queue.length}`);
});

/** The review's networks: latency in ticks for the input sent at tick t, delivered in order. */
const NETS: Record<string, (t: number, r: () => number) => number> = {
  "0-150 ms wave, 1 s": (t) => 1.5 - 1.5 * Math.cos((Math.PI * t) / 10),
  "0-150 ms wave, 3 s": (t) => 1.5 - 1.5 * Math.cos((Math.PI * t) / 30),
  "0 or 150 ms, every 1 s": (t) => (Math.floor(t / 20) % 2) * 3,
  "random 0-150 ms": (_t, r) => 3 * r(),
  "two by two": (t) => (t % 2 ? 0 : 1),
  "two by two, +100 ms": (t) => (t % 2 ? 2 : 3),
};
for (const [name, late] of Object.entries(NETS)) test(`${name}: a runner loses nothing`, () => {
  const inst = world(), p = walker(inst), due: number[] = [];
  let seed = 7;
  const random = (): number => { seed = (seed * 75 + 74) % 65537; return seed / 65537; };
  for (let t = 0; t < 2000; t++) {
    due.push(Math.max(due.at(-1) ?? 0, t + late(t, random)));
    while (due.length && due[0] <= t) { p.send(); due.shift(); }
    inst.tick();
  }
  assert.equal(p.conn.dropped, 0);
});

test("two jumps (or dashes) asked in different inputs are both kept when another input can go instead", () => {
  for (const button of [BTN_JUMP, BTN_IMPULSO]) {
    const { p } = backlog([[127, button], [127, 0], [127, button], ...Array.from({ length: 6 }, () => [127, 0] as [number, number])]);
    assert.equal(p.conn.dropped, 1);
    assert.equal(p.conn.queue.filter((m) => m.buttons & button).length, 2);
  }
});

test("when every waiting input carries a press, the thrown one hands its own to the next that lacks it", () => {
  const { p } = backlog([[127, BTN_JUMP], ...Array.from({ length: 8 }, () => [127, BTN_IMPULSO] as [number, number])]);
  assert.equal(p.conn.dropped, 1);
  assert.equal(p.conn.queue[0].buttons & (BTN_JUMP | BTN_IMPULSO), BTN_JUMP | BTN_IMPULSO);
});

test("standing: the early drop never pulls the page", () => {
  for (const cut of [3, 6]) {
    const inst = world(), up: Uint8Array[] = [];
    let server: (b: Uint8Array) => void = () => {}, t = 0;
    const pulls: number[] = [];
    const client: ClientSession = new ClientSession({ sentBytes: 0, send: (b: Uint8Array) => up.push(b.slice()), onMessage() {} } as never);
    inst.connect({ sentBytes: 0, send: (b: Uint8Array) => {
      const y = client.predicho().y; client.handle(b.slice(), inst.sim.tick * 50);
      if (t > 40 && Math.abs(client.predicho().y - y) > 0.01) pulls.push(t);
    }, onMessage(f: (b: Uint8Array) => void) { server = f; } } as never);
    for (t = 0; t < 400; t++) {
      client.tick(0, 0, BTN_RUN);
      if (t % 60 >= cut) for (const b of up.splice(0)) server(b);
      inst.tick();
    }
    assert.ok(inst.conns[0].dropped > 0);
    assert.deepEqual(pulls, [], `cut ${cut}`);
  }
});

test("in the air nothing is dropped early", () => {
  const { inst, p } = backlog(Array.from({ length: 4 }, () => [0, 0]));
  let early = 0, waited = false;
  for (let t = 0; t < 30; t++) {
    const lost = p.conn.dropped, air = p.y() > 0;
    inst.tick(); p.send(1, 0, t === 3 ? BTN_JUMP : 0);
    if (air && p.conn.dropped > lost) early++;
    if (air && t >= ATRASO_QUIETAS_TICKS) waited = true;
  }
  assert.ok(waited, "the body was in the air when an early drop was due");
  assert.equal(early, 0);
});

test("after a cut the page reconciles: it ends where the server has it, with no discarded input replayed", () => {
  for (const cut of [2, 4, 7]) {
    const inst = world(), up: Uint8Array[] = [];
    let server: (b: Uint8Array) => void = () => {};
    const client: ClientSession = new ClientSession({ sentBytes: 0, send: (b: Uint8Array) => up.push(b.slice()), onMessage() {} } as never);
    const e = inst.connect({ sentBytes: 0, send: (b: Uint8Array) => client.handle(b.slice(), inst.sim.tick * 50), onMessage(f: (b: Uint8Array) => void) { server = f; } } as never);
    for (let t = 0; t < 200; t++) {
      if (t < 150) client.tick(127, 0, BTN_RUN);
      if (t < 60 || t >= 60 + cut) for (const b of up.splice(0)) server(b);
      inst.tick();
    }
    assert.equal(inst.conns[0].queue.length, 0);
    assert.ok(Math.abs(client.predicho().x - inst.sim.tf.cols.x[e] / 65536) < 0.01, `cut ${cut}`);
  }
});
