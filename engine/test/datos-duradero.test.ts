// A05-M8: saved data reaches the disk in a safe order, and a folder that stops taking writes is told.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { FileStorage } from "../packages/server/src/datos.ts";
import { startServer } from "../packages/server/src/server.ts";
import { carpeta } from "./util/tmp.ts";

/** A simulated disk: it only records what is asked of it; `fail` makes one step throw. */
function disk(t: any) {
  const steps: string[] = [], fail = { at: "" };
  const dir = "/simulado", name = (p: string) => p === dir ? "folder" : p.slice(dir.length + 1);
  const step = (s: string) => { if (s === fail.at) throw new Error(`simulado ${s}`); steps.push(s); };
  const write = async (p: string, text: string, o?: { flush?: boolean }) => {
    step(`${text ? "write" : "empty"} ${name(p)}`); if (o?.flush) step(`fsync ${name(p)}`);
  };
  t.mock.method(fs, "existsSync", () => false);
  t.mock.method(fs, "mkdirSync", () => {});
  t.mock.method(fsp, "writeFile", write);
  t.mock.method(fsp, "appendFile", write);
  t.mock.method(fsp, "rename", async (_: string, to: string) => step(`rename ${name(to)}`));
  t.mock.method(fsp, "open", async (p: string) => ({
    sync: async () => step(`fsync ${name(p)}`), close: async () => {},
    stat: async () => ({ size: 0 }), read: async () => ({ bytesRead: 0 }),
  }));
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  return { dir, steps, fail };
}

test("order: write, fsync, rename, fsync folder, then empty the journal", async (t) => {
  const d = disk(t);
  const a = new FileStorage(d.dir);
  a.record("f", 1, { op: "k", key: "x", value: 1 });
  await a.flush();
  assert.deepEqual(d.steps, ["write f.jsonl", "fsync f.jsonl", "fsync folder"]);
  d.steps.length = 0;
  a.purgar("f"); await a.flush();
  assert.deepEqual(d.steps, ["write f.json.tmp", "fsync f.json.tmp", "rename f.json", "fsync folder", "empty f.jsonl", "fsync f.jsonl"]);
});

test("a folder that cannot be forced to disk keeps the journal", async (t) => {
  const d = disk(t);
  const a = new FileStorage(d.dir);
  a.record("f", 1, { op: "k", key: "x", value: 1 });
  await a.flush();
  d.fail.at = "fsync folder"; a.purgar("f"); await a.flush();
  assert.ok(!d.steps.includes("empty f.jsonl"));
  assert.equal(a.salud().ok, false);
  d.fail.at = ""; await a.flush();
  assert.ok(d.steps.includes("empty f.jsonl"));
  assert.deepEqual(a.salud(), { ok: true, fallos: 1 });
});

test("a folder without permission shows in /health and /metrics within 5 s, and clears", { skip: process.getuid?.() === 0 }, async (t) => {
  const dir = carpeta("duradero-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", datos: dir, log: () => {} });
  t.after(async () => { fs.chmodSync(dir, 0o700); await srv.close(); });
  const get = async (p: string) => fetch(`http://127.0.0.1:${srv.port}${p}`);
  const until = async (ok: boolean) => {
    const start = Date.now();
    for (;;) {
      const r = await get("/health"), h = await r.json() as any;
      assert.equal(r.status, 200);
      assert.deepEqual(Object.keys(h), ["ok", "version", "huella", "conectados", "personas", "agentes", "guardado"]);
      assert.equal(h.ok, true);
      if (h.guardado.ok === ok) return;
      assert.ok(Date.now() - start < 5000, `guardado.ok never became ${ok}`);
      await new Promise((done) => setTimeout(done, 100));
    }
  };
  await until(true);
  const before = srv.metrics().guardado.fallos;
  fs.chmodSync(dir, 0o500);
  await until(false);
  assert.ok(((await (await get("/metrics")).json()) as any).guardado.fallos > before);
  assert.match(await (await get("/metrics.prom")).text(), /^numinia_save_failures_total [1-9]/m);
  fs.chmodSync(dir, 0o700);
  await until(true);
});
