// portero-cupo (H4): concurrent admission and recycling of world processes. Processes are fakes driven by promises and
// the clock is manual: no ports, no timers, no real children.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cupo } from "../packages/server/src/portero-cupo.ts";
import type { Proceso } from "../packages/server/src/portero-cupo.ts";

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void };
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise<void>((r) => setImmediate(r)); };

/** A fake child process whose every step the test controls. */
type Fake = {
  id: string; port: number; cambio: (n: number) => void;
  listo: Deferred<number>; salida: Deferred<void>;
  dormirCalls: number; dormirAnswer: Deferred<boolean> | null; // null = answer at once with `auto`
  auto: boolean | "throw";
  proceso: Proceso;
  /** the child says it is listening */ ready: () => void;
  /** the child leaves by itself */ exit: () => void;
};

function entorno(max: number, opciones: { graciaMs?: number } = {}) {
  let t = 1000;
  const fakes: Fake[] = [];
  const eventos: string[] = [];
  let puertos = 40000;
  const arrancar = (id: string, cambio: (n: number) => void): Proceso => {
    const listo = deferred<number>();
    const salida = deferred<void>();
    listo.promise.catch(() => {}); // a test may never read it
    const fake: Fake = {
      id, port: ++puertos, cambio, listo, salida, dormirCalls: 0, dormirAnswer: null, auto: true,
      proceso: null as unknown as Proceso,
      ready: () => listo.resolve(fake.port),
      exit: () => salida.resolve(),
    };
    fake.proceso = {
      listo: listo.promise,
      salida: salida.promise,
      dormir: async () => {
        fake.dormirCalls++;
        if (fake.dormirAnswer) return fake.dormirAnswer.promise;
        if (fake.auto === "throw") throw new Error("ipc broke");
        if (fake.auto) salida.resolve(); // true only after the child has gone
        return fake.auto;
      },
    };
    fakes.push(fake);
    return fake.proceso;
  };
  const c = cupo(max, arrancar, (e, id) => { eventos.push(`${e}:${id}`); }, { ahora: () => t, ...opciones });
  const ultimo = (id: string) => [...fakes].reverse().find((f) => f.id === id)!;
  const wake = async (id: string) => { const p = c.despertar(id); await flush(); ultimo(id).ready(); return p; };
  return { c, fakes, eventos, ultimo, wake, avanzar: (ms: number) => { t += ms; }, ahora: () => t };
}

test("max must be a positive integer, nothing is fixed at eight", () => {
  const nada = (): Proceso => { throw new Error("unused"); };
  for (const mal of [0, -1, 1.5, NaN, Infinity]) assert.throws(() => cupo(mal, nada, () => {}), /max/);
  assert.doesNotThrow(() => cupo(1, nada, () => {}));
  assert.doesNotThrow(() => cupo(40, nada, () => {}));
});

test("despertar starts one process, actual shows its port only once it listens", async () => {
  const e = entorno(3);
  assert.equal(e.c.actual("a"), undefined);
  const p = e.c.despertar("a");
  await flush();
  assert.equal(e.fakes.length, 1);
  assert.equal(e.c.actual("a"), undefined, "still starting");
  assert.deepEqual(e.eventos, [], "nothing is registered until it started");
  e.ultimo("a").ready();
  assert.equal(await p, e.ultimo("a").port);
  assert.equal(e.c.actual("a"), e.ultimo("a").port);
  assert.deepEqual(e.eventos, ["despertar:a"]);
  assert.equal(await e.c.despertar("a"), e.ultimo("a").port, "a live world is not started twice");
  assert.equal(e.fakes.length, 1);
});

test("concurrent requests for one world share a single instance", async () => {
  const e = entorno(3);
  const todos = Array.from({ length: 10 }, () => e.c.despertar("a"));
  await flush();
  assert.equal(e.fakes.length, 1);
  e.ultimo("a").ready();
  const puertos = await Promise.all(todos);
  assert.ok(puertos.every((p) => p === e.fakes[0].port));
  assert.deepEqual(e.eventos, ["despertar:a"]);
});

