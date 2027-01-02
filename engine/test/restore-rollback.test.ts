import assert from "node:assert/strict";
import { createWriteStream, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { finished } from "node:stream/promises";
import { test } from "node:test";
import { defineFeature, serverPart, type ServerApi } from "../packages/feature/src/index.ts";
import { carpetaMundo, escribirManifiesto } from "../packages/server/src/mundo-carpeta.ts";
import { exportarMundo, importarMundo } from "../packages/server/src/mundo-zip.ts";
import { startServer } from "../packages/server/src/server.ts";

const engine = { build: "restore-test", commit: null, imagen: null };
const note = "Cosecha / Harvest\n";
const environment = JSON.stringify({ seed: 42 });

function snapshot(root: string) {
  return readdirSync(root, { recursive: true, encoding: "utf8" }).sort().map(name => {
    const path = join(root, name);
    const stat = statSync(path, { bigint: true });
    return [name, stat.ino, stat.mtimeNs, stat.isFile() ? readFileSync(path) : null];
  });
}

async function run(root: string, version: number, check: (api: ServerApi) => void) {
  let api!: ServerApi;
  const part = serverPart(defineFeature({
    id: "harvest", version, describe: "Cosecha / Harvest",
    state: { persist: true, describe: "Altura / Height", fields: { height: { kind: "int", min: 0, max: 10 } },
      card: { role: "objeto", name: "Planta / Plant {key}", importance: 1 } },
    store: { personas: false, describe: "Reserva / Stock" },
  }), a => { api = a; });
  const server = await startServer({ host: "127.0.0.1", port: 0, datos: join(root, "datos"), features: [part], log: () => {} });
  try { check(api); } finally { await server.close(); }
}

function save(api: ServerApi, height: number) {
  assert.ok(api.state.set("tree", { height }));
  assert.ok(api.store.set("stock", { count: height * 2 }));
}

function verify(api: ServerApi, height: number) {
  assert.equal(api.state.get("tree")?.height, height);
  assert.deepEqual(api.store.get("stock"), { count: height * 2 });
}

test("restore a private backup twice, reject future writes and roll back after a feature upgrade", async () => {
  const root = mkdtempSync(join(tmpdir(), "restore-rollback-"));
  const source = join(root, "source"), archive = join(root, "before.zip");
  const { datos, aventura, entorno } = carpetaMundo(source);
  for (const dir of [datos, aventura, entorno]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(aventura, "notes.md"), note);
  writeFileSync(join(entorno, "seed.json"), environment);
  await run(source, 1, api => save(api, 3));
  const original = snapshot(source);
  const stream = createWriteStream(archive, { flags: "wx" });
  try {
    const result = await exportarMundo(stream, { datos, aventura, entorno, subidas: null }, engine);
    assert.deepEqual(result.avisos, []);
  } finally { stream.end(); await finished(stream); }

  async function restore(name: string) {
    const target = join(root, name);
    const result = await importarMundo(archive, target);
    assert.deepEqual(result.avisos, []);
    assert.deepEqual(result.partes, ["aventura", "datos", "entorno"]);
    assert.equal(readFileSync(join(target, "aventura", "notes.md"), "utf8"), note);
    assert.equal(readFileSync(join(target, "entorno", "seed.json"), "utf8"), environment);
    return target;
  }

  const upgraded = await restore("upgraded");
  await run(upgraded, 2, api => { verify(api, 3); save(api, 7); });
  await run(upgraded, 2, api => verify(api, 7));
  const before = snapshot(upgraded);
  await assert.rejects(run(upgraded, 1, () => assert.fail("unexpected downgrade")), /harvest.*versión 2/);
  assert.deepEqual(snapshot(upgraded), before);

  const folder = carpetaMundo(upgraded);
  writeFileSync(folder.manifiesto, JSON.stringify({ esquema: "numinia-engine/mundo@999" }));
  const future = snapshot(upgraded);
  assert.throws(() => escribirManifiesto(folder, engine), /mundo@999/);
  assert.deepEqual(snapshot(upgraded), future);

  const rollback = await restore("rollback");
  await run(rollback, 1, api => verify(api, 3));
  assert.deepEqual(snapshot(upgraded), future);
  assert.deepEqual(snapshot(source), original);
});
