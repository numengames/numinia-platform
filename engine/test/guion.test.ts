// M20: world scripts in an SES compartment, CPU- and memory-capped, hot-reloadable.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Guion, GUION_MURO_VECES } from "../packages/server/src/guion.ts";

const nuevo = (op = {}) => new Guion({ topeMs: 150, topeCargaMs: 3000, memoriaMb: 48, ...op });

test("a script answers an event through app.on", async () => {
  const g = nuevo();
  assert.equal((await g.cargar(`app.on("suma", (d) => d.a + d.b)`)).ok, true);
  const r = await g.lanzar("suma", { a: 2, b: 3 });
  assert.ok(r.ok && r.valor === 5 && r.atendido, "sum answered");
  const sin = await g.lanzar("nada");
  assert.ok(sin.ok && !sin.atendido, "unknown event is not an error");
  g.cerrar();
});

test("a script cannot reach process, files or the module system", async () => {
  const g = nuevo();
  await g.cargar(`app.on("mira", () => [typeof process, typeof require, typeof globalThis.fetch, typeof import_, typeof Buffer])`.replace("import_", "setTimeout"));
  const r = await g.lanzar("mira");
  assert.ok(r.ok && JSON.stringify(r.valor) === JSON.stringify(["undefined", "undefined", "undefined", "undefined", "undefined"]), "nothing leaked");
  g.cerrar();
});

test("frozen intrinsics: a script cannot poison Array.prototype", async () => {
  const g = nuevo();
  await g.cargar(`app.on("x", () => { try { Array.prototype.pwn = 1; return "wrote"; } catch { return "frozen"; } })`);
  const r = await g.lanzar("x");
  assert.ok(r.ok && r.valor === "frozen");
  g.cerrar();
});

test("a CPU overrun is cut and reported, and the next call works on a fresh worker", async () => {
  const informes: string[] = [];
  const g = nuevo({ alInforme: (m: string) => informes.push(m) });
  await g.cargar(`app.on("bucle", () => { for (;;) {} }); app.on("ok", () => 1)`);
  const t0 = Date.now();
  const r = await g.lanzar("bucle");
  assert.ok(!r.ok && r.motivo === "cpu", "cut for cpu");
  assert.ok(Date.now() - t0 < 2000, "cut quickly");
  assert.deepEqual(informes, ["cpu"]);
  assert.equal(g.cortes.cpu, 1);
  const otra = await g.lanzar("ok");
  assert.ok(otra.ok && otra.valor === 1, "recovers");
  g.cerrar();
});

test("a script that eats memory dies alone", async () => {
  const g = nuevo({ topeMs: 5000 });
  await g.cargar(`app.on("come", () => { const a = []; for (;;) a.push(new Array(1e5).fill(1)); }); app.on("ok", () => 2)`);
  const r = await g.lanzar("come");
  assert.ok(!r.ok && r.motivo === "memoria", "memory cap: " + JSON.stringify(r));
  const otra = await g.lanzar("ok");
  assert.ok(otra.ok && otra.valor === 2);
  g.cerrar();
});

test("a throwing handler and a throwing top level are reported, not thrown", async () => {
  const g = nuevo();
  await g.cargar(`app.on("mal", () => { throw new Error("boom"); })`);
  const r = await g.lanzar("mal");
  assert.ok(!r.ok && r.motivo === "error" && /boom/.test(r.detalle));
  const h = nuevo();
  const c = await h.cargar(`throw new Error("al cargar")`);
  assert.ok(!c.ok && c.motivo === "error" && /al cargar/.test(c.detalle));
  g.cerrar(); h.cerrar();
});

test("hot reload swaps the code without a new Guion", async () => {
  const g = nuevo();
  await g.cargar(`app.on("v", () => "uno")`);
  assert.equal((await g.lanzar("v") as { valor: unknown }).valor, "uno");
  const v1 = g.version;
  await g.recargar(`app.on("v", () => "dos")`);
  assert.equal((await g.lanzar("v") as { valor: unknown }).valor, "dos");
  assert.equal(g.version, v1 + 1);
  g.cerrar();
});

test("app.log and app.emit reach the host", async () => {
  const lineas: string[] = []; const emitidos: unknown[] = [];
  const g = nuevo({ alRegistrar: (t: string) => lineas.push(t), alEmitir: (n: string, d: unknown) => emitidos.push([n, d]) });
  await g.cargar(`app.on("x", () => { app.log("hola", 3); app.emit("luz", { on: true }); })`);
  await g.lanzar("x");
  assert.deepEqual(lineas, ["hola 3"]);
  assert.deepEqual(emitidos, [["luz", { on: true }]]);
  g.cerrar();
});

// The load budget is the script's top level, not the thread's start (runtime + lockdown): a busy machine must not cut a good script.
const REAL = new URL("../packages/server/src/guion-trabajador.ts", import.meta.url).href;
const tardon = (codigo: string) => new URL("data:text/javascript," + encodeURIComponent(codigo));

