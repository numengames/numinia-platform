// A01-M3: the piece API has a version and every member has a stability level (packages/feature/src/api-piezas.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { API_PIEZAS, API_VERSION, ServerRuntime, defineFeature, serverPart, type MiembroApi } from "../packages/feature/src/index.ts";
import { miembros } from "./util/api-miembros.ts";

const TABLA = "packages/feature/src/api-piezas.ts";
const fuente = ["servidor-api", "cliente"].map((f) => readFileSync(`packages/feature/src/${f}.ts`, "utf8")).join("\n"); // ServerApi · ClientApi, ViewHooks
const linea = (k: string, m: MiembroApi) => `${JSON.stringify(k)}: { nivel: "${m.nivel}", firma: ${JSON.stringify(m.firma)}${m.porque ? `, porque: ${JSON.stringify(m.porque)}` : ""} },`;

/** What to do to the table so it matches the code; empty = it does. */
function diferencias(codigo: Map<string, string>, tabla: Record<string, MiembroApi>): string[] {
  const out: string[] = [];
  for (const [k, firma] of codigo) {
    const m = tabla[k];
    if (!m) out.push(`new member ${k}: add to ${TABLA}:\n${linea(k, { nivel: "experimental", firma, porque: "say why it is not stable" })}`);
    else if (m.firma !== firma) out.push(`${k} changed its signature${m.nivel === "estable" ? " (stable: if it breaks a caller, raise API_VERSION)" : ""}: in ${TABLA} write:\n${linea(k, { ...m, firma })}`);
  }
  for (const [k, m] of Object.entries(tabla)) if (!codigo.has(k)) out.push(`${k} is gone from the code${m.nivel === "estable" ? " (stable: raise API_VERSION)" : ""}: delete from ${TABLA}:\n${linea(k, m)}`);
  return out;
}

test("API_PIEZAS: every member of the three interfaces is in the table, with its signature", () => {
  const d = diferencias(miembros(fuente), API_PIEZAS.miembros);
  assert.equal(d.length, 0, d.join("\n\n"));
  assert.equal(API_PIEZAS.version, API_VERSION);
  for (const [k, m] of Object.entries(API_PIEZAS.miembros)) {
    assert.ok(["estable", "experimental", "interno"].includes(m.nivel), `${k}: unknown level ${m.nivel}`);
    if (m.nivel !== "estable") assert.ok(m.porque?.trim(), `${k}: say in one line why it is not stable`);
  }
});

test("API_PIEZAS: adding, removing or changing a member fails and prints the line to write", () => {
  const con = (antes: string, despues: string) => {
    const i = fuente.indexOf(antes, fuente.indexOf("export type ServerApi = {"));
    assert.ok(i >= 0, antes);
    return diferencias(miembros(fuente.slice(0, i) + despues + fuente.slice(i + antes.length)), API_PIEZAS.miembros).join("\n");
  };
  assert.match(con("  tick(): number;\n", "  tick(): number;\n  nuevo(a: string): void;\n"), /^"ServerApi\.nuevo": \{ nivel: "experimental", firma: "nuevo\(a: string\): void", porque: ".+" \},$/m);
  assert.match(con("  tick(): number;\n", ""), /ServerApi\.tick is gone[^\n]*\n"ServerApi\.tick": \{ nivel: "estable"/);
  assert.match(con("  tick(): number;\n", "  tick(): string;\n"), /^"ServerApi\.tick": \{ nivel: "estable", firma: "tick\(\): string" \},$/m);
  assert.equal(con("  tick(): number;\n", "  /** another comment */\n  tick():   number;\n"), "", "comments and spacing do not count");
});

test("a feature that asks for another API version does not load; the others do", () => {
  const base = { version: 1, describe: "Prueba." };
  assert.deepEqual(defineFeature({ ...base, id: "sin" }).issues, []);
  assert.deepEqual(defineFeature({ ...base, id: "igual", api: API_VERSION }).issues, []);
  const nueva = defineFeature({ ...base, id: "nueva", api: API_VERSION + 1 }), vieja = defineFeature({ ...base, id: "vieja", api: 0 });
  assert.match(nueva.issues[0].message, /asks for piece API 2, this engine has 1: update the engine/);
  assert.match(vieja.issues[0].message, /this engine has 1: adapt the feature to API 1 and declare api: 1/);
  const arrancadas: string[] = [], log: string[] = [];
  new ServerRuntime([nueva, vieja, defineFeature({ ...base, id: "otra" })].map((f) => serverPart(f, () => { arrancadas.push(f.id); })), { log: (l: string) => { log.push(l); } } as never);
  assert.deepEqual(arrancadas, ["otra"]);
  assert.match(log.join("\n"), /'nueva' no se carga: nueva\.api: asks for piece API 2/);
});
