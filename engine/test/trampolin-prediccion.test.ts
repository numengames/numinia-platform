// trampolin (PZ1B): the jump pad's takeoff has no network delay. The launch is part of the simulation step (sim 12): the owner's page runs the very
// same step on the pads whose state it already has, so it leaves the ground the tick it steps on one, and the server's answer agrees (no
// correction). The server stays the authority: a page that invents a pad flies on its own screen for a moment and is put back.
// The line is simulated with a delay in ticks each way (50 ms per tick), so «round trip» is real in these tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { BTN_JUMP_RELEASED, createSim, spawnAvatar, step, getBody, setBody, setSolids, setPads, padsFrom, stateHash, packMov, unpackMov, snapshot, PAD_ENFRIA_TICKS, PAD_STRIDE, TICK_HZ, BTN_JUMP, INPUT_STRIDE, onFloor } from "../packages/sim/src/index.ts";
import { crearTrampolin, leerTrampolines } from "../features/trampolin/server.ts";
import { crearCliente } from "../features/trampolin/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");

/** A transport that holds every message `retraso` ticks each way (messages are released by `avanzar`). */
function lenta(base: { send(b: Uint8Array, r?: boolean): void; onMessage(f: (b: Uint8Array) => void): void; flush?(): void; sentBytes: number }, retraso: number) {
  const subida: { t: number; b: Uint8Array; r?: boolean }[] = [], bajada: { t: number; b: Uint8Array }[] = [];
  let reloj = 0, cb: (b: Uint8Array) => void = () => {};
  base.onMessage((b) => { bajada.push({ t: reloj + retraso, b }); });
  return {
    send: (b: Uint8Array, r?: boolean) => { subida.push({ t: reloj + retraso, b, r }); },
    onMessage: (f: (b: Uint8Array) => void) => { cb = f; },
    get sentBytes() { return base.sentBytes; },
    flush: () => base.flush?.(),
    /** one tick passes: what is due goes up to the server / down to the page */
    avanzar: () => {
      reloj++;
      while (subida.length && subida[0].t <= reloj) base.send(subida.shift()!.b, subida[0]?.r);
      base.flush?.();
      while (bajada.length && bajada[0].t <= reloj) cb(bajada.shift()!.b);
    },
  };
}

function mundo(retraso: number, plataformas: { id: string; x: number; z: number; altura?: number; radio?: number }[]) {
  const leido = leerTrampolines({ plataformas });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearTrampolin(leido?.valor ?? null)], log: () => {}, identitySign: sign });
  const base = inst.join(0), red = lenta(base as never, retraso), p = crearCliente();
  const s = new ClientSession(red as never, { features: [p.parts[0]], identity: keeper() });
  const e = () => s.entity;
  const ySrv = () => fxToFloat(inst.sim.tf.cols.y[e()]);
  const yPag = () => s.predicho().y;
  /** one tick of the whole world: the page walks `mx`, then the server steps, then the line moves */
  const pulso = (mx = 0, mz = 0, botones = 0) => { if (s.entity >= 0) s.tick(mx, mz, botones); red.avanzar(); inst.tick(); base.flush?.(); red.avanzar(); };
  const poner = (x: number, z: number) => { inst.sim.tf.cols.x[e()] = fx(x); inst.sim.tf.cols.z[e()] = fx(z); };
  return { inst, s, p, pulso, poner, ySrv, yPag, red };
}

test("takeoff: the page leaves the ground the tick it steps on the pad, not after the round trip; the server agrees and nobody is corrected", () => {
  const RETRASO = 3; // 150 ms each way: 300 ms of round trip
  const W = mundo(RETRASO, [{ id: "p1", x: 10, z: 0, altura: 8 }]);
  for (let i = 0; i < 30; i++) W.pulso(); // join and settle
  W.poner(7, 0); for (let i = 0; i < 30; i++) W.pulso(); // 3 m before the pad, correction from the teleport settles
  const antes = W.s.stats.corrections;
  assert.ok(W.s.features.stateOf("trampolin").get("p1"), "the pad's data is on the page");
  let pisa = -1, despega = -1, apexPag = 0, apexSrv = 0;
  for (let k = 0; k < 260; k++) {
    const x = fxToFloat(getBody(W.s["local" as never] as never, 0).x);
    W.pulso(x < 9.8 ? 127 : 0, 0); // walk east, then stop on the pad
    const px = fxToFloat(getBody(W.s["local" as never] as never, 0).x), enDisco = Math.abs(px - 10) <= 1.2;
    if (pisa < 0 && enDisco) pisa = k;
    if (pisa >= 0 && despega < 0 && W.yPag() > 0) despega = k;
    apexPag = Math.max(apexPag, W.yPag()); if (W.ySrv() > apexSrv) { apexSrv = W.ySrv(); }
  }
  assert.ok(pisa >= 0 && despega >= 0, `stepped ${pisa}, took off ${despega}`);
  assert.ok(despega - pisa <= 1, `the page rose ${despega - pisa} ticks after its feet reached the disc (a round trip is ${2 * RETRASO})`);
  assert.ok(apexPag >= 8 * 0.9 && apexPag <= 8 * 1.1, `predicted apex ${apexPag}`);
  assert.equal(apexPag, apexSrv, "the apex the page predicted is the apex the server's body reached (same numbers, same rule)");
  assert.equal(W.s.stats.corrections - antes, 0, "no correction in the walk, the takeoff, the flight, the landing or the bounce");
});

