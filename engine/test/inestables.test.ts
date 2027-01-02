// Flaky tests in the open (tools/inestables.ts): the real tools/gates.mjs runs over a throwaway tree with make-believe tests.
// Only the other gates are stubbed; the unit gate, the list and the closing lines are the real ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { declarar, leerLista, TOPE } from "../tools/inestables.ts";

const repo = join(import.meta.dirname, "..");
const HOY = new Date().toISOString().slice(0, 10);
const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10);
const entrada = (date = HOY, name = "fails once") => ({ file: "test/fake.test.ts", test: name, reason: "load", date });

// "once" fails the first time and passes afterwards (it leaves a mark on disk)
const UNA_VEZ = `import { existsSync, writeFileSync } from "node:fs";
test("fails once", () => { if (!existsSync("mark")) { writeFileSync("mark", ""); assert.fail("first time"); } });`;
const SIEMPRE = `test("always fails", () => assert.fail("broken"));`;

function puerta(cuerpo: string, tests: unknown[] = []) {
  const root = mkdtempSync(join(tmpdir(), "inestables-"));
  const pon = (f: string, s: string) => { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), s); };
  pon("package.json", `{"type":"module"}`);
  mkdirSync(join(root, "tools"));
  for (const f of ["gates.mjs", "inestables.ts", "test-concurrency.mjs"]) copyFileSync(join(repo, "tools", f), join(root, "tools", f));
  pon("tools/layers.mjs", "export const checkLayers = () => [];");
  pon("tools/tipos.ts", `export const puerta = () => [true, "stub"];`);
  pon("tools/tamano.mjs", "export const TOPE_GZ = 1, topeBr = () => 1, avisoMargen = () => false, construir = () => {}, medirArranque = () => ({ pasa: true, totalGz: 1, totalBr: 1, ficheros: [] });");
  pon("packages/cli/src/run.ts", `export const runHeadless = (o) => ({ hash: String(o.seed), bytesPerClientPerSec: 1, avgVisible: 1, tickP50ms: 1, tickP99ms: 1 });`);
  pon("test/restaurar-bloqueo.test.ts", `import { test } from "node:test";\ntest("alone", () => {});`);
  pon("test/fake.test.ts", `import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("fine", () => {});\n${cuerpo}`);
  pon("test/inestables.json", JSON.stringify({ tests }));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // or the inner `node --test` would report to this one
  const r = spawnSync(process.execPath, ["tools/gates.mjs"], { cwd: root, encoding: "utf8", env });
  rmSync(root, { recursive: true, force: true });
  const lineas = r.stdout.trimEnd().split("\n");
  return { status: r.status, out: r.stdout, ultima: lineas.at(-1) };
}

test("a test that only passes on repeat is named at the end and the gate is not green", () => {
  const r = puerta(UNA_VEZ);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /INESTABLE SIN DECLARAR: test\/fake\.test\.ts · fails once/);
  assert.match(r.out, /declarar: node tools\/inestables\.ts declarar 'test\/fake\.test\.ts' 'fails once' 'motivo'/);
  assert.equal(r.ultima, "Inestables: 1 (0 declaradas, 1 sin declarar).");
});

test("a whole file that breaks once is named too, by its path inside the tree", () => {
  const r = puerta(`if (!existsSync("mark")) { writeFileSync("mark", ""); throw new Error("boot"); }`.replace(/^/, `import { existsSync, writeFileSync } from "node:fs";\n`));
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /INESTABLE SIN DECLARAR: test\/fake\.test\.ts · test\/fake\.test\.ts/);
});

test("declared, the gate passes and names it", () => {
  const r = puerta(UNA_VEZ, [entrada(hace(30))]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /INESTABLE declarada \(.*, load\): test\/fake\.test\.ts · fails once/);
  assert.equal(r.ultima, "Inestables: 1 (1 declaradas, 0 sin declarar).");
});

test("an entry older than 30 days stops covering; a list over the cap or with a future date is red", () => {
  const vieja = puerta(UNA_VEZ, [entrada(hace(31))]);
  assert.equal(vieja.status, 1, vieja.out);
  assert.match(vieja.out, /caducó/);
  assert.equal(puerta("", Array.from({ length: TOPE + 1 }, (_, i) => entrada(HOY, `t${i}`))).status, 1);
  assert.equal(puerta("", [entrada(hace(-2))]).status, 1);
});

test("a real failure stays red, declared or not; a clean run stays green with zero", () => {
  const rota = puerta(SIEMPRE, [entrada(HOY, "always fails")]);
  assert.equal(rota.status, 1, rota.out);
  assert.equal(rota.ultima, "Inestables: 0 (0 declaradas, 0 sin declarar).");
  const limpia = puerta("");
  assert.equal(limpia.status, 0, limpia.out);
  assert.equal(limpia.ultima, "Inestables: 0 (0 declaradas, 0 sin declarar).");
});

test("the one-step order declares, renews and respects the cap; the list in the repository is well formed", () => {
  const root = mkdtempSync(join(tmpdir(), "inestables-"));
  mkdirSync(join(root, "test"));
  writeFileSync(join(root, "test/inestables.json"), JSON.stringify({ tests: [entrada(hace(40), "old")] }));
  for (let i = 0; i < TOPE; i++) assert.equal(declarar(root, { file: "test/a.test.ts", test: `t${i}`, reason: "load" }), "");
  assert.equal(declarar(root, { file: "test/a.test.ts", test: "t0", reason: "again" }), "");
  assert.match(declarar(root, { file: "test/a.test.ts", test: "one more", reason: "load" }), /tope/);
  assert.equal(leerLista(root).vigentes.length, TOPE);
  rmSync(root, { recursive: true, force: true });
  assert.deepEqual(leerLista(repo).errores, []);
});
