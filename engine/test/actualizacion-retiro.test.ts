import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { startServer } from "../packages/server/src/server.ts";
import { carpeta } from "./util/tmp.ts";

for (const snapshot of [false, true]) test(`upgrade: removing persistence must not hide progress (snapshot=${snapshot})`, async () => {
  const dir = carpeta("retiro-");
  const db = new FileStorage(dir);
  db.load("semillas");
  db.record("semillas", 1, { op: "k", key: "pasos", value: 7 });
  if (snapshot) db.purgar("semillas");
  await db.flush();
  const files = () => readdirSync(dir).sort().map((file) => [file, readFileSync(join(dir, file))]);
  const before = files();
  let setups = 0;
  const parts = ["previa", "semillas"].map((id) => serverPart(defineFeature({
    id, version: 2, describe: "Pieza sin almacenamiento.",
  }), () => { setups++; }));
  const start = () => startServer({ port: 0, host: "127.0.0.1", datos: dir, features: parts, log: () => {} });
  await assert.rejects(async () => { const s = await start(); await s.close(); }, /semillas.*1 → 2.*migrar/);
  assert.equal(setups, 0);
  assert.deepEqual(files(), before);
  const old = new FileStorage(dir);
  assert.deepEqual(old.load("semillas")?.store, [["pasos", 7]]);
  old.record("semillas", 1, { op: "kd", key: "pasos" });
  await old.flush();
  const s = await start();
  try { assert.equal(setups, 2); } finally { await s.close(); }
});
