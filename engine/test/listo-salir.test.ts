// tools/listo-salir.mjs (`npm run listo`) on a throwaway repository with every report written by hand: eight answers with their
// evidence, a report of another commit or of a dirty tree never counts, the owner's decisions are never taken, exit 0 / 1 / 2.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const GUION = fileURLToPath(new URL("../tools/listo-salir.mjs", import.meta.url));
const LEGS = ["e2e#chromium", "constructor"];
// composed, so that the secret scanner does not take a limit's name for the value of a key
const p99 = (escena: string) => ["tick", "p99", escena, "1000"].join("_");
type Obj = Record<string, unknown>;

function mundo(t: TestContext) {
  const raiz = mkdtempSync(join(tmpdir(), "listo-"));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const escribir = (f: string, x: unknown) => { mkdirSync(dirname(join(raiz, f)), { recursive: true }); writeFileSync(join(raiz, f), typeof x === "string" ? x : JSON.stringify(x)); };
  const git = (...a: string[]) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: raiz, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  escribir(".gitignore", ".run/\n");
  escribir(".changeset/README.md", "fragments\n");
  escribir("package.json", { version: "0.5.0", type: "module" });
  escribir("README.md", "> **Status:** version **0.5.x**\n");
  escribir("AGENTS.md", "The reference fingerprint is pinned in a test (`0123abcd` since then)\n");
  escribir("test/engine.test.ts", 'assert.equal(hex(h), "0123abcd");\n');
  escribir("docs/COMPATIBILIDAD.md", "## Tabla del contrato\n\n| Superficie |\n|---|\n| `cable` (x) |\n| `zip` (y) |\n");
  escribir("packages/net/src/index.ts", "export const WIRE_FORMAT = 4;\n");
  escribir("packages/server/src/mundo-zip.ts", "export const ESQUEMA = 2;\n");
  escribir("test/formato-distinto.test.ts", "// a server of format 1\n");
  escribir("test/mundo-zip.test.ts", "// mundo@1 zips\n");
  escribir("test/cifras-documentos.test.ts", 'import { test } from "node:test";\ntest("figures", () => {});\n');
  escribir("limits.json", { limits: [{ key: p99("plaza"), value: 25, state: "measured", test: "test/engine.test.ts" }, { key: p99("piezas"), value: 25, state: "config" }] });
  escribir("tools/novedades-generar.mjs", "");
  escribir("tools/piernas.mjs", `console.log(${JSON.stringify(`${LEGS.join("\n")}\n2 legs`)});\n`);
  git("init", "-q"); git("add", "."); git("commit", "-qm", "base");
  const commit = git("rev-parse", "HEAD");
  git("update-ref", "refs/remotes/origin/main", commit);

  /** Every report, all green, of `de` (the commit judged, unless a test says otherwise). */
  const informes = (de = commit, sucio = false) => {
    const pon = (id: string, x: Obj) => escribir(`.run/listo/evidencia/${id}.json`, { commit: de, sucio, fecha: "2030-01-01T00:00:00Z", orden: id, ...x });
    pon("gates", { veces: Array.from({ length: 20 }, () => ({ rc: 0, repeticiones: false })) });
    pon("superficies", { rc: 0, pruebas: ["test/formato-distinto.test.ts", "test/mundo-zip.test.ts", "test/feature.test.ts", "test/api-piezas.test.ts", "test/versiones-superficies.test.ts"] });
    pon("banco", { ejecuciones: ["plaza", "piezas"].flatMap((escena) => [1, 2, 3].map(() => ({ escena, rc: 0, informe: { personas: 1000, fiable: true, tickP99Ms: 8, entorno: { commit: de.slice(0, 7) } } }))) });
    pon("auditorias", { reuse: { limpio: true }, gitleaks: { limpio: true }, audit: { limpio: true } });
    pon("dist", { rc: 0, fichero: true, sinAviso: [] });
    pon("instalacion", { rc: 0 });
    pon("instalacion-real", { schema: "numinia-engine/instalacion@1", partes: Object.fromEntries(["instalador", "imagen", "actualizar", "volver"].map((p) => [p, { ok: true, orden: "by hand" }])) });
    pon("documentos", { rc: 0 });
    escribir(".run/piernas/a.json", { schema: "numinia-engine/piernas@1", commit: de, sucio, inicio: "2030-01-01T00:00:00Z", fin: "2030-01-01T01:00:00Z", todas: true, piernas: Object.fromEntries(LEGS.map((id) => [id, { resultado: "verde", commit: de }])) });
  };
  const listo = (...args: string[]) => {
    const r = spawnSync(process.execPath, [GUION, "--raiz", raiz, ...args], { encoding: "utf8" });
    let json: { condiciones: { n: number; estado: string; hacer: string; evidencia: Obj[] }[]; decideElDueno: { estado: string }[] } | null = null;
    try { json = JSON.parse(readFileSync(join(raiz, `.run/listo/${commit.slice(0, 8)}.json`), "utf8")); } catch { /* no report */ }
    return { rc: r.status, salida: r.stdout + r.stderr, json: json!, estados: json?.condiciones.map((c) => c.estado) ?? [] };
  };
  return { raiz, commit, escribir, informes, listo, git };
}

