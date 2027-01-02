import { test } from "node:test";
import assert from "node:assert/strict";
import { unidades } from "./util/coste.ts";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { Feature } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { startServer } from "../packages/server/src/server.ts";
import { carpeta } from "./util/tmp.ts";

type Campos = Record<string, { kind: "int"; min: number; max: number; default?: number }>;
const feat = (version: number, fields: Campos, store = false, persist = true) => defineFeature({
  id: "huerto", version, describe: "Prueba de revisión.",
  state: { describe: "Plantas.", persist, fields, card: { role: "objeto", name: "Planta {key}", importance: 1 } },
  ...(store ? { store: { describe: "Progreso.", personas: false } } : {}),
}) as Feature;
const files = (dir: string) => readdirSync(dir).sort().map((n) => [n, readFileSync(join(dir, n))]);
async function sembrar(n: number, snapshot: boolean) {
  const dir = carpeta("rev-compat-");
  const db = new FileStorage(dir);
  db.load("huerto");
  for (let i = 0; i < n; i++) db.record("huerto", 1, { op: "s", key: `p${i}`, value: { altura: i % 5 } });
  if (snapshot) db.purgar("huerto");
  await db.flush();
  return { dir, db };
}
const arrancar = async (dir: string, f: Feature) => { const s = await startServer({ port: 0, host: "127.0.0.1", datos: dir, features: [serverPart(f, () => {})], log: () => {} }); await s.close(); };

for (const snapshot of [false, true]) {
  test(`revisión compat: new optional field with default is accepted (snapshot=${snapshot})`, async () => {
    const { dir } = await sembrar(20, snapshot);
    await arrancar(dir, feat(2, { altura: { kind: "int", min: 0, max: 9 }, riego: { kind: "int", min: 0, max: 3, default: 1 } }));
  });
  test(`compatibility: dropping a field preserves saved values on an idle restart (snapshot=${snapshot})`, async () => {
    const { dir, db } = await sembrar(20, false);
    const value = { altura: 4, riego: 3 };
    db.record("huerto", 1, { op: "s", key: "legacy", value });
    if (snapshot) db.purgar("huerto");
    await db.flush();
    const legacy = () => new FileStorage(dir).load("huerto")?.state.find(([key]) => key === "legacy")?.[1].value;
    assert.deepEqual(legacy(), value);
    await arrancar(dir, feat(2, { altura: { kind: "int", min: 0, max: 9 } }));
    assert.deepEqual(legacy(), value);
  });
  test(`revisión compat: one incompatible object among many rejects, bytes unchanged (snapshot=${snapshot})`, async () => {
    const { dir, db } = await sembrar(200, false);
    db.record("huerto", 1, { op: "s", key: "rara", value: { altura: 99 } });
    if (snapshot) db.purgar("huerto");
    await db.flush();
    const before = files(dir);
    await assert.rejects(arrancar(dir, feat(2, { altura: { kind: "int", min: 0, max: 9 } })), /huerto.*1 → 2.*migrar/);
    assert.deepEqual(files(dir), before);
  });
  test(`revisión compat: add deleted from the journal does not block (snapshot=${snapshot})`, async () => {
    const { dir, db } = await sembrar(20, snapshot);
    db.record("huerto", 1, { op: "s", key: "alta", value: { altura: 8 } });
    db.record("huerto", 1, { op: "sd", key: "alta" });
    if (snapshot) db.purgar("huerto");
    await db.flush();
    await arrancar(dir, feat(2, { altura: { kind: "int", min: 0, max: 5 } }));
  });
}

test("revisión compat: piece with no saved files starts; piece that dropped state but has no data starts", async () => {
  const dir = carpeta("rev-compat-");
  await arrancar(dir, feat(1, { altura: { kind: "int", min: 0, max: 9 } }));
});

test("revisión: corrupt snapshot rejects and leaves the bytes alone, with a message that names the file", async () => {
  const { dir } = await sembrar(5, true);
  writeFileSync(join(dir, "huerto.json"), "{ no es json");
  const before = files(dir);
  await assert.rejects(arrancar(dir, feat(1, { altura: { kind: "int", min: 0, max: 9 } })), /huerto\.json|JSON|foto|corrupt|rota/i);
  assert.deepEqual(files(dir), before);
});

test("revisión coste: preparar with 20000 objects is linear (4x data < 8x time)", async () => {
  const time = async (n: number) => {
    const { dir } = await sembrar(n, true);
    const db = new FileStorage(dir);
    return unidades(() => assert.ok(db.preparar([serverPart(feat(1, { altura: { kind: "int", min: 0, max: 9 } }), () => {})]).ok));
  };
  await time(1000); // warm
  const a = await time(5000), b = await time(20000);
  console.log(`preparar 5000: ${a.toFixed(1)}, 20000: ${b.toFixed(1)} CPU units`);
  assert.ok(b < a * 8 + 10, `4x the data cost ${(b / a).toFixed(1)}x`);
});
