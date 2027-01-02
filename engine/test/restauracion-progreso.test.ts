import { test } from "node:test";
import assert from "node:assert/strict";
import { createWriteStream, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { finished } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { defineFeature, serverPart, type ServerApi } from "../packages/feature/src/index.ts";
import { ClientSession, type GuestKeeper } from "../packages/client/src/index.ts";
import { conReanudar, webSocketClient } from "../packages/net/src/index.ts";
import { exportarMundo, importarMundo } from "../packages/server/src/mundo-zip.ts";
import { startServer } from "../packages/server/src/server.ts";
import { carpeta } from "./util/tmp.ts";

async function until(ready: () => boolean) {
  const end = Date.now() + 5000;
  while (!ready()) { assert.ok(Date.now() < end, "session did not settle"); await sleep(15); }
}

for (const allow of [true, false]) test(`private world restore: progress, permission=${allow}, restart and rollback`, async () => {
  const root = carpeta("restore-");
  const original = join(root, "datos"), copy = join(root, "copia"), zip = join(root, "mundo.zip");
  const secret = randomUUID(); // The installation keeps its own identity configuration, not the archive.
  let saved: string | null = null;
  const identity: GuestKeeper = { load: () => saved, save: (v) => { saved = v; } };
  async function open(datos: string, version: number, build: boolean, max = 9) {
    let api!: ServerApi;
    const part = serverPart(defineFeature({
      id: "huerto", version, describe: "Prueba local.", store: { describe: "Progreso de prueba.", personas: false },
      state: { describe: "Plantas.", persist: true, fields: { altura: { kind: "int", min: 0, max } },
        card: { role: "objeto", name: "Planta {key}", importance: 1 } },
    }), (a) => { api = a; });
    const srv = await startServer({ port: 0, host: "127.0.0.1", datos, secret, features: [part],
      aparicion: { x: 15, z: -9, radio: 1 }, construir: build ? "todos" : "nadie", log: () => {} });
    async function enter() {
      const url = `ws://127.0.0.1:${srv.port}/ws`;
      const socket = webSocketClient(saved ? conReanudar(url) : url);
      const session = new ClientSession(socket, { identity });
      try {
        await until(() => !!session.who && session.entity >= 0 && !!api.who(session.entity));
        assert.equal(srv.metrics().conectados, 1);
        assert.equal(api.puede(session.entity, "construir"), allow);
        const at = api.position(session.entity);
        assert.ok(at && Math.abs(at.x - 15) <= 1 && Math.abs(at.z + 9) <= 1, "server spawn area");
        return session.who!.id;
      } finally { socket.close(); await until(() => srv.metrics().conectados === 0); }
    }
    return { srv, api, enter };
  }
  const first = await open(original, 1, allow);
  let id: string;
  const progress = { paso: 3, bolsa: ["pala"] };
  try {
    id = await first.enter();
    assert.ok(first.api.state.set("alta", { altura: 8 }));
    assert.ok(first.api.store.set(id, progress));
    assert.equal(await first.enter(), id);
    assert.deepEqual(first.api.store.get(id), progress);
  } finally { await first.srv.close(); }
  const files = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true })
    .map((f) => join(f.parentPath, f.name).slice(dir.length + 1) + (f.isDirectory() ? "/" : ""))
    .filter((name) => !/^sesion\./.test(name)) // where a person stood (datos/sesion.*) is not progress: any connection rewrites it
    .sort().map((name) => [name, name.endsWith("/") ? null : readFileSync(join(dir, name))]);
  const before = files(original);
  const stream = createWriteStream(zip);
  await exportarMundo(stream, { datos: original, aventura: null, entorno: null, subidas: null },
    { build: "test", commit: null, imagen: null });
  stream.end(); await finished(stream);
  await importarMundo(zip, copy);
  const restored = join(copy, "datos");
  const snapshot = files(restored);
  await assert.rejects(async () => { const w = await open(restored, 2, !allow, 5); await w.srv.close(); }, /huerto.*migrar/);
  assert.deepEqual(files(restored), snapshot);
  for (const [dir, v] of [[restored, 2], [restored, 1], [original, 1]] as const) {
    const w = await open(dir, v, !allow);
    try {
      assert.equal(await w.enter(), id);
      assert.deepEqual(w.api.store.get(id), progress);
      assert.equal(w.api.state.get("alta")?.altura, 8);
    } finally { await w.srv.close(); }
  }
  assert.deepEqual(files(original), before);
});
