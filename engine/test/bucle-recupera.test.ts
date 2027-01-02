// A02-M3: a late server catches up a bounded number of ticks, drops and counts the rest, and says so in /metrics.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Ritmo, TICKS_SEGUIDOS_MAX as K } from "../packages/server/src/bucle.ts";
import { ByteWindow, buildMetrics, TickWindow, toPrometheus } from "../packages/server/src/metrics.ts";
import { entorno, Runtime } from "../packages/server/src/runtime.ts";
import { ClientSession } from "../packages/client/src/index.ts";

/** Drives a Ritmo with a fake clock; `cost(i)` is what tick i takes (ms). */
function run(cost: (i: number) => number, hasta: number) {
  const r = new Ritmo(50, 0);
  let t = 0, ticks = 0, seguidos = 0, rafaga = 0, peor = 0;
  while (t < hasta) {
    peor = Math.max(peor, r.retraso(t));
    t += cost(ticks++);
    rafaga = Math.max(rafaga, ++seguidos);
    const espera = r.despues(t);
    if (espera > 0) seguidos = 0;
    t += espera;
  }
  return { r, ticks, rafaga, peor, t };
}

test("1: ticks of 120 ms for 5 s: lateness bounded, never more than K in a row", () => {
  const x = run(() => 120, 5000);
  assert.equal(x.rafaga, K);
  assert.ok(x.peor <= K * 70, `lateness ${x.peor}`);
  assert.ok(Math.abs(x.r.factor() - (x.ticks * 50) / x.t) < 0.03, `factor ${x.r.factor()}`);
});

test("2: a single 3 s stall: no burst beyond K, the rest is dropped and counted", () => {
  const x = run((i) => (i === 10 ? 3000 : 1), 6000);
  assert.ok(x.rafaga <= K, `burst ${x.rafaga}`);
  assert.equal(x.r.descartados, 56);
  assert.ok(Math.abs(x.ticks + x.r.descartados - 6000 / 50) <= 2, "ran + dropped = real time");
});

test("3: /metrics says the factor and the dropped ticks; a healthy world says 1 and 0", () => {
  const de = (r: Ritmo) => buildMetrics({
    version: "t", uptimeMs: 1, tick: 1, tickHz: 20, people: 0, capacity: 1, ticks: new TickWindow(), bytes: new ByteWindow(), lagMs: 0,
    mem: { rss: 0, heapUsed: 0 }, lags: new TickWindow(), responses: new TickWindow(), runtime: new Runtime().window(), entorno: entorno(),
    counts: { aceptadas: 0, cerradas: 0, rechazadasLlenas: 0 }, bytesTotal: 0, tickSumMs: 0, dilatacion: r.factor(), ticksDescartados: r.descartados,
  });
  const sano = de(run((i) => (i % 40 === 0 ? 60 : 5), 20_000).r);
  assert.deepEqual([sano.dilatacion, sano.ticksDescartados], [1, 0]);
  const malo = de(run(() => 120, 5000).r);
  assert.ok(malo.dilatacion < 0.5 && malo.ticksDescartados > 0);
  assert.match(toPrometheus(malo, {}, false), /numinia_ticks_dropped_total [1-9]/);
});

test("4: K is published in limits.json", () => {
  const lim = JSON.parse(readFileSync("limits.json", "utf8")).limits as { key: string; value: number; test?: string }[];
  const fila = lim.find((e) => e.key === "ticks_in_a_row_max");
  assert.equal(fila?.value, K);
  assert.equal(fila?.test, "test/bucle-recupera.test.ts");
});

test("5: after a small drop the page's clock is back within 0.5 s; one late snapshot does not move it", () => {
  const c = new ClientSession({ send: () => {}, onMessage: () => {}, onClose: () => {}, close: () => {} } as never);
  const sync = (tick: number, now: number) => (c as unknown as { syncClock(t: number, n: number, f: boolean): void }).syncClock(tick, now, false);
  for (let ms = 0; ms <= 1000; ms += 100) sync(ms / 50, ms);
  sync(14, 1100); // 8 ticks old: one late snapshot
  assert.ok(Math.abs(c.serverTickNow(1100) - 22) < 1, "jitter is smoothed");
  for (let ms = 1200; ms <= 1800; ms += 100) sync(ms / 50 - 8, ms); // the server dropped 8 ticks
  assert.ok(Math.abs(c.serverTickNow(1800) - 28) < 0.5, `clock ${c.serverTickNow(1800)}`);
});
