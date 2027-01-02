// `gates.mjs --rapidas`: the real runner over a throwaway git tree. Every make-believe test leaves a mark, so what ran is read
// from disk and not from the runner's own words. Only the other gates are stubbed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = join(import.meta.dirname, "..");
const PRUEBAS = ["restaurar-bloqueo", "usa-motor", "usa-ayuda", "ajena"];
const marca = (n: string, extra = "") => `import { test } from "node:test";
import { writeFileSync } from "node:fs";
${extra}
test("${n}", () => writeFileSync("ran-${n}", ""));`;

function arbol() {
  const root = mkdtempSync(join(tmpdir(), "rapidas-"));
  const pon = (f: string, s: string) => { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), s); };
  pon("package.json", `{"type":"module"}`);
  pon(".gitignore", "ran-*\n");
  mkdirSync(join(root, "tools"));
  for (const f of ["gates.mjs", "inestables.ts", "test-concurrency.mjs"]) copyFileSync(join(repo, "tools", f), join(root, "tools", f));
  pon("tools/layers.mjs", "export const checkLayers = () => [];");
  pon("tools/tipos.ts", `export const puerta = () => [true, "stub"];`);
  pon("tools/tamano.mjs", "export const TOPE_GZ = 1, topeBr = () => 1, avisoMargen = () => false, construir = () => {}, medirArranque = () => ({ pasa: true, totalGz: 1, totalBr: 1, ficheros: [] });");
  pon("packages/cli/src/run.ts", `export const runHeadless = (o) => ({ hash: String(o.seed), bytesPerClientPerSec: 1, avgVisible: 1, tickP50ms: 1, tickP99ms: 1 });`);
  pon("packages/motor/src/pieza.ts", "export const pieza = 1;");
  pon("test/util/ayuda.ts", "export const ayuda = 1;");
  pon("test/restaurar-bloqueo.test.ts", marca("restaurar-bloqueo"));
  pon("test/usa-motor.test.ts", marca("usa-motor", `import "../packages/motor/src/pieza.ts";`));
  pon("test/usa-ayuda.test.ts", marca("usa-ayuda", `import "./util/ayuda.ts";`));
  pon("test/ajena.test.ts", marca("ajena"));
  pon("test/inestables.json", `{"tests":[]}`);
  const git = (...a: string[]) => {
    const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: root, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git("init", "-q");
  const commit = () => { git("add", "."); git("commit", "-qm", "x"); return git("rev-parse", "HEAD"); };
  const base = commit();
  git("update-ref", "refs/remotes/origin/main", base);
  const correr = (...args: string[]) => {
    for (const f of readdirSync(root)) if (f.startsWith("ran-")) rmSync(join(root, f));
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT; // or the inner `node --test` would report to this one
    const r = spawnSync(process.execPath, ["tools/gates.mjs", ...args], { cwd: root, encoding: "utf8", env });
    return { status: r.status, out: r.stdout + r.stderr, ran: PRUEBAS.filter((n) => existsSync(join(root, `ran-${n}`))) };
  };
  return { root, pon, commit, git, base, correr };
}

test("only the tests that name what changed since origin/main run; without the option everything does", () => {
  const a = arbol();
  const nada = a.correr("--rapidas");
  assert.equal(nada.status, 0, nada.out);
  assert.deepEqual(nada.ran, []);
  assert.match(nada.out, /ninguna prueba nombra lo cambiado/);

  a.pon("packages/motor/src/pieza.ts", "export const pieza = 2;"); // not committed
  const una = a.correr("--rapidas");
  assert.equal(una.status, 0, una.out);
  assert.deepEqual(una.ran, ["usa-motor"]);
  assert.match(una.out, /Tanda corta: 1 de 4 ficheros/);

  const entera = a.correr();
  assert.equal(entera.status, 0, entera.out);
  assert.deepEqual(entera.ran, PRUEBAS);
  assert.doesNotMatch(entera.out, /Tanda corta/);
  rmSync(a.root, { recursive: true, force: true });
});

test("a given commit sets the start; a test helper, a new test and the isolated one are picked too", () => {
  const a = arbol();
  a.pon("test/util/ayuda.ts", "export const ayuda = 2;");
  const medio = a.commit();
  a.pon("test/restaurar-bloqueo.test.ts", `${marca("restaurar-bloqueo")}\n`);
  const desdeMedio = a.correr("--rapidas", medio);
  assert.equal(desdeMedio.status, 0, desdeMedio.out);
  assert.deepEqual(desdeMedio.ran, ["restaurar-bloqueo"]);
  const desdeBase = a.correr("--rapidas", a.base);
  assert.deepEqual(desdeBase.ran, ["restaurar-bloqueo", "usa-ayuda"]);
  a.pon("test/nueva.test.ts", `import { test } from "node:test";\ntest("boom", () => { throw new Error("boom"); });`);
  const rota = a.correr("--rapidas", medio);
  assert.equal(rota.status, 1, rota.out);
  assert.match(rota.out, /test\/nueva\.test\.ts/);
  rmSync(a.root, { recursive: true, force: true });
});

test("a start that git does not know stops at once and says how to go on", () => {
  const a = arbol();
  const r = a.correr("--rapidas", "no-such-ref");
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /Pasa un commit que exista/);
  assert.deepEqual(r.ran, []);
  rmSync(a.root, { recursive: true, force: true });
});
