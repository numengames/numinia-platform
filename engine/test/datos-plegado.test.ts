import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { COMPACT_AT, FileStorage } from "../packages/server/src/datos.ts";

const dir = "memory", feature = "datos", snapshot = join(dir, "datos.json"), journal = join(dir, "datos.jsonl");

// Only the disk is fake. Reopen through the real snapshot reader and journal replay after each fault.
function disk(t: TestContext) {
  const files = new Map<string, string>();
  const faults = { fail: "" };
  function check(step: string) {
    if (faults.fail === step) throw Object.assign(new Error(step), { code: "EIO" });
  }
  t.mock.method(fs, "mkdirSync", () => {});
  t.mock.method(fs, "existsSync", (file: string) => files.has(file));
  t.mock.method(fs, "readFileSync", (file: string) => files.get(file));
  t.mock.method(fsp, "open", async (file: string) => {
    if (file === dir) return { sync: async () => {}, close: async () => {} }; // the folder is forced to disk too
    if (!files.has(file)) throw Object.assign(new Error(file), { code: "ENOENT" });
    const bytes = Buffer.from(files.get(file)!);
    return {
      stat: async () => ({ size: bytes.length }), close: async () => {},
      read: async (out: Buffer, offset: number, length: number, pos: number) => ({ bytesRead: bytes.copy(out, offset, pos, pos + length) }),
    };
  });
  t.mock.method(fsp, "appendFile", async (file: string, text: string) => {
    check("append"); files.set(file, (files.get(file) ?? "") + text);
  });
  t.mock.method(fsp, "writeFile", async (file: string, text: string) => {
    check(file === journal ? "truncate" : `write ${file}`); files.set(file, text);
  });
  t.mock.method(fsp, "rename", async (from: string, to: string) => {
    check(`rename ${to}`); files.set(to, files.get(from)!); files.delete(from);
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  return { files, faults };
}

for (const mode of ["purge", "threshold"]) test(`folded ${mode}: a failed append then a failed truncate cannot undo the published snapshot`, async (t) => {
  const { files, faults } = disk(t);
  const a = new FileStorage(dir);
  a.load(feature);
  a.record(feature, 1, { op: "k", key: "anterior", value: 1 });
  a.record(feature, 1, { op: "s", key: "anterior", value: { n: 1 } });
  a.record(feature, 1, { op: "s", key: "vigente", value: { n: 1 } });
  await a.flush();
  a.record(feature, 2, { op: "kd", key: "anterior" });
  a.record(feature, 2, { op: "sd", key: "anterior" });
  a.record(feature, 2, { op: "s", key: "vigente", value: { n: 2 }, at: { x: 1, z: 2 } });
  a.record(feature, 2, { op: "k", key: "vigente", value: 2 });
  if (mode === "purge") a.purgar(feature);
  else for (let i = 0; i < COMPACT_AT; i++) a.record(feature, 2, { op: "k", key: "vigente", value: 2 });
  faults.fail = "append"; await a.flush();
  assert.equal(a.stats.fallos, 1);
  faults.fail = "truncate"; await a.flush();
  assert.equal(a.stats.fallos, 2);
  const expected = { version: 2, store: [["vigente", 2]], state: [["vigente", { value: { n: 2 }, at: { x: 1, z: 2 } }]] };
  assert.deepEqual(JSON.parse(files.get(snapshot)!).store, expected.store);
  assert.deepEqual(new FileStorage(dir).load(feature), expected);
  faults.fail = ""; await a.flush();
  assert.equal(files.get(journal), "");
  assert.deepEqual(new FileStorage(dir).load(feature), expected);
});

test("folded recovery: the replacement journal works over the previous snapshot and the new one", async (t) => {
  const { files, faults } = disk(t);
  const seed = new FileStorage(dir);
  seed.load(feature);
  seed.record(feature, 1, { op: "k", key: "base", value: 1 });
  seed.record(feature, 1, { op: "s", key: "base", value: { n: 1 } });
  seed.purgar(feature); await seed.flush();
  seed.record(feature, 1, { op: "k", key: "diario", value: 2 });
  await seed.flush();
  const a = new FileStorage(dir), before = a.load(feature);
  a.record(feature, 2, { op: "kd", key: "base" });
  a.record(feature, 2, { op: "sd", key: "base" });
  a.record(feature, 2, { op: "k", key: "diario", value: 3 });
  a.purgar(feature);
  const after = { version: 2, state: [], store: [["diario", 3]] };
  const steps = [
    ["append", before], [`write ${journal}.tmp`, before], [`rename ${journal}`, before],
    [`write ${snapshot}.tmp`, after], [`rename ${snapshot}`, after], ["truncate", after],
  ] as const;
  for (const [i, [step, expected]] of steps.entries()) {
    faults.fail = step; await a.flush();
    assert.equal(a.stats.fallos, i + 1, step);
    assert.deepEqual(new FileStorage(dir).load(feature), expected, step);
  }
  faults.fail = ""; await a.flush();
  assert.equal(files.get(journal), "");
  assert.deepEqual(new FileStorage(dir).load(feature), after);
});

test("purge: a change arriving during the flush must not put the snapshot ahead of the journal", async (t) => {
  const { files, faults } = disk(t);
  const a = new FileStorage(dir);
  a.load(feature);
  a.record(feature, 1, { op: "k", key: "clave", value: 1 });
  a.purgar(feature);
  faults.fail = "truncate";
  const first = a.flush();
  a.record(feature, 1, { op: "kd", key: "clave" });
  await first;
  assert.equal(a.stats.fallos, 1);
  assert.deepEqual(new FileStorage(dir).load(feature)?.store, JSON.parse(files.get(snapshot)!).store);
  faults.fail = ""; await a.flush();
  assert.deepEqual(new FileStorage(dir).load(feature)?.store, []);
});

for (const [mode, op] of [["purge", "kd"], ["threshold", "sd"]] as const) test(`folded ${mode}: the last delete keeps its version if the snapshot fails`, async (t) => {
  const { files, faults } = disk(t);
  const a = new FileStorage(dir), key = "ultima";
  a.load(feature);
  if (op === "kd") a.record(feature, 1, { op: "k", key, value: 7 });
  else a.record(feature, 1, { op: "s", key, value: { n: 7 } });
  await a.flush();
  if (mode === "threshold") for (let i = 1; i < COMPACT_AT; i++) a.record(feature, 2, { op: "s", key, value: { n: i } });
  a.record(feature, 2, { op, key });
  if (mode === "purge") a.purgar(feature);
  faults.fail = "append"; await a.flush();
  assert.equal(new FileStorage(dir).load(feature)?.version, 1);
  faults.fail = `write ${snapshot}.tmp`; await a.flush();
  assert.equal(a.stats.fallos, 2);
  const empty = { version: 2, state: [], store: [] };
  assert.deepEqual(new FileStorage(dir).load(feature), empty);
  const line = JSON.parse(files.get(journal)!);
  assert.deepEqual(line, { t: line.t, v: 2, op, key });
  faults.fail = ""; await a.flush();
  assert.equal(files.get(journal), "");
  assert.deepEqual(new FileStorage(dir).load(feature), empty);
});

for (const [overlap, fault, tail] of [
  [true, `write ${snapshot}.tmp`, true], [true, "truncate", true],
  [false, "truncate", false], [false, "truncate", true],
] as const) test(`order: persisted reinsertion, overlap=${overlap}, fault=${fault}, trailing insert=${tail}`, async (t) => {
  const { files, faults } = disk(t);
  const a = new FileStorage(dir);
  a.load(feature);
  const entry = (n: number) => ({ value: { n }, at: { x: n, z: -n } });
  for (const key of ["a", "b", "gone"]) {
    a.record(feature, 1, { op: "s", key, ...entry(1) });
    a.record(feature, 1, { op: "k", key, value: 1 });
  }
  a.purgar(feature); await a.flush();
  const previous = files.get(snapshot);
  a.record(feature, 2, { op: "s", key: "new", ...entry(2) });
  a.record(feature, 2, { op: "k", key: "new", value: 2 });
  a.record(feature, 2, { op: "sd", key: "a" });
  a.record(feature, 2, { op: "kd", key: "b" });
  a.record(feature, 2, { op: "s", key: "a", ...entry(3) });
  a.record(feature, 2, { op: "k", key: "b", value: 3 });
  a.record(feature, 2, { op: "sd", key: "gone" });
  a.record(feature, 2, { op: "kd", key: "gone" });
  if (tail) {
    a.record(feature, 2, { op: "s", key: "last", ...entry(4) });
    a.record(feature, 2, { op: "k", key: "last", value: 4 });
  }
  await a.flush();
  const expected = {
    version: 2,
    state: [["b", entry(1)], ["new", entry(2)], ["a", entry(3)], ...(tail ? [["last", entry(4)]] : [])],
    store: [["a", 1], ["new", 2], ["b", 3], ...(tail ? [["last", 4]] : [])],
  };
  const reopen = () => new FileStorage(dir).load(feature);
  assert.deepEqual(reopen(), expected, "already acknowledged before compaction");
  faults.fail = fault;
  a.purgar(feature);
  const writing = a.flush();
  if (overlap) a.record(feature, 2, { op: "k", key: "b", value: 3 });
  await writing;
  assert.equal(a.stats.fallos, 1);
  assert.equal(files.get(snapshot) === previous, fault !== "truncate");
  assert.ok(files.get(journal));
  assert.deepEqual(reopen(), expected, "after interruption");
  faults.fail = ""; await a.flush();
  assert.equal(files.get(journal), "");
  assert.deepEqual(reopen(), expected, "after retry");
});

test("order: a first snapshot must survive a failed truncate even without a previous snapshot", async (t) => {
  const { faults } = disk(t);
  const a = new FileStorage(dir);
  a.load(feature);
  a.record(feature, 1, { op: "k", key: "a", value: 1 });
  a.record(feature, 1, { op: "kd", key: "a" });
  a.record(feature, 1, { op: "k", key: "a", value: 2 });
  a.record(feature, 1, { op: "k", key: "b", value: 3 });
  faults.fail = "truncate";
  a.purgar(feature); await a.flush();
  assert.equal(a.stats.fallos, 1);
  assert.deepEqual(new FileStorage(dir).load(feature)?.store, [["a", 2], ["b", 3]]);
});

test("order: an interrupted threshold fold keeps the same mesh candidates", async (t) => {
  const { construirMalla, MALLA_OBJETOS_MAX } = await import("../packages/server/src/colision-mundo.ts");
  const { faults } = disk(t);
  const a = new FileStorage(dir);
  a.load(feature);
  const mesh = (i: number) => ({ colision: "malla", modelo: i.toString(16).padStart(64, "0") });
  const candidates = async () => {
    const seen: string[] = [];
    const state = new FileStorage(dir).load(feature)!.state;
    assert.deepEqual(state.map(([key]) => key), stored, "the fold keeps the state in the order it was written");
    const build = construirMalla((id) => { seen.push(id); return null; });
    await build(state.map<[string, Record<string, unknown>]>(([key, v]) => [key, v.value]));
    return seen;
  };
  for (let i = 1; i <= MALLA_OBJETOS_MAX + 1; i++) a.record(feature, 1, { op: "s", key: `o${i}`, value: mesh(i) });
  a.purgar(feature); await a.flush();
  a.record(feature, 1, { op: "sd", key: "o1" });
  a.record(feature, 1, { op: "s", key: "o1", value: mesh(1) });
  const update = () => a.record(feature, 1, { op: "k", key: "same", value: 1 });
  for (let i = 2; i < COMPACT_AT - 1; i++) update();
  await a.flush();
  // stored order: o1 last, it was deleted and written again; the candidates go by key, whatever that order is
  const stored = [...Array.from({ length: MALLA_OBJETOS_MAX }, (_, i) => `o${i + 2}`), "o1"];
  const expected = [...stored].sort().slice(0, MALLA_OBJETOS_MAX).map((key) => mesh(Number(key.slice(1))).modelo);
  assert.deepEqual(await candidates(), expected);
  faults.fail = `write ${snapshot}.tmp`;
  update(); const writing = a.flush(); update(); await writing;
  assert.equal(a.stats.fallos, 1);
  assert.deepEqual(await candidates(), expected);
  faults.fail = ""; await a.flush();
  assert.deepEqual(await candidates(), expected);
});