test("the maximum is configurable and counts starting worlds: the next one is refused with null and 'lleno'", async () => {
  for (const max of [1, 2, 5]) {
    const e = entorno(max);
    const pendientes = Array.from({ length: max }, (_, i) => e.c.despertar(`m${i}`)); // all still starting
    await flush();
    assert.equal(e.fakes.length, max);
    assert.equal(await e.c.despertar("extra"), null);
    assert.equal(e.fakes.length, max, "no process over the maximum");
    assert.ok(e.eventos.includes("lleno:extra"));
    for (const f of e.fakes) f.ready();
    await Promise.all(pendientes);
  }
});

test("a world that is closing keeps its slot until it has really exited", async () => {
  const e = entorno(1);
  await e.wake("a");
  e.ultimo("a").dormirAnswer = deferred<boolean>(); // asleep-check hangs: the process is in the middle of closing
  e.avanzar(60_000);
  const b = e.c.despertar("b");
  await flush();
  assert.equal(e.fakes.length, 1, "b cannot start while a still holds the slot");
  e.ultimo("a").exit();
  e.ultimo("a").dormirAnswer!.resolve(true);
  await flush();
  assert.equal(e.fakes.length, 2);
  e.ultimo("b").ready();
  assert.equal(await b, e.ultimo("b").port);
});

test("recycles only the empty world whose last real exit is oldest", async () => {
  const e = entorno(3);
  for (const id of ["a", "b", "c"]) await e.wake(id);
  for (const id of ["a", "b", "c"]) e.ultimo(id).cambio(1);
  e.avanzar(1000); e.ultimo("b").cambio(0); // b leaves first
  e.avanzar(1000); e.ultimo("a").cambio(0); // then a; c stays occupied
  e.avanzar(60_000);
  e.eventos.length = 0;
  const d = e.wake("d");
  await flush();
  assert.equal(e.ultimo("b").dormirCalls, 1);
  assert.equal(e.ultimo("a").dormirCalls, 0);
  assert.equal(e.ultimo("c").dormirCalls, 0);
  assert.equal(await d, e.ultimo("d").port);
  assert.deepEqual(e.eventos, ["dormir:b", "reciclar:b", "despertar:d"]);
  assert.equal(e.c.actual("b"), undefined);
  assert.equal(e.c.actual("a"), e.ultimo("a").port);
});

test("reads (actual, despertar on a live world) do not postpone how old an empty world is", async () => {
  const e = entorno(2);
  await e.wake("a"); await e.wake("b");
  e.ultimo("a").cambio(1); e.ultimo("b").cambio(1);
  e.avanzar(1000); e.ultimo("a").cambio(0); // a empty since t+1000
  e.avanzar(1000); e.ultimo("b").cambio(0); // b empty since t+2000
  e.avanzar(60_000);
  for (let i = 0; i < 5; i++) { e.avanzar(1000); e.c.actual("a"); await e.c.despertar("a"); }
  e.ultimo("a").cambio(0); // a repeated "still 0" report is not a new exit
  const c = e.wake("c");
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1, "a is still the oldest");
  assert.equal(e.ultimo("b").dormirCalls, 0);
  await c;
});

test("a world that never had a visitor ages from the moment it listened", async () => {
  const e = entorno(2, { graciaMs: 100 });
  await e.wake("a"); // listens at t
  e.avanzar(5000);
  await e.wake("b"); // listens at t+5000
  e.avanzar(60_000);
  const c = e.wake("c");
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1);
  assert.equal(e.ultimo("b").dormirCalls, 0);
  await c;
});

test("initial grace protects a new empty world while its page loads (default 15 s, injected clock)", async () => {
  const e = entorno(1);
  await e.wake("a");
  e.avanzar(14_999);
  assert.equal(await e.c.despertar("b"), null);
  assert.equal(e.ultimo("a").dormirCalls, 0, "protected: not even asked");
  assert.ok(e.eventos.includes("lleno:b"));
  e.avanzar(1);
  const b = e.wake("b");
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1);
  await b;
});

