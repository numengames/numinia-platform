// H2: a world that stays empty sleeps, and leaves cleanly. Unit: the timer, its cancellation, the race, the parent's order.
// End to end: packages/server/src/main.ts as a child process (loopback, ephemeral port): MOTOR_VACIO_MIN, the IPC contract,
// SIGTERM, the parent going away. Times are fractions of a minute; nothing here waits more than a few seconds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import { WebSocket } from "ws";
import { crearDormir, leerVacioMin } from "../packages/server/src/dormir.ts";
import type { MensajeDormir } from "../packages/server/src/dormir.ts";
import { presentado } from "./presentarse.ts";
import { carpeta as tmp } from "./util/tmp.ts";
import { sleep } from "./util/base.ts";

const MAIN = new URL("../packages/server/src/main.ts", import.meta.url).pathname;

test("H2 leerVacioMin: unset, empty and 0 are off; fractions are minutes; junk is refused with what to write", () => {
  for (const v of [undefined, "", "  ", "0", "0.0"]) assert.deepEqual(leerVacioMin(v), { ok: true, minutos: 0 }, String(v));
  assert.deepEqual(leerVacioMin("5"), { ok: true, minutos: 5 });
  assert.deepEqual(leerVacioMin(" 0.5 "), { ok: true, minutos: 0.5 });
  for (const v of ["-1", "abc", "1e3", "5 min", "99999999", "NaN"]) {
    const r = leerVacioMin(v);
    assert.equal(r.ok, false, v);
    if (!r.ok) assert.match(r.error, /MOTOR_VACIO_MIN/);
  }
});

type Banco = { n: number; salidas: string[]; enviados: MensajeDormir[]; sleep: ReturnType<typeof crearDormir> };
const banco = (minutos: number, empieza = 0, sondeoMs = 0): Banco => {
  const b = { n: empieza, salidas: [] as string[], enviados: [] as MensajeDormir[] } as Banco;
  b.sleep = crearDormir({ minutos, ocupados: () => b.n, salir: (m) => b.salidas.push(m), enviar: (m) => b.enviados.push(m), sondeoMs });
  return b;
};

test("H2 timeout: empty from the start for the whole time → leaves once, not before", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const b = banco(0.005); // 300 ms
  const t0 = Date.now(); b.sleep.iniciar();
  t.mock.timers.tick(150); assert.deepEqual(b.salidas, [], "not yet");
  t.mock.timers.tick(300); assert.deepEqual(b.salidas, ["vacio"]);
  assert.ok(Date.now() - t0 >= 290, "never earlier than the minutes asked");
  assert.deepEqual(b.enviados, [{ tipo: "ocupacion", ocupados: 0 }], "ready: told once");
  b.sleep.parar();
});

test("H2 cancel: someone arrives before the end → no exit; the clock restarts from their last departure", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const b = banco(0.005); b.sleep.iniciar();
  t.mock.timers.tick(150); b.n = 1; b.sleep.cambio(1);
  t.mock.timers.tick(500); assert.deepEqual(b.salidas, [], "occupied past the original deadline: still here");
  b.n = 0; const sale = Date.now(); b.sleep.cambio(0);
  t.mock.timers.tick(150); assert.deepEqual(b.salidas, [], "counted from the departure, not from the start");
  t.mock.timers.tick(300); assert.deepEqual(b.salidas, ["vacio"]);
  assert.ok(Date.now() - sale >= 290);
  assert.deepEqual(b.enviados, [{ tipo: "ocupacion", ocupados: 0 }, { tipo: "ocupacion", ocupados: 1 }, { tipo: "ocupacion", ocupados: 0 }]);
  b.sleep.parar();
});

test("H2 a short visit in and out: the clock restarts (the sleep never cuts the visit's neighbours short)", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const b = banco(0.005); b.sleep.iniciar();
  t.mock.timers.tick(200); b.n = 1; b.sleep.cambio(1); b.n = 0; b.sleep.cambio(0); // in and out, nothing between
  t.mock.timers.tick(200); assert.deepEqual(b.salidas, [], "only 200 ms since the last departure");
  t.mock.timers.tick(250); assert.deepEqual(b.salidas, ["vacio"]);
  b.sleep.parar();
});

