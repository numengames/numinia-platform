// Crawl through the agent's walk: BTN_REPTAR goes with every tick of a walk that asked for it, and only then.
import test from "node:test";
import assert from "node:assert/strict";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { BTN_REPTAR } from "../packages/sim/src/index.ts";

const rig = () => {
  const sent: number[] = [];
  const c = new Cuerpo({ send: () => {}, onMessage: () => {}, close: () => {} } as never, "t");
  // A joined body standing at the origin, without a server: only what `paso` reads.
  Object.assign(c.s, { entity: 1, tick: (_x: number, _z: number, b: number) => { sent.push(b); }, selfPosition: () => ({ x: 0, y: 0, z: 0 }), remotePositions: () => [] });
  return { c, bits: () => { c.paso(); return sent.at(-1)! & BTN_REPTAR; } };
};

test("a crawling walk holds the crawl bit on every tick until it is stopped", () => {
  const { c, bits } = rig();
  c.irA(5, 0, true);
  assert.deepEqual([bits(), bits(), bits()], [BTN_REPTAR, BTN_REPTAR, BTN_REPTAR]);
  c.parar();
  assert.equal(bits(), 0);
  c.irA(0.1, 0, true); // already there
  assert.equal(bits(), 0);
});

test("a walk without the option never sends the crawl bit, also after a crawling one", () => {
  const { c, bits } = rig();
  c.irA(5, 0, true); bits();
  c.irA(5, 0);
  assert.equal(bits(), 0);
  assert.deepEqual(c.meta, { tipo: "ir", x: 5, z: 0 });
});