test("apex: the predicted apex equals the server's, pad by pad, from 1 to 20 m", () => {
  for (const altura of [1, 3, 8, 10, 14, 20]) {
    const W = mundo(2, [{ id: "p1", x: 10, z: 0, altura }]);
    for (let i = 0; i < 20; i++) W.pulso();
    W.poner(8, 0); for (let i = 0; i < 20; i++) W.pulso();
    const antes = W.s.stats.corrections;
    let a = 0, b = 0;
    for (let k = 0; k < 220; k++) { W.pulso(fxToFloat(getBody(W.s["local" as never] as never, 0).x) < 9.9 ? 127 : 0, 0); a = Math.max(a, W.yPag()); b = Math.max(b, W.ySrv()); }
    assert.equal(a, b, `${altura} m`);
    assert.ok(a >= altura * 0.9 && a <= altura * 1.1, `${altura} m pad: apex ${a}`);
    assert.equal(W.s.stats.corrections - antes, 0, `${altura} m: corrections`);
  }
});

test("authority: a page that invents a pad flies on its own screen for a moment, the server never moves the body, and the page is put back", () => {
  const W = mundo(2, []); // the world has no pads
  for (let i = 0; i < 30; i++) W.pulso();
  const local = W.s["local" as never] as never;
  const b = getBody(local, 0);
  setPads(local, new Int32Array([b.x, 0, b.z, fx(2), fx(1.4), 0, 0])); // the page claims a pad under its feet
  const antes = W.s.stats.corrections;
  let subio = 0;
  for (let k = 0; k < 20; k++) { W.pulso(); subio = Math.max(subio, W.yPag()); assert.equal(W.ySrv(), 0, "the server's body never left the ground"); }
  assert.ok(subio > 1, `it rose on the page's own screen (${subio}) …`);
  assert.ok(W.s.stats.corrections > antes, "… and the server's snapshots corrected it");
  setPads(local, null); // (a real page rebuilds its table from the shared state, which has no such pad)
  for (let k = 0; k < 30; k++) W.pulso();
  assert.equal(W.yPag(), 0, "back on the ground, where the server has it");
  assert.equal(W.ySrv(), 0);
});

test("another person sees you fly: the body that is thrown is in the snapshots the server sends to people near it", () => {
  const leido = leerTrampolines({ plataformas: [{ id: "p1", x: 10, z: 0, altura: 8 }] });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearTrampolin(leido?.valor ?? null)], log: () => {}, identitySign: sign });
  const ta = inst.join(0), tb = inst.join(1);
  const A = new ClientSession(ta, { features: [crearCliente().parts[0]], identity: keeper() }), B = new ClientSession(tb, { features: [crearCliente().parts[0]], identity: keeper() });
  const pump = (mx = 0) => { ta.flush(); tb.flush(); A.tick(mx, 0); B.tick(0, 0); inst.tick(); ta.flush(); tb.flush(); };
  for (let i = 0; i < 10; i++) pump();
  inst.sim.tf.cols.x[A.entity] = fx(8); inst.sim.tf.cols.z[A.entity] = fx(0); inst.sim.tf.cols.x[B.entity] = fx(12); inst.sim.tf.cols.z[B.entity] = fx(2);
  for (let i = 0; i < 10; i++) pump();
  let visto = 0;
  for (let k = 0; k < 120; k++) { pump(fxToFloat(inst.sim.tf.cols.x[A.entity]) < 9.9 ? 127 : 0); const o = B.remotePositions().find((r) => r.id === A.entity); if (o) visto = Math.max(visto, o.y); }
  assert.ok(visto > 6, `B saw A reach ${visto.toFixed(2)} m`);
});

// ---- the simulation alone ----
const entradas = (n: number, e = 0, mx = 0, botones = 0) => { const a = new Int32Array(n * INPUT_STRIDE); for (let i = 0; i < n; i++) { a[i * INPUT_STRIDE] = e; a[i * INPUT_STRIDE + 1] = mx; a[i * INPUT_STRIDE + 3] = botones; } return a; };
const un = (s: ReturnType<typeof createSim>, mx = 0, botones = 0) => step(s, entradas(1, 0, mx, botones));

