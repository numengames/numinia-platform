// tools/tramos.mjs: one report per slice of the unpublished history, without touching the repository it reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { carpeta } from "./util/tmp.ts";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));

function escenario() {
  const dir = carpeta("tramos-test-"), repo = join(dir, "repo"), salida = join(dir, "salida"), trabajo = join(dir, "trabajo");
  mkdirSync(repo);
  const git = (...a: string[]) => {
    const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@localhost", "-c", "commit.gpgsign=false", ...a], { cwd: repo, env, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
  };
  const commit = (ficheros: Record<string, string>) => {
    for (const [f, t] of Object.entries(ficheros)) { mkdirSync(dirname(join(repo, f)), { recursive: true }); writeFileSync(join(repo, f), t); }
    git("add", "."); git("commit", "-q", "-m", `add ${Object.keys(ficheros)[0]}`);
    return git("rev-parse", "HEAD");
  };
  git("init", "-q", "-b", "main");
  // the cut's gates: red when the cut carries `rojo`; they also prove they run in an extracted copy that lists its files
  const base = commit({ "tools/gates.mjs": `import { existsSync } from "node:fs"; import { spawnSync } from "node:child_process";
const n = spawnSync("git", ["ls-files"], { encoding: "utf8" }).stdout.split("\\n").filter(Boolean).length;
console.log("\\nPuerta  Debe  Sale\\nficheros " + n); process.exit(existsSync("rojo") ? 1 : 0);\n` });
  const uno = commit({ "schemas/a.json": "{}\n", ".changeset/uno.md": `---\n"numinia-engine": minor\n---\n\n## 2026-12-01 10:00 · x · First thing · hecho\n- Qué: something people notice.\n` });
  const dos = commit({ rojo: "1\n" });
  writeFileSync(join(dir, "cortes.json"), JSON.stringify({ base, cortes: [{ tramo: 1, corte: uno, etiqueta: "a" }, { tramo: 2, corte: dos, etiqueta: "b" }] }));
  // a stand-in scanner: one finding when the range is the second slice's
  // TMPDIR may be inside a package with type: module. The stand-in uses require.
  const escaner = join(dir, "escaner.cjs");
  writeFileSync(escaner, `#!/usr/bin/env node
const { writeFileSync } = require("node:fs"); const a = process.argv;
const hay = a.at(-1).includes(" ${dos} ");
writeFileSync(a[a.indexOf("--report-path") + 1], JSON.stringify(hay ? [{ File: "rojo", StartLine: 1, RuleID: "generic-api-key", Commit: "${dos}", Secret: "REDACTED" }] : []));
process.exit(hay ? 1 : 0);\n`);
  chmodSync(escaner, 0o755);
  const correr = (...a: string[]) => {
    const r = spawnSync(process.execPath, [join(RAIZ, "tools/tramos.mjs"), "--raiz", repo, "--cortes", join(dir, "cortes.json"),
      "--salida", salida, "--trabajo", trabajo, "--gitleaks", escaner, ...a], { env, encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout;
  };
  const estado = () => [git("show-ref"), git("status", "--porcelain"), git("count-objects", "-v"), readdirSync(join(repo, ".git")).join()].join("\n");
  const leer = (f: string) => readFileSync(join(salida, f), "utf8");
  return { salida, trabajo, correr, estado, leer };
}

test("1 · each slice reports commits, files, changes, formats, gates and secrets", () => {
  const e = escenario();
  e.correr();
  const a = JSON.parse(e.leer("tramo-01.json")), b = JSON.parse(e.leer("tramo-02.json"));
  assert.deepEqual([a.commits, a.ficheros.total, a.puertas.rc, a.claves.rc, a.claves.avisos.length], [1, 2, 0, 0, 0]);
  assert.deepEqual(a.formatos.ficheros.map((f: { ruta: string }) => f.ruta), ["schemas/a.json"]);
  assert.deepEqual([b.puertas.rc, b.claves.rc, b.claves.avisos[0].fichero], [1, 1, "rojo"]);
  assert.match(e.leer("tramo-01.md"), /\(minor\) x · First thing: something people notice\./);
  assert.match(e.leer("tramo-01.md"), /ficheros 3/);
  assert.match(e.leer("INDICE.md"), /\| 2 \| \w{8} \| 1 \| 1 \| rc 1 \| rc 1, 1 /);
});

test("2 · the repository is not written and no disposable folder stays", () => {
  const e = escenario(), antes = e.estado();
  e.correr();
  assert.equal(e.estado(), antes);
  assert.deepEqual(readdirSync(e.trabajo), []);
});

test("3 · one slice alone, then a later run continues with the missing ones", () => {
  const e = escenario();
  e.correr("--tramo", "2");
  assert.deepEqual(readdirSync(e.salida).filter((f) => f.endsWith(".json")), ["tramo-02.json"]);
  assert.match(e.leer("INDICE.md"), /\| 1 \| \w{8} \| pendiente/);
  const r = e.correr();
  assert.match(r, /2: ya hecho/);
  assert.doesNotMatch(r, /1: ya hecho/);
});

test("4 · the cuts file is a numbered list of full commit ids", () => {
  const d = JSON.parse(readFileSync(join(RAIZ, "tools/tramos.json"), "utf8"));
  assert.ok(d.cortes.length >= 11);
  d.cortes.forEach((c: { tramo: number; corte: string }, i: number) => { assert.equal(c.tramo, i + 1); assert.match(c.corte, /^[0-9a-f]{40}$/); });
});
