import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { FileStorage } from "../packages/server/src/datos.ts";
import { importarMundo } from "../packages/server/src/mundo-zip.ts";
import { startServer } from "../packages/server/src/server.ts";

const feature = "privatefixture", key = "hiddenkey", value = "hiddenvalue";
const privateText = /privatefixture|hiddenkey|hiddenvalue|save-test-|\.jsonl|EISDIR/;

test("a real append failure blocks ZIP until the retried value is saved and recoverable", async t => {
  const root = mkdtempSync(join(tmpdir(), "save-test-")), dir = join(root, "datos");
  mkdirSync(dir);
  const admin = "synthetic-test-only-not-a-real-code", logs: string[] = [];
  const server = await startServer({ host: "127.0.0.1", port: 0, datos: dir, admin, idioma: "es", sampleMs: 60_000,
    log: line => { if (line.startsWith("[datos]")) logs.push(line); } });
  t.after(async () => { await server.close(); });
  const db = server.datos!, base = `http://127.0.0.1:${server.port}`;
  const download = () => fetch(`${base}/mundo/zip`, { headers: { authorization: `Bearer ${admin}` } });
  const health = async (ok: boolean, failures: number) => {
    for (const path of ["/health", "/metrics"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      const text = await response.text();
      assert.doesNotMatch(text, privateText);
      assert.deepEqual(JSON.parse(text).guardado, path === "/health" ? { ok } : { ok, fallos: failures });
    }
  };
  db.record(feature, 1, { op: "k", key, value: "old" });
  await db.flush();
  await health(true, 0);
  const journal = join(dir, feature + ".jsonl"), saved = join(root, "original");
  renameSync(journal, saved);
  mkdirSync(journal); // appendFile fails even for a privileged test process
  db.record(feature, 1, { op: "k", key, value });
  for (const fallos of [1, 2]) {
    const response = await download();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("content-disposition"), null);
    assert.match(response.headers.get("content-type")!, /^application\/json/);
    assert.doesNotMatch(await response.text(), privateText);
    await db.sondear(); // a healthy folder does not confirm the failed journal
    assert.deepEqual(db.salud(), { ok: false, fallos, active: { probe: false, journal: 1, snapshot: 0, integrity: 0 } });
    await health(false, fallos);
  }
  assert.deepEqual(logs, ["[datos] operation=journal error=EISDIR"]);
  renameSync(journal, join(root, "obstruction"));
  renameSync(saved, journal);
  await health(false, 2);
  const response = await download();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/zip");
  const archive = join(root, "copy.zip"), target = join(root, "restored");
  writeFileSync(archive, Buffer.from(await response.arrayBuffer()));
  await importarMundo(archive, target);
  assert.deepEqual(new FileStorage(join(target, "datos")).load(feature)?.store, [[key, value]]);
  await health(true, 2);
  assert.deepEqual(logs, ["[datos] operation=journal error=EISDIR", "[datos] storage=recovered"]);
});

test("probe recovery alone cannot clear a failed snapshot", async () => {
  const dir = mkdtempSync(join(tmpdir(), "save-test-")), logs: string[] = [];
  const db = new FileStorage(dir, line => logs.push(line));
  const probe = join(dir, ".sonda"), tmp = join(dir, feature + ".json.tmp");
  mkdirSync(probe); mkdirSync(tmp);
  db.record(feature, 1, { op: "k", key, value });
  db.purgar(feature);
  await db.flush(); await db.sondear();
  assert.deepEqual(db.salud().active, { probe: true, journal: 0, snapshot: 1, integrity: 0 });
  renameSync(probe, join(dir, "old-probe"));
  await db.sondear();
  assert.deepEqual(db.salud().active, { probe: false, journal: 0, snapshot: 1, integrity: 0 });
  assert.equal(logs.length, 2);
  renameSync(tmp, join(dir, "old-tmp"));
  await db.flush(); await db.sondear();
  assert.deepEqual(db.salud(), { ok: true, fallos: 2 });
  assert.deepEqual(logs, ["[datos] operation=snapshot error=EISDIR", "[datos] operation=probe error=EISDIR", "[datos] storage=recovered"]);
});
