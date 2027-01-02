// A07-M2: a file of entorno/ the engine does not understand is always said (features/formatos.ts), never rejected.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { AVISOS_MAX, FORMATOS, lineasDeFormato, revisarFormato } from "../features/formatos.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import { checkWorld } from "../packages/cli/src/check-world.ts";

const raiz = fileURLToPath(new URL("..", import.meta.url));

test("every format: unknown version, spare key and misspelled name are said with file, path and suggestion", () => {
  for (const [fichero, { esquema, claves }] of FORMATOS) {
    const clave = Object.keys(claves).find((c) => c.length > 3) ?? "";
    const avisos = revisarFormato(fichero, { schema: esquema.replace("@1", "@9"), ...(clave ? { [`${clave}x`]: 1 } : {}) });
    assert.deepEqual(avisos.map((a) => [a.fichero, a.ruta]), [[fichero, "schema"], ...(clave ? [[fichero, `${clave}x`]] : [])], fichero);
    if (clave) assert.match(avisos[1].motivo, new RegExp(`did you mean "${clave}"`), fichero);
    const [mal] = revisarFormato(fichero.replace(".json", "x.json"), {});
    assert.match(mal.motivo, new RegExp(`did you mean "${fichero.replace(".", "\\.")}"`), fichero);
  }
  assert.equal(revisarFormato("trampolines.json", { plataformas: [{}, { altur: 2 }] })[0].ruta, "plataformas[1].altur");
});

test("a file some piece reads that is not in the table fails here", () => {
  const leidos = new Set<string>();
  conMundo(funciones, (f) => { leidos.add(f); return undefined; }, () => {});
  for (const dir of ["features", "packages/server/src"]) {
    for (const f of readdirSync(join(raiz, dir), { recursive: true, encoding: "utf8" })) {
      if (!f.endsWith(".ts")) continue;
      for (const m of readFileSync(join(raiz, dir, f), "utf8").matchAll(/(?:\bleer\??(?:\.)?\(|\bFICHERO\w*\s*=\s*)"([a-z-]+\.json)"/g)) leidos.add(m[1]);
    }
  }
  assert.ok(leidos.size >= FORMATOS.size, `the scan is blind: only ${leidos.size} files found`);
  assert.deepEqual([...leidos].filter((f) => !FORMATOS.has(f)), []);
});

test("the templates and the demo worlds give no warning", () => {
  for (const g of ["plantillas", "aventuras"]) {
    for (const w of readdirSync(join(raiz, g))) {
      const d = join(raiz, g, w, "entorno");
      if (!existsSync(d)) continue;
      assert.deepEqual(lineasDeFormato(readdirSync(d), (n) => JSON.parse(readFileSync(join(d, n), "utf8"))), [], `${g}/${w}`);
    }
  }
});

test("the start's lines are capped", () => {
  const nombres = Array.from({ length: AVISOS_MAX + 5 }, (_, i) => `nada${i}.json`);
  const lineas = lineasDeFormato(nombres, () => ({}));
  assert.equal(lineas.length, AVISOS_MAX + 1);
  assert.match(lineas[AVISOS_MAX], /and 5 more/);
});

test("check: a nested unknown key warns and the world is not rejected for it", async () => {
  const d = mkdtempSync(join(tmpdir(), "formatos-"));
  try {
    cpSync(join(raiz, "plantillas", "blank-world"), d, { recursive: true });
    const antes = (await checkWorld(d)).issues.length;
    writeFileSync(join(d, "entorno", "trampolines.json"), JSON.stringify({ plataformas: [{ id: "a", x: 1, z: 1, altur: 3 }] }));
    const r = await checkWorld(d);
    assert.equal(r.issues.length, antes);
    assert.ok(r.warnings.some((w) => w.path === "entorno/trampolines.json" && w.at === "plataformas[0].altur" && /did you mean "altura"/.test(w.message)));
  } finally { rmSync(d, { recursive: true, force: true }); }
});