test("H2 race: a visit not announced is caught by the check at the deadline (the count is re-read, never cached)", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const b = banco(0.005); b.sleep.iniciar();
  t.mock.timers.tick(100); b.n = 1; // no cambio(): the hook never said
  t.mock.timers.tick(300); assert.deepEqual(b.salidas, [], "the deadline came, the count said 1: stay");
  assert.ok(b.enviados.some((m) => m.tipo === "ocupacion" && m.ocupados === 1), "and the parent hears the new count");
  b.n = 0; b.sleep.cambio();
  t.mock.timers.tick(450); assert.deepEqual(b.salidas, ["vacio"]);
  b.sleep.parar();
});

test("H2 safety net: with the poll on, a change nobody announced is still told and cancels", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const b = banco(0.005, 0, 50); b.sleep.iniciar();
  t.mock.timers.tick(100); b.n = 2;
  t.mock.timers.tick(150);
  assert.deepEqual(b.enviados.at(-1), { tipo: "ocupacion", ocupados: 2 });
  b.sleep.parar();
});

test("H2 disabled (0): never leaves by itself; the parent's order still works", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const b = banco(0); b.sleep.iniciar();
  t.mock.timers.tick(300); assert.deepEqual(b.salidas, []);
  b.sleep.mensaje({ tipo: "dormir" });
  assert.deepEqual(b.salidas, ["dormir"]);
  b.sleep.parar();
});

test("H2 dormir: obeyed only while empty; occupied → «ocupado» with the count; no leaving after a late arrival", async () => {
  const b = banco(0); b.sleep.iniciar();
  b.n = 3; b.sleep.mensaje({ tipo: "dormir" }); // the arrival came before the order is read: the hook may not have run yet
  assert.deepEqual(b.salidas, []);
  assert.deepEqual(b.enviados.filter((m) => m.tipo === "ocupado"), [{ tipo: "ocupado", ocupados: 3 }]);
  b.n = 0; b.sleep.mensaje({ tipo: "dormir" });
  assert.deepEqual(b.salidas, ["dormir"]);
  b.n = 1; b.sleep.mensaje({ tipo: "dormir" }); b.sleep.cambio();
  assert.deepEqual(b.salidas, ["dormir"], "leaving is decided once");
  b.sleep.parar();
});

test("H2 anything that is not the order is ignored; a count that fails counts as occupied", async () => {
  const b = banco(0); b.sleep.iniciar();
  for (const m of [null, undefined, 7, "dormir", {}, { tipo: "otra" }, { tipo: "ocupacion", ocupados: 0 }, []]) b.sleep.mensaje(m);
  assert.deepEqual(b.salidas, []);
  const salidas: string[] = [];
  const roto = crearDormir({ minutos: 0, ocupados: () => { throw new Error("boom"); }, salir: (m) => salidas.push(m) });
  roto.iniciar(); roto.mensaje({ tipo: "dormir" });
  assert.deepEqual(salidas, [], "on a doubt, stay awake");
  b.sleep.parar(); roto.parar();
});

// ---- the real entry point as a child process -------------------------------------------------------------------------------
type Hijo = { p: ChildProcess; msgs: any[]; log: string[]; puerto: Promise<number>; salida: Promise<{ code: number | null; signal: string | null }>; fin: () => void };
function arrancar(env: Record<string, string>, ipc = true): Hijo {
  const base = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", TMPDIR: process.env.TMPDIR ?? tmpdir(), MOTOR_MUNDO: tmp("dormir-mundo-"), PORT: "0", HOST: "127.0.0.1", SIN_FUNCIONES: "1", MOTOR_SECRET: "t".repeat(32), MOTOR_ADMIN: "a".repeat(24) };
  const p = spawn(process.execPath, [MAIN], { env: { ...base, ...env }, stdio: ipc ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"] });
  const msgs: any[] = [], log: string[] = [];
  p.on("message", (m) => msgs.push(m));
  let res!: (n: number) => void; const puerto = new Promise<number>((r) => { res = r; });
  const leer = (d: Buffer) => { for (const l of d.toString().split("\n")) { if (!l) continue; log.push(l); const m = /\[instancia\] ws:\/\/127\.0\.0\.1:(\d+)/.exec(l); if (m) res(Number(m[1])); } };
  p.stdout!.on("data", leer); p.stderr!.on("data", leer);
  const salida = new Promise<{ code: number | null; signal: string | null }>((r) => p.once("exit", (code, signal) => r({ code, signal })));
  return { p, msgs, log, puerto, salida, fin: () => { if (p.exitCode === null && p.signalCode === null) p.kill("SIGKILL"); } };
}
const hasta = async (cond: () => boolean, ms: number, que: string) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) assert.fail(`timeout waiting for ${que}`); await sleep(50); } };
const entrar = (puerto: number) => new Promise<WebSocket>((ok, ko) => { const ws = presentado(new WebSocket(`ws://127.0.0.1:${puerto}/`)); ws.once("open", () => ok(ws)); ws.once("error", ko); });
const cerrado = (ws: WebSocket) => new Promise<void>((r) => { if (ws.readyState === ws.CLOSED) return r(); ws.once("close", () => r()); ws.close(); });

