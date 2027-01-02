// The world's suggested adventure (entorno/misiones.json `recomendada`) is a declared, optional key: `check` and the public schema agree with the reader.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { revisarFormato } from "../features/formatos.ts";
import { checkWorld } from "../packages/cli/src/check-world.ts";
import { esquemaDe, textoDe } from "../tools/esquemas-entorno.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

/** A synthetic world that is only its quest settings; returns what `check` says about that file. */
async function check(extra: Record<string, unknown>) {
  const d = carpetaTemporal("sim-19-config-");
  mkdirSync(join(d, "entorno"));
  writeFileSync(join(d, "entorno", "misiones.json"), JSON.stringify({ schema: "numinia-engine/misiones@1", ...extra }));
  const r = await checkWorld(d);
  return [...r.issues, ...r.warnings].filter((i) => i.path === "entorno/misiones.json");
}

test("check: a suggested adventure with a valid id is accepted", async () => {
  assert.deepEqual(await check({ recomendada: "primeros-pasos" }), []);
});

test("check: the suggestion is optional", async () => {
  assert.deepEqual(await check({ todas_al_entrar: true }), []);
});

test("check: a suggested adventure that is not text is reported at its key", async () => {
  const found = await check({ recomendada: 7 });
  assert.deepEqual(found.map((i) => i.at), ["recomendada"]);
});

test("the registry and the published schema declare the suggestion as an optional string", () => {
  assert.deepEqual(revisarFormato("misiones.json", { recomendada: "primeros-pasos" }), []);
  const schema = esquemaDe("misiones.json");
  assert.equal(schema.properties.recomendada.type, "string");
  assert.ok(!schema.required?.includes("recomendada"));
  assert.equal(readFileSync("schemas/misiones@1.schema.json", "utf8"), textoDe("misiones.json"));
});
