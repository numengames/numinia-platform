// A06-M7: every field of every verb says what it is (and its unit): an AI that discovers the catalog must not guess from the name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAst } from "vite";
import funcionesDelServidor from "../features/servidor.ts";
import { buildCatalog, decodeCatalog, defineFeature, encodeCatalog, explica } from "../packages/feature/src/index.ts";
// @ts-ignore plain .mjs tool
import { MARCA, quitarDescribe } from "../tools/describe-diferido.mjs";

const decl = (fields: object) => defineFeature({ id: "prueba", version: 1, describe: "una prueba", intents: { poner: { describe: "poner algo", spoken: "poner", fields: fields as never } } });

test("a verb with an unexplained field does not load, and the error names it", () => {
  const f = decl(explica({ uno: { kind: "bool" }, dos: { kind: "int", min: 0, max: 3 } }, { uno: "si va encendido" } as never));
  assert.deepEqual(f.issues.map((i) => i.path), ["prueba.intents.poner.fields.dos.describe"]);
  const log: string[] = [];
  assert.equal(buildCatalog([f], (l) => log.push(l)).catalog.features.length, 0);
  assert.match(log[0], /prueba\.intents\.poner\.fields\.dos\.describe/);
});

test("every field of every verb of the house says what it is, and it reaches whoever reads the catalog", () => {
  const fallan = funcionesDelServidor.flatMap((p) => p.feature.issues.map((i) => i.path));
  assert.deepEqual(fallan, []);
  const { catalog } = buildCatalog(funcionesDelServidor.map((p) => p.feature));
  const llega = decodeCatalog(encodeCatalog(catalog))!;
  let campos = 0;
  const malos: string[] = [];
  for (const f of llega.features) for (const i of f.intents) for (const [k, c] of Object.entries(i.fields)) {
    campos++;
    const d = (c.describe ?? "").trim();
    if (d.length < 8 || d.toLowerCase() === k.toLowerCase() || d === MARCA) malos.push(`${f.id}.${i.name}.${k}`);
  }
  assert.deepEqual(malos, []);
  assert.ok(campos >= 413, `${campos} fields`);
});

test("the page build cuts the words of the fields too", () => {
  const r = quitarDescribe(`export const a = explica({ x: X }, { x: "metros al este del origen" });`, (c: string) => parseAst(c) as never) as { codigo: string; cuantos: number };
  assert.equal(r.cuantos, 1);
  assert.equal(r.codigo, `export const a = explica({ x: X }, { x: "${MARCA}" });`);
});
