// H1: where each person stood (datos/sesion.jsonl / sesion.json: person id + spot + time) never travels in the world's zip.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { exportarMundo, inventario } from "../packages/server/src/mundo-zip.ts";
import { leerZip } from "../packages/server/src/zip.ts";
import { carpeta } from "./util/tmp.ts";

const COMMIT = "c57dbb7cc4c51b0834184f1dd47b311e47fde234";
const MOTOR = { build: "abc1234 2026-10-15", commit: COMMIT, imagen: `ghcr.io/numengames/numinia-engine:sha-${COMMIT}` };

test("H1: the world's zip does not carry who stood where (sesion.jsonl)", async () => {
  const datos = join(carpeta("zip-sesion-"), "datos");
  mkdirSync(datos, { recursive: true });
  writeFileSync(join(datos, "objetos.json"), JSON.stringify({ schema: "numinia-engine/datos@1", feature: "objetos", version: 1, state: [], store: [] }));
  writeFileSync(join(datos, "sesion.jsonl"), JSON.stringify({ op: "k", key: "persona-1", value: { x: 1.5, y: 0, z: 2, t: 1766400000000 } }) + "\n");
  writeFileSync(join(datos, "sesion.json"), JSON.stringify({ schema: "numinia-engine/datos@1", feature: "sesion", version: 1, state: [["persona-1", { value: { x: 1, y: 0, z: 2, t: 1 } }]], store: [] }));
  const origen = { datos, subidas: null, aventura: null, entorno: null };
  const rutas = inventario(origen).map((f) => f.ruta);
  assert.ok(rutas.includes("datos/objetos.json"), "what the features keep still travels");
  assert.ok(!rutas.some((r) => /^datos\/sesion\.jsonl?$/.test(r)), `the inventory has ${rutas.join(",")}: person id + spot + time must stay on the server`);
  const zip = join(carpeta("zip-sesion-z-"), "mundo.zip");
  const w = createWriteStream(zip);
  await exportarMundo(w, origen, MOTOR);
  await new Promise<void>((ok) => w.end(ok));
  const nombres = (await leerZip(zip, { entradas: 100, porFichero: 1 << 22, total: 1 << 24, ratio: 100 })).map((e) => e.nombre);
  assert.ok(nombres.includes("datos/objetos.json"));
  assert.ok(!nombres.some((n) => /sesion/.test(n)), `zip: ${nombres.join(",")}`);
});
