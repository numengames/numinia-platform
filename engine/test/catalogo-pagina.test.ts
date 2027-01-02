import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Every byte of a JSON the page imports is in its first load. The house catalogue (catalogo.json) also holds what only tools and checks read
// (file paths, byte counts, sources, triangle counts, notes): the page imports its slim twin instead. This keeps the twin the exact projection of
// the big one (so a clip added to the big one can never be missing for the page), and the page off the big one.
type Modelo = { id: string; nombre: string; sha256: string; licencia: string; autor: string };
type Animacion = { sha256: string; duracion: number; pasoPorCadera: number };
const leer = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const grande = leer("activos/avatares/catalogo.json") as { modelos: Modelo[]; animaciones: Record<string, Animacion> };
const pagina = leer("activos/avatares/catalogo-pagina.json") as { modelos: Modelo[]; animaciones: Record<string, Animacion> };

test("catalogo-pagina.json is exactly what the page reads of catalogo.json: same order, same hashes, same lengths", () => {
  const esperado = {
    modelos: grande.modelos.map((m) => ({ id: m.id, nombre: m.nombre, sha256: m.sha256, licencia: m.licencia, autor: m.autor })),
    animaciones: Object.fromEntries(Object.entries(grande.animaciones).map(([k, a]) => [k, { sha256: a.sha256, duracion: a.duracion, pasoPorCadera: a.pasoPorCadera }])),
  };
  assert.deepEqual(pagina, esperado, "catalogo-pagina.json is out of step with catalogo.json — rerun node tools/avatares-catalogo.ts");
  assert.deepEqual(Object.keys(pagina.animaciones), Object.keys(grande.animaciones), "the order of the clips is the same too");
  assert.ok(pagina.modelos.length >= 2 && Object.keys(pagina.animaciones).length >= 40, "not an empty catalogue");
});

/** Every .ts under `dir` that can end up in the page's bundle (the server halves are not bundled). */
function ficheros(dir: string, fuera: (ruta: string) => boolean): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const ruta = join(dir, e.name);
    if (fuera(ruta)) continue;
    if (e.isDirectory()) out.push(...ficheros(ruta, fuera));
    else if (e.name.endsWith(".ts")) out.push(ruta);
  }
  return out;
}

test("the page and the code it shares with the server import the slim catalogue, never the big one", () => {
  const fuera = (r: string) => /(^|\/)(node_modules|public|dist)(\/|$)/.test(r) || /\/server\.ts$/.test(r);
  const importan = [...ficheros("apps/plaza", fuera), ...ficheros("features", fuera), ...ficheros("packages/render/src", fuera), ...ficheros("packages/client/src", fuera), ...ficheros("packages/feature/src", fuera)]
    .filter((f) => /import[^\n]*avatares\/catalogo\.json/.test(readFileSync(f, "utf8")));
  assert.deepEqual(importan, [], "these import catalogo.json: its paths, sizes and sources would ride in the first load — import catalogo-pagina.json (what the page reads) instead");
  for (const f of ["apps/plaza/catalogo-avatares.ts", "apps/plaza/tu-logica.ts", "features/aspecto/server.ts"]) {
    assert.match(readFileSync(f, "utf8"), /import[^\n]*avatares\/catalogo-pagina\.json/, `${f} reads the slim catalogue`);
  }
});