test("grace length is configurable and refused requests do not extend it", async () => {
  const e = entorno(1, { graciaMs: 2000 });
  await e.wake("a");
  e.avanzar(1999);
  assert.equal(await e.c.despertar("b"), null);
  assert.equal(await e.c.despertar("a") !== null, true); // a read of the protected world
  e.avanzar(1); // 2000 ms since it listened, whatever happened in between
  const b = e.wake("b");
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1);
  await b;
});

test("grace is only for the first entry: a world that had visitors is recyclable as soon as it is empty", async () => {
  const e = entorno(1);
  await e.wake("a");
  e.ultimo("a").cambio(2);
  e.avanzar(1000);
  e.ultimo("a").cambio(0);
  e.avanzar(1); // 1 s since the visit, well inside 15 s of start
  const b = e.wake("b");
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1);
  await b;
});

test("an occupied world is never asked to sleep", async () => {
  const e = entorno(2);
  await e.wake("a"); await e.wake("b");
  e.ultimo("a").cambio(3); e.ultimo("b").cambio(1);
  e.avanzar(60_000);
  assert.equal(await e.c.despertar("c"), null);
  assert.equal(e.ultimo("a").dormirCalls + e.ultimo("b").dormirCalls, 0);
});

test("if sleeping is refused (busy on revalidation) the next oldest is tried once, with no loop", async () => {
  const e = entorno(3);
  for (const id of ["a", "b", "c"]) { await e.wake(id); e.ultimo(id).cambio(1); }
  e.avanzar(10); e.ultimo("a").cambio(0);
  e.avanzar(10); e.ultimo("b").cambio(0);
  e.avanzar(10); e.ultimo("c").cambio(0);
  e.avanzar(60_000);
  e.ultimo("a").auto = false; // a got a visitor the parent has not heard of yet
  e.eventos.length = 0;
  const d = e.wake("d");
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1);
  assert.equal(e.ultimo("b").dormirCalls, 1);
  assert.equal(e.ultimo("c").dormirCalls, 0);
  assert.equal(await d, e.ultimo("d").port);
  assert.equal(e.c.actual("a"), e.ultimo("a").port, "the refusing world stays alive and reachable");
  assert.deepEqual(e.eventos, ["dormir:b", "reciclar:b", "despertar:d"]);
});

test("all busy on revalidation: null, 'lleno', each candidate asked exactly once", async () => {
  const e = entorno(2);
  await e.wake("a"); await e.wake("b");
  e.avanzar(60_000);
  e.ultimo("a").auto = false; e.ultimo("b").auto = false;
  e.eventos.length = 0;
  assert.equal(await e.c.despertar("c"), null);
  assert.equal(e.ultimo("a").dormirCalls, 1);
  assert.equal(e.ultimo("b").dormirCalls, 1);
  assert.deepEqual(e.eventos, ["lleno:c"]);
  assert.equal(e.fakes.length, 2);
});

test("a dormir() that throws counts as busy", async () => {
  const e = entorno(2);
  await e.wake("a"); await e.wake("b");
  e.avanzar(60_000);
  e.ultimo("a").auto = "throw";
  const c = e.wake("c");
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1);
  assert.equal(e.ultimo("b").dormirCalls, 1);
  assert.equal(e.c.actual("a"), e.ultimo("a").port);
  await c;
});

test("concurrent decisions are ordered: the maximum holds and one recycle serves one newcomer", async () => {
  const e = entorno(1);
  await e.wake("a");
  e.avanzar(60_000);
  const resultados = [e.c.despertar("b"), e.c.despertar("c"), e.c.despertar("d")];
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1, "a is asked once");
  assert.equal(e.fakes.filter((f) => f.id !== "a").length, 1, "only the first newcomer got the slot");
  e.ultimo("b").ready();
  const [b, c, d] = await Promise.all(resultados);
  assert.equal(b, e.ultimo("b").port);
  assert.equal(c, null);
  assert.equal(d, null);
  assert.equal(e.eventos.filter((x) => x.startsWith("lleno")).length, 2);
});

