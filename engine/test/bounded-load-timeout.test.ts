// A download that never settles must not block a deferred piece for ever. Simulated clock: nothing here really waits.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { boundedLoad, mountWhenLoaded, onDemand } from "../apps/plaza/bounded-load.ts";

const DEADLINE = 30_000;

// setImmediate is not mocked: it lets every queued promise reaction run
const flush = (): Promise<void> => new Promise((r) => setImmediate(r));

function clock(t: TestContext): (ms: number) => Promise<void> {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(console, "warn", () => {});
  return async (ms) => { await flush(); t.mock.timers.tick(ms); await flush(); };
}

function deferred<T>(): { promise: Promise<T>; resolve(v: T): void; reject(e: unknown): void } {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

function watch<T>(p: Promise<T>): { value?: T; error?: Error; settled: boolean } {
  const s: { value?: T; error?: Error; settled: boolean } = { settled: false };
  p.then((v) => { s.value = v; s.settled = true; }, (e: Error) => { s.error = e; s.settled = true; });
  return s;
}

test("a hung load rejects at the deadline, shared by its callers, and the next call can succeed", async (t) => {
  const advance = clock(t), first = deferred<string>();
  let calls = 0;
  const loader = boundedLoad(() => (++calls === 1 ? first.promise : Promise.resolve("second")));
  const p = loader.get();
  assert.equal(loader.get(), p);
  const s = watch(p);
  await advance(DEADLINE - 1);
  assert.equal(s.settled, false);
  await advance(1);
  assert.match(s.error?.message ?? "", /timed out/);
  assert.equal(await loader.get(), "second");
  first.resolve("late");
  await flush();
  assert.equal(await loader.get(), "second");
  assert.equal(calls, 2);
});

test("a late rejection is ignored: no extra failure counted, no unhandled rejection", async (t) => {
  const advance = clock(t), first = deferred<string>(), second = deferred<string>();
  let calls = 0;
  const loader = boundedLoad(() => (++calls === 1 ? first.promise : second.promise), 2);
  const a = watch(loader.get());
  await advance(DEADLINE);
  assert.equal(a.settled, true);
  const p = loader.get(), b = watch(p);
  first.reject(new Error("late"));
  await flush();
  assert.equal(loader.exhausted(), false);
  assert.equal(loader.get(), p);
  second.resolve("ok");
  await flush();
  assert.equal(b.value, "ok");
});

test("timeouts count against the limit", async (t) => {
  const advance = clock(t);
  let calls = 0;
  const loader = boundedLoad(() => { calls++; return new Promise<never>(() => {}); });
  for (let i = 0; i < 3; i++) { const s = watch(loader.get()); await advance(DEADLINE); assert.equal(s.settled, true); }
  assert.equal(loader.exhausted(), true);
  await assert.rejects(loader.get(), /timed out/);
  assert.equal(calls, 3);
});

test("the deadline timer is cleared when the load settles", async (t) => {
  clock(t);
  const cleared = t.mock.method(globalThis, "clearTimeout");
  assert.equal(await boundedLoad(async () => 1).get(), 1);
  await assert.rejects(boundedLoad(async () => { throw new Error("network"); }).get(), /network/);
  assert.equal(cleared.mock.callCount(), 2);
});

test("a synchronous throw is a counted rejection and can be retried", async (t) => {
  clock(t);
  let calls = 0;
  const loader = boundedLoad((): Promise<string> => { if (++calls === 1) throw new Error("sync"); return Promise.resolve("ok"); });
  await assert.rejects(loader.get(), /sync/);
  assert.equal(await loader.get(), "ok");
});

test("mountWhenLoaded retries after a hung download and mounts once, even if the old one arrives", async (t) => {
  const advance = clock(t), first = deferred<string>(), mounted: string[] = [];
  let calls = 0;
  const ask = mountWhenLoaded("x", () => (++calls === 1 ? first.promise : Promise.resolve("second")), (m) => mounted.push(m), [10]);
  await advance(DEADLINE);
  await advance(10);
  first.resolve("late");
  await flush();
  assert.equal(ask(), true);
  assert.deepEqual(mounted, ["second"]);
});

test("onDemand gives null and one warning for a hung download, then mounts once on the next call", async (t) => {
  const advance = clock(t), first = deferred<string>(), mounted: string[] = [];
  const warn = console.warn as unknown as { mock: { callCount(): number } };
  let calls = 0;
  const get = onDemand("x", () => (++calls === 1 ? first.promise : Promise.resolve("second")), (m) => { mounted.push(m); return m; });
  const a = watch(get());
  await advance(DEADLINE);
  assert.equal(a.settled, true);
  assert.equal(a.value, null);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(await get(), "second");
  first.resolve("late");
  await flush();
  assert.deepEqual(mounted, ["second"]);
});
