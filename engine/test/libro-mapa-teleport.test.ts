import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (file: string): string => readFileSync(new URL(`../apps/plaza/${file}`, import.meta.url), "utf8");

test("the map names the trip Teleport in both languages, on the card and on the list rows", () => {
  const off = 'tx("Teleport (off in this world)", "Teletransportar (apagado en este mundo)")';
  assert.ok(source("mapa-detalle.ts").includes('tx("Teleport", "Teletransportar")'));
  assert.ok(source("mapa-detalle.ts").includes(off));
  assert.ok(source("mapa-lista.ts").includes("tx(`Teleport to ${e.nombre}`, `Teletransportar a ${e.nombre}`)"));
  assert.ok(source("mapa-lista.ts").includes(off));
  for (const file of ["mapa-detalle.ts", "mapa-lista.ts"]) assert.doesNotMatch(source(file), /Jump there|Jump to|Ir de golpe/);
});