test("sim 12: the cooldown counts applied inputs on both sides and a body under a ceiling is thrown again exactly when it ends", () => {
  const s = createSim(2, 5);
  spawnAvatar(s, 0);
  setSolids(s, Int32Array.from([fx(-5), fx(1.9), fx(-5), fx(5), fx(3), fx(5)])); // a ceiling 1.9 m up: the head stops there
  setBody(s, 0, { ...getBody(s, 0), x: fx(0), z: fx(0), y: 0 });
  setPads(s, padsFrom([["trampolin:p1", { x: 0, y: 0, z: 0, radio: 2, altura: 5 }]])!.pads);
  const lanz: number[] = [];
  for (let k = 0; k < 60; k++) { un(s); if (s.lanzamientos.length) lanz.push(k); }
  assert.deepEqual(lanz.slice(0, 4).map((v, i, a) => (i ? v - a[i - 1] : 0)), [0, PAD_ENFRIA_TICKS + 1, PAD_ENFRIA_TICKS + 1, PAD_ENFRIA_TICKS + 1], "one launch every PAD_ENFRIA_TICKS + 1 applied inputs");
  assert.deepEqual(s.lanzamientos.length === 0 || s.lanzamientos[1] === 0, true, "the list names the pad's index");
  // no input applied = no cooldown spent: the cooldown is the body's own clock
  const t = getBody(s, 0).pad!;
  step(s, new Int32Array(0));
  assert.equal(getBody(s, 0).pad, t);
});

test("sim 12: with no pads the step does nothing new — the fingerprint of a run is unchanged, and a run with pads is repeatable", () => {
  const correr = (pads: boolean) => { const s = createSim(2, 7); spawnAvatar(s, 0); if (pads) setPads(s, padsFrom([["trampolin:p1", { x: 1000, y: 0, z: 1000, radio: 1, altura: 5 }]])!.pads); for (let k = 0; k < 200; k++) un(s, k % 40 < 20 ? 100 : -100, k % 17 === 0 ? BTN_JUMP : 0); return stateHash(s); };
  assert.equal(correr(false), correr(true), "a pad nobody stood on changes nothing");
  const sobre = () => { const s = createSim(2, 7); spawnAvatar(s, 0); setBody(s, 0, { ...getBody(s, 0), x: fx(3), z: fx(3), y: 0 }); setPads(s, padsFrom([["trampolin:p1", { x: 3, y: 0, z: 3, radio: 1, altura: 5 }]])!.pads); for (let k = 0; k < 100; k++) un(s); return stateHash(s); };
  assert.equal(sobre(), sobre());
});

test("sim 12: the pad's cooldown rides in the packed counters (bits 8-13); a body that never stepped on a pad packs what it always did", () => {
  const s = createSim(2, 5); spawnAvatar(s, 0);
  assert.deepEqual(unpackMov(packMov(s, 0)), { cy: 0, imp: 0 }, "the shape of an older message");
  s.mo.cols.pad[0] = 7; s.mo.cols.imp[0] = 40; s.mo.cols.cy[0] = 3;
  assert.deepEqual(unpackMov(packMov(s, 0)), { cy: 3, imp: 40, pad: 7 });
  assert.ok((packMov(s, 0) & 0xff) === ((3) | (40 << 2)), "the old bits are where they were");
});

test("sim 12: who is seated, flying or frozen, who is in the air, and who is beside or above the pad is not thrown; the same body on the pad is", () => {
  const prueba = (hacer: (s: ReturnType<typeof createSim>) => void, ticks = 5): number => {
    const s = createSim(2, 5); spawnAvatar(s, 0);
    setBody(s, 0, { ...getBody(s, 0), x: fx(0), z: fx(0), y: 0 });
    setPads(s, padsFrom([["trampolin:p1", { x: 0, y: 0, z: 0, radio: 1, altura: 5 }]])!.pads);
    hacer(s);
    let n = 0; for (let k = 0; k < ticks; k++) { un(s); n += s.lanzamientos.length / 2; } return n;
  };
  assert.equal(prueba(() => {}), 1, "on the pad: thrown once");
  assert.equal(prueba((s) => setBody(s, 0, { ...getBody(s, 0), x: fx(1.3) })), 0, "beside it");
  assert.equal(prueba((s) => setBody(s, 0, { ...getBody(s, 0), y: fx(1), vy: 0 })), 0, "1 m above it (a ledge): not on it");
  assert.equal(prueba((s) => setBody(s, 0, { ...getBody(s, 0), vy: fx(0.2) })), 0, "rising");
  assert.equal(prueba((s) => { s.mo.cols.modo[0] = 2; }), 0, "seated");
  assert.equal(prueba((s) => { s.mo.cols.modo[0] = 3; }), 0, "flying");
  assert.equal(prueba((s) => { setBody(s, 0, { ...getBody(s, 0), pad: 4 }); }, 4), 0, "still cooling down from its last throw: 4 applied inputs left, 4 applied");
  assert.equal(prueba((s) => { setBody(s, 0, { ...getBody(s, 0), pad: 4 }); }, 5), 1, "… and the next input throws");
});

