import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { migrar } from "../packages/cli/src/migrate.ts";
import { startServer } from "../packages/server/src/server.ts";
import { lockWorld } from "../packages/server/src/world-lock.ts";

function fixture() {
  const base = mkdtempSync(join(tmpdir(), "world-lock-"));
  const root = join(base, "source"), data = join(root, "datos"), copy = join(base, "copy");
  mkdirSync(data, { recursive: true });
  writeFileSync(join(data, "state.bin"), Buffer.from([0, 10, 255]));
  return { root, copy, options: { datos: data, host: "127.0.0.1", port: 0, log: () => {} } };
}
const state = (root: string) => readFileSync(join(root, "datos", "state.bin"));
const cli = (...args: string[]) => spawnSync(process.execPath, ["packages/cli/src/migrate.ts", ...args], { encoding: "utf8", timeout: 30000 });

test("server owns the source from startup through close; CLI cannot copy via an alias", async () => {
  const { root, options, copy } = fixture(), before = state(root);
  const alias = `${root}-alias`;
  symlinkSync(root, alias, "junction");
  const starting = startServer(options);
  const blocked = assert.rejects(migrar(root, null), /World in use/);
  const server = await starting;
  try {
    await blocked;
    const result = cli(alias, copy);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /World in use.*Mundo en uso/);
    assert.equal(existsSync(copy), false);
    assert.deepEqual(state(root), before);
    const closing = server.close();
    await assert.rejects(migrar(root, copy), /World in use/);
    await closing;
  } finally { await server.close(); }
  const result = cli(root, copy);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.deepEqual(state(copy), before);
  assert.deepEqual(state(root), before);
});

test("migration wins the opposite startup race and excludes executable bootstrap before seeding", async () => {
  const { root, options, copy } = fixture();
  await Promise.all([migrar(root, copy), assert.rejects(startServer({ ...options, mundo: root }), /World in use/)]);
  const release = await lockWorld(root);
  try {
    const result = spawnSync(process.execPath, ["packages/server/src/main.ts"], {
      env: { ...process.env, MOTOR_MUNDO: root, HOST: "127.0.0.1", PORT: "0" }, encoding: "utf8", timeout: 30000,
    });
    assert.match(result.stderr, /World in use/);
    assert.deepEqual(readdirSync(root), ["datos"]);
  } finally { release(); }
});

test("failed bind and failed migration release ownership; a pending journal survives close and copy", async () => {
  const { root, options, copy } = fixture();
  const other = await startServer(fixture().options);
  try { await assert.rejects(startServer({ ...options, port: other.port }), /EADDRINUSE/); }
  finally { await other.close(); }
  await assert.rejects(migrar(root, root), /already exists/);
  const server = await startServer(options);
  try {
    server.datos!.load("sample");
    server.datos!.record("sample", 1, { op: "k", key: "score", value: 42 });
  } finally { await server.close(); }
  const journal = (dir: string) => readFileSync(join(dir, "datos", "sample.jsonl"), "utf8");
  const saved = journal(root);
  assert.match(saved, /score/);
  await migrar(root, copy);
  assert.equal(journal(copy), saved);
  assert.equal(journal(root), saved);
});

test("abrupt owner death needs no stale lock cleanup", async () => {
  const { root, copy } = fixture();
  const result = spawnSync(process.execPath, ["test/fixtures/world-lock-exit.ts", root], { timeout: 30000, encoding: "utf8" });
  assert.equal(result.status, 73, result.stderr);
  await migrar(root, copy);
  assert.deepEqual(state(copy), state(root));
});