test("the request for a world that is being checked for sleep waits for the answer", async () => {
  const e = entorno(2);
  await e.wake("a"); await e.wake("b");
  e.avanzar(60_000);
  e.ultimo("a").dormirAnswer = deferred<boolean>();
  const c = e.c.despertar("c");
  await flush();
  assert.equal(e.ultimo("a").dormirCalls, 1);
  assert.equal(e.c.actual("a"), undefined, "not handed out while it may be going away");
  let resuelto = false;
  const otra = e.c.despertar("a").then((p) => { resuelto = true; return p; });
  await flush();
  assert.equal(resuelto, false);
  e.ultimo("a").dormirAnswer!.resolve(false); // busy: it stays
  assert.equal(await otra, e.ultimo("a").port);
  assert.equal(e.fakes.filter((f) => f.id === "a").length, 1, "never a second instance");
  await flush();
  e.ultimo("b").auto = true;
  e.ultimo("c")?.ready();
  assert.equal(await c, e.ultimo("c").port);
});

test("the request for the world being recycled starts it again afterwards, once", async () => {
  const e = entorno(1);
  await e.wake("a");
  e.avanzar(60_000);
  e.ultimo("a").dormirAnswer = deferred<boolean>();
  const b = e.c.despertar("b");
  await flush();
  const a2 = e.c.despertar("a");
  await flush();
  e.ultimo("a").exit();
  e.ultimo("a").dormirAnswer!.resolve(true);
  await flush();
  e.ultimo("b").ready();
  assert.equal(await b, e.ultimo("b").port);
  assert.equal(await a2, null, "the slot went to b; a asks again later");
  assert.equal(e.fakes.filter((f) => f.id === "a").length, 1);
});

test("natural exit frees the slot, registers 'dormir' once, and the world can be started again", async () => {
  const e = entorno(1);
  await e.wake("a");
  e.eventos.length = 0;
  e.ultimo("a").exit();
  await flush();
  assert.equal(e.c.actual("a"), undefined);
  assert.deepEqual(e.eventos, ["dormir:a"]);
  const b = await e.wake("b");
  assert.equal(b, e.ultimo("b").port);
  const a = await (async () => { e.ultimo("b").exit(); await flush(); return e.wake("a"); })();
  assert.equal(a, e.fakes.filter((f) => f.id === "a")[1].port, "a fresh process for the same id");
});

test("natural exit during a sleep check that answers 'busy' does not register twice nor recycle", async () => {
  const e = entorno(2);
  await e.wake("a"); await e.wake("b");
  e.avanzar(60_000);
  e.ultimo("a").dormirAnswer = deferred<boolean>();
  e.eventos.length = 0;
  const c = e.c.despertar("c");
  await flush();
  e.ultimo("a").exit(); // it left by itself while we were asking
  await flush();
  e.ultimo("a").dormirAnswer!.resolve(false);
  await flush();
  e.ultimo("c")?.ready();
  assert.equal(await c, e.ultimo("c").port);
  assert.equal(e.ultimo("b").dormirCalls, 0, "the freed slot was enough");
  assert.equal(e.eventos.filter((x) => x === "dormir:a").length, 1);
  assert.equal(e.eventos.filter((x) => x.startsWith("reciclar")).length, 0);
});

test("failed start: listo rejects, despertar rejects, 'fallo' once, slot held until the child exits", async () => {
  const e = entorno(1);
  const a = e.c.despertar("a");
  await flush();
  e.ultimo("a").listo.reject(new Error("boom"));
  await assert.rejects(a, /boom/);
  assert.deepEqual(e.eventos, ["fallo:a"]);
  assert.equal(await e.c.despertar("b"), null, "the failed child may still be alive: it still counts");
  e.ultimo("a").exit();
  await flush();
  assert.deepEqual(e.eventos.filter((x) => x.endsWith(":a")), ["fallo:a"], "no 'dormir' for a world that never started");
  const b = await e.wake("b");
  assert.equal(b, e.ultimo("b").port);
});