test("a worker that is slow to start does not spend the script's load budget", async () => {
  const g = nuevo({ topeCargaMs: 300, trabajador: tardon(`await new Promise((r) => setTimeout(r, 600)); await import(${JSON.stringify(REAL)});`) });
  try {
    const r = await g.cargar(`app.on("x", () => 1)`);
    assert.ok(r.ok, JSON.stringify(r));
    assert.equal(g.cortes.cpu, 0);
    // once it is up, the budget still cuts a top level that never ends
    const bucle = await g.cargar("for (;;) {}");
    assert.ok(!bucle.ok && bucle.motivo === "cpu" && /top level over 300 ms/.test(bucle.detalle), JSON.stringify(bucle));
  } finally { g.cerrar(); }
});

test("a worker that never starts is reported as an error of the engine, not as the script's CPU", async () => {
  const g = nuevo({ arranqueMs: 200, trabajador: tardon("setInterval(() => {}, 1000);") });
  try {
    const r = await g.cargar("1");
    assert.ok(!r.ok && r.motivo === "error" && /did not start in 200 ms/.test(r.detalle), JSON.stringify(r));
    assert.equal(g.cortes.cpu, 0);
  } finally { g.cerrar(); }
});

test("the boot guard published in limits.json is the one the code enforces", () => {
  const lim = JSON.parse(readFileSync(new URL("../limits.json", import.meta.url), "utf8")).limits as { key: string; value: number }[];
  assert.equal(lim.find((e) => e.key === "app_script_boot_ms")?.value, new Guion().arranqueMs);
  assert.equal(lim.find((e) => e.key === "app_script_wall_factor")?.value, GUION_MURO_VECES);
});

// The budgets are the script's CPU: a machine that stalls the thread stretches the wall clock, not the script's work.
const parado = (ms: number) => tardon(`import { parentPort } from "node:worker_threads";
const quieto = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${ms});
parentPort.on("message", (m) => { quieto(); parentPort.postMessage(m.t === "cargar" ? { t: "listo" } : { t: "fin", id: m.id, valor: 1, atendido: true }); });
parentPort.postMessage({ t: "arriba" });`);

test("time the thread spends off the CPU does not count: load and call are not cut", async () => {
  const g = nuevo({ topeMs: 50, topeCargaMs: 60, trabajador: parado(200) });
  try {
    const c = await g.cargar("");
    assert.ok(c.ok, JSON.stringify(c));
    const r = await g.lanzar("x");
    assert.ok(r.ok && r.valor === 1, JSON.stringify(r));
    assert.equal(g.cortes.cpu, 0);
  } finally { g.cerrar(); }
});

test("a stalled thread that still answers about its CPU is cut too, by the wall clock", async () => {
  const g = nuevo({ topeMs: 20, topeCargaMs: 3000, trabajador: parado(2000) });
  try {
    const t0 = performance.now();
    const c = await g.cargar("");
    assert.ok(c.ok, JSON.stringify(c));
    const r = await g.lanzar("x");
    assert.ok(!r.ok && r.motivo === "cpu", JSON.stringify(r));
    assert.ok(performance.now() - t0 < 4000, "cut before its own wait ended twice");
  } finally { g.cerrar(); }
});

// A thread inside one long native call answers nothing, not even a question about its CPU: the wall clock alone has to cut it.
// The call ends on its own after several seconds, so a failing run is slow but never hangs.
const MUDO = "Array.prototype.join.call({ length: 2 ** 28 })";

test("a native call that does not answer is still cut, in a call", { timeout: 60_000 }, async () => {
  const g = nuevo({ topeMs: 50 });
  try {
    assert.ok((await g.cargar(`app.on("mudo", () => { ${MUDO}; }); app.on("ok", () => 1)`)).ok);
    const t0 = performance.now();
    const r = await g.lanzar("mudo");
    const ms = performance.now() - t0;
    assert.ok(!r.ok && r.motivo === "cpu" && ms < 2000, `${JSON.stringify(r)} after ${Math.round(ms)} ms`);
    const otra = await g.lanzar("ok");
    assert.ok(otra.ok && otra.valor === 1, "recovers on a fresh worker");
  } finally { g.cerrar(); }
});

test("a native call that does not answer is still cut, at load", { timeout: 60_000 }, async () => {
  const g = nuevo({ topeCargaMs: 200 });
  try {
    const t0 = performance.now();
    const r = await g.cargar(`${MUDO};`);
    const ms = performance.now() - t0;
    assert.ok(!r.ok && r.motivo === "cpu" && ms < 4000, `${JSON.stringify(r)} after ${Math.round(ms)} ms`);
  } finally { g.cerrar(); }
});

// The wall clock must not blame the script for the host's own stall: an answer already waiting is read first.
test("a host thread stalled past the wall clock does not cut a script that answered", async () => {
  const g = nuevo({ topeMs: 40 });
  try {
    assert.ok((await g.cargar(`app.on("x", () => 1)`)).ok);
    await new Promise((r) => setImmediate(r)); // stall from the check phase: expired timers run before the answer is read
    const r = g.lanzar("x");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 600);
    const v = await r;
    assert.ok(v.ok && v.valor === 1, JSON.stringify(v));
    assert.equal(g.cortes.cpu, 0);
  } finally { g.cerrar(); }
});
