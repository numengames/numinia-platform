import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { COMPACT_AT, FileStorage } from "../packages/server/src/datos.ts";
import { startServer } from "../packages/server/src/server.ts";

const id = "journal";
const features = [serverPart(defineFeature({ id, version: 1, describe: "Test",
  store: { describe: "Test entries", personas: false } }), () => {})];
const entry = (key: string) => JSON.stringify({ v: 1, op: "k", key, value: 1 }) + "\n";
const broken = '{"key":"SYNTHETIC_MARKER",';
function fixture(rest: string) {
  const dir = mkdtempSync(join(tmpdir(), "journal-integrity-"));
  const file = join(dir, `${id}.jsonl`);
  const bytes = Buffer.from(entry("before") + "\n" + rest);
  writeFileSync(file, bytes);
  return { dir, intact() {
    assert.deepEqual(readdirSync(dir), [`${id}.jsonl`]);
    assert.deepEqual(readFileSync(file), bytes);
  } };
}

test("startup rejects internal journal damage without revealing the record or writing files", async () => {
  const { dir, intact } = fixture(broken + "\n" + entry("after"));
  await assert.rejects(async () => {
    const server = await startServer({ host: "127.0.0.1", port: 0, datos: dir, features, log: () => {} });
    await server.close();
  }, (error: Error) => {
    assert.match(error.message, /línea 3/);
    assert.match(error.message, /line 3/);
    assert.doesNotMatch(error.message, /SYNTHETIC_MARKER/);
    return true;
  });
  intact();
});

for (const mode of ["load", "record", "sliced"]) test(`${mode}: damage blocks appends and compaction even after repeated flushes`, async () => {
  const { dir, intact } = fixture(broken + "\n" + entry("after"));
  const logs: string[] = [];
  const db = new FileStorage(dir, line => logs.push(line));
  if (mode === "load") assert.deepEqual(db.load(id)?.store, [["before", 1], ["after", 1]]);
  if (mode === "sliced") assert.equal((await db.prepararPorTramos(features)).ok, false);
  for (let i = 0; i < COMPACT_AT; i++) db.record(id, 1, { op: "k", key: "next", value: i });
  await db.flush();
  db.purgar(id);
  await db.flush();
  intact();
  assert.equal(db.salud().ok, false);
  assert.equal(db.stats.escritas, 0);
  assert.equal(db.stats.compactadas, 0);
  if (mode !== "sliced") assert.match(logs.join(" "), /line 3/);
  assert.doesNotMatch(logs.join(" "), /SYNTHETIC_MARKER/);
});

test("a terminated broken row or an invalid operation is not a torn tail", () => {
  for (const row of [broken + "\n", "garbage", 'null\n', '{"op":"unknown","key":"x"}', '{"op":"k","key":"x"}\n']) {
    const { dir, intact } = fixture(row);
    const result = new FileStorage(dir).preparar(features);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.issues[0].message, /line 3/);
    intact();
  }
});

test("a torn tail survives inspection and does not poison the next strict restart", async () => {
  const { dir, intact } = fixture(broken);
  const db = new FileStorage(dir);
  assert.equal(db.preparar(features).ok, true);
  assert.deepEqual(db.load(id)?.store, [["before", 1]]);
  assert.equal(db.stats.lineasRotas, 1);
  intact();
  db.record(id, 1, { op: "k", key: "after", value: 1 });
  await db.flush();
  const next = new FileStorage(dir);
  assert.equal(next.preparar(features).ok, true);
  assert.deepEqual(next.load(id)?.store, [["before", 1], ["after", 1]]);
});