test("padsFrom: sorted by key, at most 32, rounded to the state's steps; entries of other features and broken ones are left out", () => {
  const v: [string, Record<string, unknown>][] = [["trampolin:b", { x: 1.004, y: 0, z: 2, radio: 1.2, altura: 5 }], ["otra:a", { x: 0, z: 0, altura: 3 }], ["trampolin:a", { x: 3, y: 0, z: 4, radio: 1.2, altura: 8 }], ["trampolin:z", { x: "no", z: 0, altura: 3 }]];
  const r = padsFrom(v)!;
  assert.deepEqual(r.claves, ["a", "b"]);
  assert.equal(r.pads[0], fx(3));
  assert.equal(r.pads[PAD_STRIDE], fx(1), "1.004 → 1.00 (the state's own 0.01 step)");
  assert.equal(padsFrom([]), null);
  assert.equal(padsFrom(Array.from({ length: 40 }, (_, i) => [`trampolin:q${String(i).padStart(2, "0")}`, { x: i, z: 0, radio: 1, altura: 3 }] as [string, Record<string, unknown>]))!.claves.length, 32);
  void snapshot; void onFloor; void TICK_HZ;
});

test("sim 12: the page's «jump key is up» bit and jump presses never shorten a pad's throw: the apex is the pad's height, whatever the buttons", () => {
  const cima = (botonesAntes: number, botonesVuelo: (k: number) => number) => {
    const s = createSim(2, 5); spawnAvatar(s, 0);
    setBody(s, 0, { ...getBody(s, 0), x: fx(0), z: fx(0), y: 0 });
    setPads(s, padsFrom([["trampolin:p1", { x: 0, y: 0, z: 0, radio: 2, altura: 24 }]])!.pads);
    let max = 0;
    un(s, 0, botonesAntes); // thrown on this very input
    for (let k = 0; k < 400; k++) { un(s, 0, botonesVuelo(k)); max = Math.max(max, fxToFloat(getBody(s, 0).y)); if (k > 5 && getBody(s, 0).vy === 0) break; }
    return max;
  };
  const sin = cima(0, () => 0);
  assert.ok(Math.abs(sin - 24) < 0.05, `no buttons: ${sin}`);
  assert.equal(cima(BTN_JUMP_RELEASED, () => BTN_JUMP_RELEASED), sin, "key up on every tick (what the page sends) = same apex");
  assert.equal(cima(BTN_JUMP | BTN_JUMP_RELEASED, () => BTN_JUMP_RELEASED), sin, "jump pressed on the throw tick = same apex");
  assert.equal(cima(0, (k) => (k % 3 === 0 ? BTN_JUMP : BTN_JUMP_RELEASED)), sin, "jump taps during the whole flight = same apex");
  const s = createSim(2, 5); spawnAvatar(s, 0); setBody(s, 0, { ...getBody(s, 0), y: 0 });
  setPads(s, padsFrom([["trampolin:p1", { x: 0, y: 0, z: 0, radio: 2, altura: 3 }]])!.pads);
  for (let k = 0; k < 200; k++) un(s, 0, BTN_JUMP_RELEASED);
  assert.equal(getBody(s, 0).pad! & 32, 0, "the in-flight flag clears when the body lands (a normal jump is cut again)");
});

test("sim 12: only a pad's throw is protected: any other rise is still replaced by a jump, and taking flight ends the throw", () => {
  const s = createSim(2, 5); spawnAvatar(s, 0);
  const salto = (vy: number, pad: number) => { setBody(s, 0, { ...getBody(s, 0), x: 0, z: 0, y: 0, vy, air: 0, buf: 0, cy: 0, pad }); un(s, 0, BTN_JUMP); return getBody(s, 0).vy; };
  assert.equal(salto(fx(1.5), 0), salto(0, 0), "a body thrown up by something else jumps as it always did");
  assert.ok(salto(fx(1.5), 32) > salto(0, 0), "a pad's throw is not lowered");
  setBody(s, 0, { ...getBody(s, 0), y: fx(10), vy: 0, pad: 32, vuela: 1 });
  un(s, 0, 0);
  assert.equal(getBody(s, 0).pad! & 32, 0, "flying clears the flag");
});
