import { test } from "node:test";
import assert from "node:assert/strict";
import { createWriteStream, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { finished } from "node:stream/promises";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { exportarMundo } from "../packages/server/src/mundo-zip.ts";
import { startServer } from "../packages/server/src/server.ts";
import { carpeta } from "./util/tmp.ts";

const ADMIN = "codigo-de-administracion-de-prueba";
const pieza = (version: number, max: number) => serverPart(defineFeature({
  id: "huerto", version, describe: "Prueba de revisión.",
  state: { describe: "Plantas.", persist: true, fields: { altura: { kind: "int", min: 0, max } },
    card: { role: "objeto", name: "Planta {key}", importance: 1 } },
}), () => {});
const tree = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .map((f) => join(f.parentPath, f.name).slice(dir.length)).sort();

// REVIEW R2-REV: an upload whose data the active pieces would reject must be refused BEFORE the live world is swapped.
test("revisión: uploading a world the active pieces reject is refused before the swap (no restart)", async () => {
  const root = carpeta("rev-rest-");
  const origen = join(root, "origen"), vivo = join(root, "vivo", "datos"), zip = join(root, "mundo.zip");
  mkdirSync(origen, { recursive: true }); mkdirSync(vivo, { recursive: true });
  const db = new FileStorage(origen);
  db.load("huerto");
  db.record("huerto", 1, { op: "s", key: "alta", value: { altura: 8 } });
  await db.flush();
  const s = createWriteStream(zip);
  await exportarMundo(s, { datos: origen, subidas: null, aventura: null, entorno: null }, { build: "test", commit: null, imagen: null });
  s.end(); await finished(s);
  let reinicios = 0;
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, datos: vivo, admin: ADMIN,
    version: "prueba", features: [pieza(2, 5)], reiniciar: () => { reinicios++; } });
  try {
    const before = tree(join(root, "vivo"));
    const r = await fetch(`http://127.0.0.1:${srv.port}/mundo/zip`, { method: "PUT", headers: { authorization: `Bearer ${ADMIN}` }, body: readFileSync(zip) as BodyInit });
    await new Promise((ok) => setTimeout(ok, 300));
    assert.equal(r.status, 422, `expected refusal before the swap, got ${r.status}`);
    assert.equal(reinicios, 0);
    assert.deepEqual(tree(join(root, "vivo")), before, "no datos.antes-* swap happened");
  } finally { await srv.close(); }
});
