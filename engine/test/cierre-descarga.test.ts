// Stopping with a download still open: what the world keeps goes to disk BEFORE waiting for that request, a change that
// arrives meanwhile is written too, and the exit code is 0 only when the save is confirmed. Synthetic data only: temp
// folders, a file of zeros, loopback and ephemeral ports. The reader that never reads is a bare TCP socket, paused.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { connect } from "node:net";
import type { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import { startServer } from "../packages/server/src/server.ts";
import { presentado } from "./presentarse.ts";

const MAIN = new URL("../packages/server/src/main.ts", import.meta.url).pathname;
const HASH = "ab".repeat(32), PESO = 64 * 1024 * 1024; // far more than the socket buffers of both ends hold
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const hasta = async (cond: () => boolean, ms: number, que: string) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) assert.fail(`timeout waiting for ${que}`); await sleep(10); } };
const leer = (f: string) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };

/** A temp world whose uploads hold one big (sparse) file. */
function mundo(t: TestContext): { raiz: string; datos: string; activos: string } {
  const raiz = fs.mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "cierre-descarga-")), datos = join(raiz, "datos"), activos = join(datos, "activos");
  fs.mkdirSync(activos, { recursive: true });
  fs.writeFileSync(join(activos, `${HASH}.mp4`), ""); fs.truncateSync(join(activos, `${HASH}.mp4`), PESO);
  t.after(() => { fs.chmodSync(datos, 0o700); fs.rmSync(raiz, { recursive: true, force: true }); });
  return { raiz, datos, activos };
}

/** Ask for the big file, take the first bytes and stop reading: the server's answer stays open. */
async function descarga(t: TestContext, port: number): Promise<{ s: Socket; cerrada: () => boolean }> {
  const s = connect(port, "127.0.0.1"); let fin = false, cabecera = "";
  s.on("error", () => {}); s.on("close", () => { fin = true; });
  t.after(() => { s.destroy(); });
  s.write(`GET /a/${HASH}.mp4 HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n`);
  await new Promise<void>((r) => s.once("data", (d) => { cabecera = d.toString("latin1"); s.pause(); r(); }));
  assert.match(cabecera, /^HTTP\/1\.1 200 /);
  return { s, cerrada: () => fin };
}

test("close: the save does not wait for the download, a late change is written too, and the download is cut", { timeout: 20_000 }, async (t) => {
  const { datos, activos } = mundo(t), f = join(datos, "prueba.jsonl");
  const srv = await startServer({ port: 0, host: "127.0.0.1", datos, subidas: activos, log: () => {}, statsMs: 60_000, sampleMs: 60_000 }); // no periodic save: only `close` writes
  await descarga(t, srv.port);
  srv.datos!.record("prueba", 1, { op: "k", key: "antes", value: 1 });
  let cerrado = false; const t0 = Date.now();
  const cierre = srv.close().then(() => { cerrado = true; });
  await hasta(() => leer(f).includes('"antes"'), 800, "the save, with the download open");
  assert.equal(cerrado, false, "still waiting for the download");
  assert.equal(srv.guardado(), false, "not confirmed until the last write");
  srv.datos!.record("prueba", 1, { op: "k", key: "tarde", value: 2 }); // what a request still open may change
  await cierre;
  assert.ok(Date.now() - t0 < 1900, `closed in ${Date.now() - t0} ms, inside the 2 s of main.ts`);
  assert.equal(srv.guardado(), true);
  assert.deepEqual(leer(f).trim().split("\n").map((l) => JSON.parse(l).key), ["antes", "tarde"], "both once, in order");
});

test("close: a write already in flight and the one of the close do not step on each other", { timeout: 20_000 }, async (t) => {
  const { datos, activos } = mundo(t);
  const srv = await startServer({ port: 0, host: "127.0.0.1", datos, subidas: activos, log: () => {}, statsMs: 60_000, sampleMs: 60_000 });
  await descarga(t, srv.port);
  for (let i = 0; i < 50; i++) srv.datos!.record("prueba", 1, { op: "k", key: `k${i}`, value: i });
  void srv.datos!.flush(); // the sampler's, not awaited
  for (let i = 50; i < 100; i++) srv.datos!.record("prueba", 1, { op: "k", key: `k${i}`, value: i });
  await srv.close();
  assert.deepEqual(leer(join(datos, "prueba.jsonl")).trim().split("\n").map((l) => JSON.parse(l).value), Array.from({ length: 100 }, (_, i) => i));
});

