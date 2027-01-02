import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { startServer } from "../packages/server/src/server.ts";
import { carpeta } from "./util/tmp.ts";

function pieza(version: number, max: number, setup: (api: ServerApi) => void) {
  return serverPart(defineFeature({
    id: "semillas", version, describe: "Prueba de actualización.",
    state: {
      describe: "Altura.", persist: true, fields: { altura: { kind: "int", min: 0, max } },
      card: { role: "objeto", name: "Semilla {key}", importance: 1 },
    },
    store: { describe: "Progreso.", personas: false },
  }), setup);
}
const files = (dir: string) => readdirSync(dir).sort().map((name) => [name, readFileSync(join(dir, name))]);
const start = (datos: string, part: ReturnType<typeof pieza>) => startServer({
  port: 0, host: "127.0.0.1", datos, features: [part], log: () => {},
});

for (const snapshot of [false, true]) test(`upgrade: reject partial state before setup and allow rollback (snapshot=${snapshot})`, async () => {
  const dir = carpeta("actualizacion-");
  const db = new FileStorage(dir);
  db.load("semillas");
  db.record("semillas", 1, { op: "s", key: "alta", value: { altura: 8 } });
  db.record("semillas", 1, { op: "s", key: "baja", value: { altura: 2 } });
  db.record("semillas", 1, { op: "k", key: "pasos", value: 3 });
  if (snapshot) db.purgar("semillas");
  await db.flush();
  assert.ok(readdirSync(dir).includes(snapshot ? "semillas.json" : "semillas.jsonl"));
  const before = files(dir);
  let setups = 0;
  await assert.rejects(async () => {
    const srv = await start(dir, pieza(2, 5, () => { setups++; }));
    await srv.close();
  }, /semillas.*1 → 2.*migrar/);
  assert.equal(setups, 0);
  assert.deepEqual(files(dir), before);
  for (const version of [1, 2]) {
    let api!: ServerApi;
    const srv = await start(dir, pieza(version, 9, (a) => { api = a; }));
    try {
      assert.deepEqual(api.state.keys(), ["alta", "baja"]);
      assert.equal(api.state.get("alta")?.altura, 8);
      assert.equal(api.store.get("pasos"), 3);
    } finally { await srv.close(); }
  }
});
