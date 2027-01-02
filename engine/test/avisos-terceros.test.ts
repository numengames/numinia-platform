// The licence notices of others (tools/avisos-terceros.mjs): in the build, in the installer's check, and linked from the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { avisos, avisosTerceros, carpetaDeModulo, deProduccion, faltan, FICHERO, generar } from "../tools/avisos-terceros.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
const produccion = () => deProduccion(repo).map((k: string) => join(repo, k));

test("the build emits the notices: every package with name, version, licence and text, the same bytes each time", () => {
  let salida = { fileName: "", source: "" };
  const modulos = ["\0vite/preload-helper.js", join(repo, "node_modules/three/build/three.core.js"), join(repo, "packages/core/src/index.ts")];
  const emitir = () => avisosTerceros().generateBundle.call({ emitFile: (f: typeof salida) => { salida = f; } }, {}, { a: { moduleIds: modulos } });
  emitir();
  const una = salida.source;
  emitir();
  assert.equal(salida.fileName, FICHERO);
  assert.equal(salida.source, una);
  assert.match(una, /\nthree 0\.\d+\.\d+\nLicence: MIT\n=+\n\n--- LICENSE ---\nThe MIT License/);
  assert.match(una, /\nvite [\d.]+\nLicence: MIT\n/);
  assert.match(una, /\nws [\d.]+\nLicence: MIT\n/);
  assert.equal(carpetaDeModulo(join(repo, "packages/core/src/index.ts")), null);
  assert.match(readFileSync(join(repo, "apps/plaza/vite.config.mjs"), "utf8"), /avisosTerceros\(\)\]/);
});

test("a production package without its notice is named, and deploy-check asks", () => {
  const todo = generar([], repo);
  assert.deepEqual(faltan(todo, produccion()), []);
  assert.match(faltan(todo.replace("\nws ", "\nxx "), produccion()).join(), /^ws [\d.]+$/);
  assert.match(readFileSync(join(repo, "tools/deploy-check.mjs"), "utf8"), /faltan\(.*deProduccion\(root\).*app\/node_modules/);
});

test("a licence outside the list or a missing text stops the build, unless declared with its reason", () => {
  const e = (licencia: string, textos: string[]) => ({ nombre: "x", version: "1", licencia, textos });
  assert.throws(() => avisos([e("GPL-3.0-only", ["t"])], {}), /x 1: licence «GPL-3\.0-only»/);
  assert.throws(() => avisos([e("MIT", [])], {}), /x 1: no licence text/);
  assert.match(avisos([e("GPL-3.0-only", ["t"])], { x: "why" }), /Declared: why/);
});

test("the settings window, where the version is, links the file", () => {
  assert.ok(readFileSync(join(repo, "apps/plaza/menu-ajustes-ui.ts"), "utf8").includes(`enlace.href = "./${FICHERO}"`));
});
