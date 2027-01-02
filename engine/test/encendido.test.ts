// Every piece says what turns it on in a world (packages/feature/src/encendido.ts), and what it says is true.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ENCENDIDO_MOTIVO_MAX, defineFeature } from "../packages/feature/src/index.ts";
import type { Feature } from "../packages/feature/src/index.ts";
import { FUNCIONES } from "../features/funciones/feature.ts";

const RAIZ = join(import.meta.dirname, "..", "features");

async function piezas(): Promise<{ carpeta: string; f: Feature }[]> {
  const out: { carpeta: string; f: Feature }[] = [];
  for (const carpeta of readdirSync(RAIZ)) {
    const ruta = join(RAIZ, carpeta, "feature.ts");
    if (!existsSync(ruta)) continue;
    for (const v of Object.values(await import(ruta)) as Feature[]) if (v && typeof v === "object" && Array.isArray(v.issues)) out.push({ carpeta, f: v });
  }
  return out;
}

test("every piece declares what turns it on, with its reason when it is not the list of functions", async () => {
  const todas = await piezas();
  assert.ok(todas.length > 50, `only ${todas.length} pieces found`);
  for (const { f } of todas) {
    assert.ok(f.encendido, `${f.id}: declare encendido ("funciones", "fichero" or "fija") in its feature.ts`);
    assert.deepEqual(f.issues, [], f.id);
  }
});

test("«funciones» is exactly the pieces on the list of functions", async () => {
  const declaran = (await piezas()).filter(({ f }) => f.encendido === "funciones").map(({ f }) => f.id).sort();
  const enLista = (await piezas()).map(({ f }) => f.id).filter((id) => (FUNCIONES as readonly string[]).includes(id)).sort();
  assert.deepEqual(declaran, enLista);
});

test("a piece with a switch of its own is not «fija», and one wrapped in the common switch says «funciones»", async () => {
  for (const { carpeta, f } of await piezas()) {
    if (f.intents?.encender || f.entrada?.via === "interruptor") assert.notEqual(f.encendido, "fija", f.id);
    const server = join(RAIZ, carpeta, "server.ts");
    if (existsSync(server) && readFileSync(server, "utf8").includes("conmutable(serverPart(")) assert.equal(f.encendido, "funciones", f.id);
  }
});

test("a wrong declaration says where and how to fix it; an absent one loads as before", () => {
  const base = { id: "prueba", version: 1, describe: "A piece for this test." };
  const rutas = (extra: object) => defineFeature({ ...base, ...extra }).issues.map((i) => i.path);
  assert.deepEqual(rutas({}), [], "absent: it is the repo-wide test that demands it");
  assert.deepEqual(rutas({ encendido: "funciones" }), []);
  assert.deepEqual(rutas({ encendido: "fija", encendidoMotivo: "it is always needed" }), []);
  assert.deepEqual(rutas({ encendido: "siempre" }), ["prueba.encendido"]);
  assert.deepEqual(rutas({ encendidoMotivo: "why" }), ["prueba.encendido"]);
  assert.deepEqual(rutas({ encendido: "funciones", encendidoMotivo: "why" }), ["prueba.encendidoMotivo"]);
  for (const encendidoMotivo of [undefined, " ", "x".repeat(ENCENDIDO_MOTIVO_MAX + 1)]) assert.deepEqual(rutas({ encendido: "fichero", encendidoMotivo }), ["prueba.encendidoMotivo"]);
});
