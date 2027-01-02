#!/usr/bin/env node
// Paced, in-process companion to bench@2. Run each variant in a fresh process.
import { readFileSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { setImmediate as yieldLoop, setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { createBenchScene } from "../packages/server/src/bench-piezas.ts";
import { entornoBanco, poblacion, rondas, SNAPSHOT_EVERY, TICK_MS } from "../packages/server/src/bench.ts";
import { parseProcStat } from "../packages/server/src/runtime.ts";

const str = { type: "string" };
const { values } = parseArgs({ options: {
  ventana: str, ventanas: str, entidades: str, "ticks-por-ventana": str, salida: str, sin: str,
} });
const count = Number(values.entidades ?? 1000);
const windows = Number(values.ventanas ?? 5);
const ticks = Number(values["ticks-por-ventana"] ?? Number(values.ventana ?? 20000) / TICK_MS);
const duration = ticks * TICK_MS;
if (![count, windows, ticks].every(Number.isInteger) || count < 1 || count > 1000 || windows < 2 || windows > 10 ||
    ticks < 2 || ticks % SNAPSHOT_EVERY || duration > 30000 || Number(values.ventana ?? duration) !== duration ||
    (values.sin !== undefined && values.sin !== "cable")) {
  throw Error("Usage / Uso: --entidades 1..1000 --ventanas 2..10 --ventana 100..30000 (×100 ms) [--sin cable]");
}
const round = x => +x.toFixed(3);
const stat = () => {
  try { return parseProcStat(readFileSync("/proc/stat", "utf8")); } catch { return null; }
};
function memory() {
  global.gc?.(); // Outside the timed window. RSS includes the bots, runtime and probe.
  const { heapUsed, rss } = process.memoryUsage();
  return { heapKiB: Math.round(heapUsed / 1024), rssKiB: Math.round(rss / 1024) };
}
const startUTC = new Date().toISOString();
const host = entornoBanco();
const { inst, bots, c, counts } = createBenchScene({ bots: count, sin: new Set(values.sin ? [values.sin] : []) });
const sends = [], responses = [], samples = [];
async function until(deadline) {
  while (performance.now() < deadline) await sleep(Math.ceil(deadline - performance.now()));
}
async function run(n, measured) {
  const bytes = inst.sentBytes(), before = stat();
  const send = [], response = [];
  let cable = 0;
  const start = performance.now();
  for (let i = 0; i < n; i++) {
    const due = start + i * TICK_MS; // Open loop: lateness never shifts subsequent deadlines.
    await until(due);
    for (const bot of bots) bot.think();
    c.vaciar();
    const t = performance.now();
    inst.tick();
    const end = performance.now();
    cable += c.vaciar().get("disparadores") ?? 0;
    if (inst.sim.tick % SNAPSHOT_EVERY === 0) send.push(end - t);
    response.push(end - due);
    await yieldLoop();
  }
  await until(start + n * TICK_MS);
  const elapsedMs = round(performance.now() - start);
  if (!measured) return;
  const after = stat();
  const stealPct = before && after && after.total > before.total
    ? 100 * (after.steal - before.steal) / (after.total - before.total) : null;
  if (!inst.sim.mesh || send.length !== n / SNAPSHOT_EVERY || inst.sentBytes() <= bytes) {
    throw Error("Incomplete scene or sends / Escena o envíos incompletos");
  }
  sends.push(...send);
  responses.push(...response);
  samples.push({ elapsedMs, load: loadavg()[0], stealPct, sendMs: poblacion(send), responseMs: poblacion(response),
    late: response.filter(x => x > TICK_MS).length, cableMsPerTick: round(cable / n),
    kbitPerBotPerSimSecond: round((inst.sentBytes() - bytes) * 8 / count / duration), ...memory() });
}
await run(60, false);
const baseline = memory();
for (let i = 0; i < windows; i++) await run(ticks, true);
const spread = fn => rondas(samples.map(fn));
const drift = fn => round(fn(samples.at(-1)) - fn(samples[0]));
const sendMs = poblacion(sends), responseMs = poblacion(responses);
const p99 = spread(s => s.sendMs.p99);
const comparable = sendMs.p99Fiable && p99.dispersion <= 1 && host.carga1m <= host.nucleos / 2 &&
  samples.every(s => s.stealPct !== null && s.stealPct < 2 && s.load <= host.nucleos / 2);
const report = { startUTC, endUTC: new Date().toISOString(), host, counts, count, windows, ticks, duration, warmup: 60,
  forcedGC: !!global.gc, baseline, samples, comparable, sendMs, responseMs, p50: spread(s => s.sendMs.p50), p99,
  cableMsPerTick: spread(s => s.cableMsPerTick), kbitPerBotPerSimSecond: spread(s => s.kbitPerBotPerSimSecond),
  lastMinusFirst: { heapKiB: drift(s => s.heapKiB), rssKiB: drift(s => s.rssKiB), sendP99Ms: drift(s => s.sendMs.p99),
    responseP99Ms: drift(s => s.responseMs.p99) },
  note: "Synthetic, no network; not capacity / Sintético, sin red; no mide aforo" };
const json = JSON.stringify(report, null, 2);
if (values.salida) writeFileSync(values.salida, json + "\n");
console.log(json);