test("child exits before listening: counted as 'fallo', never as 'dormir', despertar rejects", async () => {
  const e = entorno(1);
  const a = e.c.despertar("a");
  await flush();
  e.ultimo("a").exit();
  await assert.rejects(a, /exit/i);
  await flush();
  assert.deepEqual(e.eventos, ["fallo:a"]);
  e.ultimo("a").ready(); // a late 'listo' after the exit changes nothing
  await flush();
  assert.equal(e.c.actual("a"), undefined);
  assert.deepEqual(e.eventos, ["fallo:a"]);
});

test("a failure to start in the same instant as a request for the same world does not leave a ghost entry", async () => {
  const e = entorno(1);
  const a1 = e.c.despertar("a");
  const a2 = e.c.despertar("a");
  await flush();
  e.ultimo("a").listo.reject(new Error("nope"));
  e.ultimo("a").exit();
  await assert.rejects(a1, /nope/);
  await assert.rejects(a2, /nope/);
  await flush();
  const again = await e.wake("a");
  assert.equal(again, e.fakes.filter((f) => f.id === "a")[1].port);
  assert.deepEqual(e.eventos.filter((x) => x.startsWith("fallo")), ["fallo:a"]);
});

test("arrancar throwing synchronously rejects, registers 'fallo' and frees the slot", async () => {
  let n = 0;
  const eventos: string[] = [];
  const c = cupo(1, () => { n++; throw new Error("fork failed"); }, (ev, id) => eventos.push(`${ev}:${id}`));
  await assert.rejects(c.despertar("a"), /fork failed/);
  await assert.rejects(c.despertar("a"), /fork failed/);
  assert.equal(n, 2, "the slot was not leaked");
  assert.deepEqual(eventos, ["fallo:a", "fallo:a"]);
});

test("a throwing logger never breaks admission", async () => {
  const procesos: { listo: Deferred<number>; salida: Deferred<void> }[] = [];
  const c = cupo(1, () => {
    const listo = deferred<number>(); const salida = deferred<void>();
    procesos.push({ listo, salida });
    return { listo: listo.promise, salida: salida.promise, dormir: async () => false };
  }, () => { throw new Error("disk full"); });
  const p = c.despertar("a");
  await flush();
  procesos[0].listo.resolve(1234);
  assert.equal(await p, 1234);
  procesos[0].salida.resolve();
  await flush();
  assert.equal(c.actual("a"), undefined);
});

test("cambio ignores nonsense and survives a report after the child has gone", async () => {
  const e = entorno(1);
  await e.wake("a");
  const f = e.ultimo("a");
  f.cambio(NaN); f.cambio(-3); f.cambio(1.5 as number);
  e.avanzar(60_000);
  f.exit(); await flush();
  assert.doesNotThrow(() => f.cambio(4));
  assert.equal(e.c.actual("a"), undefined);
  const b = await e.wake("b");
  assert.equal(b, e.ultimo("b").port);
});

test("a ready world with visitors leaving to zero and returning: age restarts from the last real exit", async () => {
  const e = entorno(2);
  await e.wake("a"); await e.wake("b");
  e.ultimo("a").cambio(1); e.ultimo("b").cambio(1);
  e.avanzar(1000); e.ultimo("a").cambio(0); // a empty at +1000
  e.avanzar(1000); e.ultimo("b").cambio(0); // b empty at +2000
  e.avanzar(1000); e.ultimo("a").cambio(1); // a gets someone
  e.avanzar(1000); e.ultimo("a").cambio(0); // and loses them: now the NEWEST empty
  e.avanzar(60_000);
  const c = e.wake("c");
  await flush();
  assert.equal(e.ultimo("b").dormirCalls, 1, "b is now the oldest");
  assert.equal(e.ultimo("a").dormirCalls, 0);
  await c;
});