test("H2 e2e: ready tells the count; a visit cancels the timeout; leaving restarts it; then exit code 0", { timeout: 40_000 }, async () => {
  const h = arrancar({ MOTOR_VACIO_MIN: "0.1" }); // 6 s
  try {
    const port = await h.puerto; const t0 = Date.now();
    await hasta(() => h.msgs.length > 0, 3000, "the ready message");
    assert.deepEqual(h.msgs[0], { tipo: "ocupacion", ocupados: 0, puerto: port });
    await sleep(1500);
    const ws = await entrar(port);
    await hasta(() => h.msgs.some((m) => m.tipo === "ocupacion" && m.ocupados === 1), 3000, "occupancy 1 told");
    await sleep(Math.max(0, 6000 - (Date.now() - t0)) + 1500); // past the original deadline
    assert.equal(h.p.exitCode, null, "occupied past the deadline: the world stays");
    await cerrado(ws); const sale = Date.now();
    await hasta(() => h.msgs.at(-1)?.ocupados === 0, 3000, "occupancy 0 told");
    await sleep(2500); assert.equal(h.p.exitCode, null, "the clock restarted at the departure");
    const r = await h.salida;
    assert.deepEqual(r, { code: 0, signal: null });
    assert.ok(Date.now() - sale >= 5000, `left ${Date.now() - sale} ms after the departure`);
    assert.match(h.log.join("\n"), /\[dormir\]/);
  } finally { h.fin(); }
});

test("H2 e2e: the parent's «dormir» is obeyed when empty, refused with «ocupado» when someone is in", { timeout: 30_000 }, async () => {
  const h = arrancar({}); // MOTOR_VACIO_MIN unset: only the order can put it to sleep
  try {
    const port = await h.puerto;
    await hasta(() => h.msgs.length > 0, 3000, "ready");
    const ws = await entrar(port);
    h.p.send({ tipo: "dormir" });
    await hasta(() => h.msgs.some((m) => m.tipo === "ocupado"), 3000, "ocupado");
    assert.deepEqual(h.msgs.find((m) => m.tipo === "ocupado"), { tipo: "ocupado", ocupados: 1, puerto: port });
    await sleep(300); assert.equal(h.p.exitCode, null);
    await cerrado(ws);
    await hasta(() => h.msgs.at(-1)?.ocupados === 0, 3000, "empty again");
    h.p.send({ tipo: "dormir" });
    assert.deepEqual(await h.salida, { code: 0, signal: null });
  } finally { h.fin(); }
});

test("H2 e2e: no MOTOR_VACIO_MIN and no channel → no sleep and no messages; SIGTERM leaves cleanly with 0", { timeout: 30_000 }, async () => {
  const h = arrancar({}, false);
  try {
    await h.puerto; await sleep(2500);
    assert.equal(h.p.exitCode, null, "off by default");
    assert.equal(h.msgs.length, 0);
    h.p.kill("SIGTERM");
    assert.deepEqual(await h.salida, { code: 0, signal: null });
  } finally { h.fin(); }
});

test("H2 e2e: a channel but MOTOR_VACIO_MIN=0 stays up; the parent disconnecting leaves (no orphan world)", { timeout: 30_000 }, async () => {
  const h = arrancar({ MOTOR_VACIO_MIN: "0" });
  try {
    await h.puerto; await hasta(() => h.msgs.length > 0, 3000, "ready");
    await sleep(1500); assert.equal(h.p.exitCode, null);
    h.p.disconnect();
    assert.deepEqual(await h.salida, { code: 0, signal: null });
  } finally { h.fin(); }
});

test("H2 e2e: a bad MOTOR_VACIO_MIN stops the start with what to write", { timeout: 20_000 }, async () => {
  const h = arrancar({ MOTOR_VACIO_MIN: "pronto" }, false);
  try {
    const r = await h.salida;
    assert.equal(r.code, 1);
    assert.match(h.log.join("\n"), /MOTOR_VACIO_MIN=pronto/);
  } finally { h.fin(); }
});