/** main.ts as a child on a temp world. */
async function motor(t: TestContext, raiz: string, node: string[] = []) {
  const p = spawn(process.execPath, [...node, MAIN], { stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH ?? "", HOME: raiz, TMPDIR: process.env.TMPDIR ?? tmpdir(), MOTOR_MUNDO: raiz, PORT: "0", HOST: "127.0.0.1", SIN_FUNCIONES: "1", MOTOR_SECRET: "t".repeat(32), MOTOR_ADMIN: "a".repeat(24) } });
  t.after(() => { p.kill("SIGKILL"); });
  let log = ""; p.stdout.on("data", (d) => { log += d; }); p.stderr.on("data", (d) => { log += d; });
  const salida = new Promise<{ code: number | null; signal: string | null }>((r) => p.once("exit", (code, signal) => r({ code, signal })));
  const puerto = () => Number(/\[instancia\] ws:\/\/127\.0\.0\.1:(\d+)/.exec(log)?.[1] ?? 0);
  await hasta(() => puerto() > 0, 10_000, "the server");
  return { p, salida, port: puerto(), log: () => log };
}
/** A guest inside the world: where they stand is written when the server stops. */
async function visita(t: TestContext, port: number): Promise<void> {
  const ws = presentado(new WebSocket(`ws://127.0.0.1:${port}/`)); ws.on("error", () => {});
  t.after(() => { ws.terminate(); });
  await new Promise<void>((r) => ws.once("open", () => r()));
  await sleep(300); // it has said who it is and the world has placed it
}

test("SIGTERM with a download open: the guest's place is on disk while it is still open, then exit 0", { timeout: 30_000 }, async (t) => {
  const { raiz, datos } = mundo(t), m = await motor(t, raiz);
  await visita(t, m.port);
  await descarga(t, m.port);
  const antes = leer(join(datos, "sesion.jsonl")).length, t0 = Date.now();
  m.p.kill("SIGTERM");
  await hasta(() => leer(join(datos, "sesion.jsonl")).length > antes, 800, "the place saved");
  assert.equal(m.p.exitCode, null, "saved before leaving, not while leaving");
  assert.deepEqual(await m.salida, { code: 0, signal: null }, m.log());
  assert.ok(Date.now() - t0 < 2500);
});

test("SIGTERM when the data folder refuses writes: exit 1 and it says so", { timeout: 30_000, skip: process.getuid?.() === 0 ? "root ignores permissions" : false }, async (t) => {
  const { raiz, datos } = mundo(t), m = await motor(t, raiz);
  await visita(t, m.port);
  for (const f of fs.readdirSync(datos)) if (f.endsWith(".jsonl")) fs.chmodSync(join(datos, f), 0o400);
  fs.chmodSync(datos, 0o500);
  m.p.kill("SIGTERM");
  assert.deepEqual(await m.salida, { code: 1, signal: null }, m.log());
  assert.match(m.log(), /SIN confirmar/);
});

test("SIGTERM when a write never ends: exit 1 at the 2 s ceiling, never a false 0", { timeout: 30_000 }, async (t) => {
  const { raiz } = mundo(t), traba = join(raiz, "traba.mjs");
  fs.writeFileSync(traba, 'import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";\nfs.promises.appendFile = () => new Promise(() => {}); syncBuiltinESMExports();\n');
  const m = await motor(t, raiz, ["--import", traba]);
  await visita(t, m.port);
  const t0 = Date.now();
  m.p.kill("SIGTERM");
  assert.deepEqual(await m.salida, { code: 1, signal: null }, m.log());
  assert.ok(Date.now() - t0 >= 1900 && Date.now() - t0 < 3500, `left after ${Date.now() - t0} ms`);
  assert.match(m.log(), /SIN confirmar/);
});