test("eight answers, each with evidence; all yes exits 0 and the owner's decisions stay the owner's", (t) => {
  const m = mundo(t);
  m.informes();
  const r = m.listo();
  assert.deepEqual(r.estados, Array(8).fill("sí"), r.salida);
  assert.equal(r.rc, 0);
  for (const c of r.json.condiciones) assert.ok(c.evidencia.length && c.evidencia.every((e) => e.orden && e.fichero && e.fecha && e.commit === m.commit), `condition ${c.n}`);
  assert.deepEqual(r.json.decideElDueno.map((d) => d.estado), ["decide el dueño", "decide el dueño"]);
  assert.match(readFileSync(join(m.raiz, `.run/listo/${m.commit.slice(0, 8)}.txt`), "utf8"), /decide el dueño/);
});

test("no report at all is «sin dato» with what to do, and exit 2", (t) => {
  const m = mundo(t);
  const r = m.listo();
  assert.equal(r.rc, 2, r.salida);
  assert.deepEqual(r.estados, ["sin dato", "sin dato", "sin dato", "sin dato", "sí", "sin dato", "sin dato", "sin dato"]);
  assert.ok(r.json.condiciones.filter((c) => c.estado !== "sí").every((c) => c.hacer));
  for (const c of r.json.condiciones) assert.ok(c.evidencia.length && c.evidencia.every((e) => e.orden && e.fichero && e.fecha && e.commit), `condition ${c.n}`);
});

test("reports of another commit are not evidence", (t) => {
  const m = mundo(t);
  m.informes("f".repeat(40));
  const r = m.listo();
  assert.equal(r.rc, 2, r.salida);
  assert.deepEqual(r.estados.filter((e) => e === "sí").length, 1, r.salida); // only the limits, read from the tree itself
  assert.match(r.salida, /otro commit/);
});

test("reports made on a dirty tree are not evidence, and a dirty tree has no evidence at all", (t) => {
  const m = mundo(t);
  m.informes(m.commit, true);
  const hechoSucio = m.listo();
  assert.equal(hechoSucio.rc, 2, hechoSucio.salida);
  assert.match(hechoSucio.salida, /cambios sin guardar/);
  assert.equal(hechoSucio.estados.filter((e) => e === "sí").length, 1);
  m.informes();
  m.escribir("README.md", "> **Status:** version **0.5.x** and an edit\n");
  const ahoraSucio = m.listo();
  assert.equal(ahoraSucio.rc, 2, ahoraSucio.salida);
  assert.deepEqual(ahoraSucio.estados, Array(8).fill("sin dato"));
});

test("a red leg, repeated gates or a slow p99 is a no, and a no wins over missing data (exit 1)", (t) => {
  const m = mundo(t);
  m.informes();
  // a later partial pass of the same commit with a red leg is not hidden by the earlier green one
  m.escribir(".run/piernas/b.json", { schema: "numinia-engine/piernas@1", commit: m.commit, sucio: false, inicio: "2030-01-02T00:00:00Z", todas: false, piernas: { constructor: { resultado: "inestable", commit: m.commit } } });
  const pon = (id: string, x: Obj) => m.escribir(`.run/listo/evidencia/${id}.json`, { commit: m.commit, sucio: false, fecha: "f", orden: id, ...x });
  pon("gates", { veces: [{ rc: 0, repeticiones: true }] });
  pon("banco", { ejecuciones: [{ escena: "plaza", informe: { personas: 1000, fiable: true, tickP99Ms: 40, entorno: { commit: m.commit.slice(0, 7) } } }] });
  rmSync(join(m.raiz, ".run/listo/evidencia/dist.json"));
  const r = m.listo();
  assert.equal(r.rc, 1, r.salida);
  assert.deepEqual([r.estados[0], r.estados[1], r.estados[3], r.estados[5]], ["no", "no", "no", "sin dato"]);
});

test("--correr runs the missing report on a clean tree and refuses on a dirty one", (t) => {
  const m = mundo(t);
  const r = m.listo("--correr", "--solo", "documentos");
  const informe = JSON.parse(readFileSync(join(m.raiz, ".run/listo/evidencia/documentos.json"), "utf8"));
  assert.deepEqual([informe.commit, informe.sucio, informe.rc], [m.commit, false, 0], r.salida);
  assert.match(readFileSync(join(m.raiz, ".run/listo/logs/documentos.log"), "utf8"), /figures/);
  m.escribir("extra.txt", "not saved");
  const sucio = m.listo("--correr", "--solo", "documentos");
  assert.equal(sucio.rc, 2);
  assert.match(sucio.salida, /cambios sin guardar/);
});
