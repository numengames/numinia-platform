// R-5: every piece (features/<id>/) has its own mission in the QA Range. test/qa-piezas.json says, for each piece, either the
// keys of its tests in packages/server/src/qa-pruebas.json, or in one sentence why it has none (nothing to see or press).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { CLAVES_QA } from "../packages/server/src/qa-aventura.ts";

type Tabla = Record<string, string[] | string>;

const faltas = (piezas: string[], tabla: Tabla, claves: readonly string[]): string[] => [
  ...piezas.flatMap((p) => {
    const v = tabla[p];
    if (v === undefined) return [`features/${p}/ has no QA mission. Add its test to packages/server/src/qa-pruebas.json ("pruebas": clave, juez, en, enAsk, es, esAsk) and then "${p}": ["<clave>"] to test/qa-piezas.json; if nobody can see or use it, "${p}": "<why>".`];
    if (typeof v === "string") return v.trim().length < 20 ? [`test/qa-piezas.json "${p}": write why it has no mission, in a sentence.`] : [];
    if (v.length === 0) return [`test/qa-piezas.json "${p}": an empty list; name a test key, or write why it has none.`];
    return v.filter((c) => !claves.includes(c)).map((c) => `test/qa-piezas.json "${p}": "${c}" is not a test of the QA list (packages/server/src/qa-pruebas.json, without "llegaCon").`);
  }),
  ...Object.keys(tabla).filter((p) => !piezas.includes(p)).map((p) => `test/qa-piezas.json "${p}": there is no features/${p}/; remove the line.`),
];

const raiz = new URL("../", import.meta.url);
const piezas = readdirSync(new URL("features/", raiz), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const tabla = JSON.parse(readFileSync(new URL("test/qa-piezas.json", raiz), "utf8")) as Tabla;

test("every piece has its QA mission, or says why it has none", () => {
  assert.deepEqual(faltas(piezas, tabla, CLAVES_QA), []);
});

test("a new piece without a mission, a key that does not exist and a stale line all fail, saying what to do", () => {
  const f = faltas(["nueva", "otra", "muda"], { otra: ["no-existe"], muda: "no", vieja: ["andar"] }, ["andar"]);
  assert.equal(f.length, 4);
  assert.match(f[0], /features\/nueva\/ has no QA mission\. Add its test to packages\/server\/src\/qa-pruebas\.json/);
  assert.match(f[1], /"no-existe" is not a test/);
  assert.match(f[2], /write why/);
  assert.match(f[3], /no features\/vieja\//);
});
