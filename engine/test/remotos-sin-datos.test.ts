// A03-M2: `remotePositions` says when the link stalled (`sinDatos`: no snapshot covers the moment drawn and none has arrived for a
// while), so the page stops the walking animation (what is seen of it: test/red-andar.test.ts). Inside the samples, a hair past the
// newest one, or with a snapshot just arrived, it does not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession, INTERP_TICKS } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";

test("a remote is marked sinDatos only with the picture past the newest snapshot and nothing arriving", (t) => {
  let reloj = 1000;
  t.mock.method(performance, "now", () => reloj);
  const inst = new Instance({ seed: 5, capacity: 8, k: 8, snapshotEvery: 2, log: () => {} });
  const [yo, otro] = Array.from({ length: 2 }, () => {
    const [s, c] = loopbackPair(); inst.connect(s);
    return { p: new ClientSession(c), s, c };
  });
  for (let i = 0; i < 20; i++, reloj += 1000 / TICK_HZ) { yo.p.tick(0, 0); otro.p.tick(127, 0); for (const g of [yo, otro]) g.s.flush(); inst.tick(); for (const g of [yo, otro]) g.c.flush(); }
  // the page-clock moment at which the picture being drawn is server tick `tick`
  const cuando = (tick: number) => ((tick + INTERP_TICKS - yo.p.serverTickNow(0)) * 1000) / TICK_HZ;
  const visto = (now: number) => yo.p.remotePositions(now).find((r) => r.id === otro.p.entity)!;
  const ultimo = yo.p.stats.lastServerTick;

  assert.equal(visto(cuando(ultimo - 1)).sinDatos, false, "inside the samples");
  assert.equal(visto(cuando(ultimo + 0.25)).sinDatos, false, "a hair late: no blink");
  assert.equal(visto(cuando(ultimo + 3)).sinDatos, true, "past the last snapshot, nothing arriving");
  assert.equal(visto(cuando(ultimo + 20)).sinDatos, true, "long past it");

  // a server that ticks slow: its next snapshot lands 300 ms late, so the page's clock runs ahead of it; the picture is past the
  // newest snapshot the moment it arrives, but data IS coming: not marked
  reloj += 300;
  for (let i = 0; i < 2; i++) { for (const g of [yo, otro]) g.s.flush(); inst.tick(); for (const g of [yo, otro]) g.c.flush(); }
  const nuevo = yo.p.stats.lastServerTick;
  assert.ok(nuevo > ultimo, "a new snapshot arrived");
  assert.ok(yo.p.serverTickNow(reloj + 10) - INTERP_TICKS > nuevo + 0.5, "the picture runs past it");
  assert.equal(visto(reloj + 10).sinDatos, false, "ahead of the data, but it is still coming");
  assert.equal(visto(reloj + 200).sinDatos, true, "then nothing more arrives");
});
