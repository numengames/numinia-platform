import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { MAX_ATTEMPTS, montarCapsulasPuerta, RETRY_DELAYS_MS } from "../apps/plaza/capsulas-puerta.ts";
import type { Rt } from "../apps/plaza/capsulas-puerta.ts";
import { LOAD_TIMEOUT_MS } from "../apps/plaza/bounded-load.ts";
import { alAnunciar } from "../apps/plaza/paneles.ts";

const said: string[] = [];
alAnunciar((t) => said.push(t));
(globalThis as unknown as { document: unknown }).document = { getElementById: () => null };
console.warn = () => {};

function door(load: () => Promise<unknown>, mount?: () => void) {
  let tap: Parameters<Rt["tap"]>[0] = () => {};
  said.length = 0;
  montarCapsulasPuerta({ tap: (f) => { tap = f; }, send: () => ({ ok: true }) }, load, mount);
  return (activa: boolean): void => tap("capsulas", "encendido", { activa });
}
const flush = async (): Promise<void> => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const wait = async (ms: number): Promise<void> => { mock.timers.tick(ms); await flush(); };

test("capsules door: a failed load is retried on its own, a bounded number of times, then announced once", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const on = door(() => { calls++; return Promise.reject(new Error("network")); });
  on(true); await flush();
  assert.deepEqual([calls, said.length], [1, 0]);
  for (const d of RETRY_DELAYS_MS) await wait(d);
  assert.deepEqual([calls, said.length], [MAX_ATTEMPTS, 1]);
  on(true); await wait(600_000);
  assert.deepEqual([calls, said.length], [MAX_ATTEMPTS, 1], "no loop");
  mock.timers.reset();
});

test("capsules door: a retry that succeeds is not repeated", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const on = door(() => (++calls === 1 ? Promise.reject(new Error("network")) : Promise.resolve()));
  on(true); await flush();
  await wait(RETRY_DELAYS_MS[0]);
  on(true); on(false); on(true); await wait(600_000);
  assert.deepEqual([calls, said.length], [2, 0]);
  mock.timers.reset();
});

test("capsules door: a pending load is announced as slow and never started twice", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const on = door(() => { calls++; return new Promise(() => {}); });
  on(true); on(true);
  await wait(LOAD_TIMEOUT_MS);
  on(true);
  assert.deepEqual([calls, said.length], [1, 1]);
  mock.timers.reset();
});

test("capsules door: turning the piece off drops the waiting retry", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  const on = door(() => { calls++; return Promise.reject(new Error("network")); });
  on(true); await flush();
  on(false); await wait(600_000);
  assert.equal(calls, 1);
  mock.timers.reset();
});

test("capsules door: a mount that throws is announced once and never run again", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0, mounts = 0;
  const on = door(() => { calls++; return Promise.resolve(); }, () => { mounts++; throw new Error("half built"); });
  on(true); await flush();
  on(true); on(false); on(true); await wait(600_000);
  assert.deepEqual([calls, mounts, said.length], [1, 1, 1]);
  mock.timers.reset();
});

test("capsules door: a download that fails and then arrives mounts exactly once", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0, mounts = 0;
  const on = door(() => (++calls === 1 ? Promise.reject(new Error("network")) : Promise.resolve()), () => { mounts++; });
  on(true); await flush();
  await wait(RETRY_DELAYS_MS[0]);
  on(true); await wait(600_000);
  assert.deepEqual([calls, mounts, said.length], [2, 1, 0]);
  mock.timers.reset();
});
