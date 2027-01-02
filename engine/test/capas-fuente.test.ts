// A08-M4: Escape, «back» and B have one owner (apps/plaza/capas.ts). Any other file that reads the Escape key must be
// listed here with its reason: a new listener fails this test (register a layer with `capa()` instead).
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

/** file → [lines that read Escape, why they may]. */
const PERMITIDAS: Record<string, [number, string]> = {
  "apps/plaza/ventanas.ts": [1, "alEscape, the pure window rule its test pins; no listener"],
  "apps/plaza/inventario.ts": [1, "puts the lifted object down: a half-done action, the Bag's layer cedes"],
  "apps/plaza/entorno.ts": [1, "answers «No» to the window's own question (data-esc-propio, the layer cedes)"],
  "apps/plaza/lista-mundo.ts": [1, "cancels the list's own half-done action (data-esc-propio, the layer cedes)"],
  "apps/plaza/condiciones.ts": [1, "keeps Escape from closing the terms bubble"],
  "apps/plaza/consola-ia.ts": [2, "folds its own text field; typing ends a conversation on any key but Escape"],
  "apps/plaza/constructor.ts": [1, "the builder's fields: its layer cedes the key to them"],
  "apps/plaza/constructor-teclas.ts": [1, "the builder's steps: its layer cedes the key to them"],
  "apps/plaza/constructor-ficha.ts": [1, "the fields of the builder's card: its layer cedes the key to them"],
  "apps/plaza/mando.ts": [2, "B and Start send Escape: they go through capas.ts like the key"],
  "apps/plaza/tip.ts": [1, "hides the tooltip, swallows nothing"],
};
const LEE = /(?:===|!==|case)\s*["']Escape["']|["']Escape["']\s*(?:===|!==)|\.includes\([^)]*["']Escape["']|tecla\("Escape"/;

function ficheros(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return e.name === "node_modules" || e.name === "dist" ? [] : ficheros(p);
    return /\.(ts|js|html)$/.test(e.name) ? [p] : [];
  });
}

test("no file reads the Escape key outside capas.ts and the listed exceptions", () => {
  const raiz = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
  const vistas: Record<string, number> = {};
  for (const d of ["apps/plaza", "features", "packages/client/src"]) {
    for (const f of ficheros(`${raiz}/${d}`)) {
      const rel = f.slice(raiz.length + 1);
      if (rel === "apps/plaza/capas.ts") continue;
      const n = readFileSync(f, "utf8").split("\n").filter((l) => LEE.test(l.replace(/^\s*\/\/.*/, ""))).length;
      if (n) vistas[rel] = n;
    }
  }
  assert.deepEqual(vistas, Object.fromEntries(Object.entries(PERMITIDAS).map(([f, [n]]) => [f, n])));
});
