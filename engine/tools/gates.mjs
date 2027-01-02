// Gates: the numbers that judge every change; nice'd by the caller. The full run takes minutes, nearly all of it the unit tests.
// Usage: npm run gates                          every gate, every test
//        npm run gates -- --rapidas [<commit>]  same gates, only the tests that name what changed since <commit> (origin/main)
import { testConcurrency } from "./test-concurrency.mjs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkLayers } from "./layers.mjs";
import { runHeadless } from "../packages/cli/src/run.ts";
import { medirArranque, construir, TOPE_GZ, topeBr, avisoMargen } from "./tamano.mjs";
import { puerta as puertaTipos } from "./tipos.ts";
import { leerLista, resumen } from "./inestables.ts";

const root = join(fileURLToPath(import.meta.url), "../..");
const rows = [];
const gate = (name, budget, fn) => {
  const t0 = performance.now();
  let ok = false, got = "";
  try { [ok, got] = fn(); } catch (e) { got = String(e.message ?? e); }
  rows.push({ name, budget, got, state: ok ? "OK" : "FALLA", ms: Math.round(performance.now() - t0) });
};

// Wall-clock tests keep their original budget and run ALONE (nothing else in flight), once, before the rest of the suite: files here are
// taken out of the concurrent run and run in a process of their own. `npm test` is untouched (it still runs every file together).
const AISLADAS = ["test/restaurar-bloqueo.test.ts"];
const todas = readdirSync(join(root, "test")).filter((f) => f.endsWith(".test.ts")).sort().map((f) => `test/${f}`);

// --rapidas: a changed test runs; any other changed file (committed or not) picks the tests whose text holds the end of its path
// (`dir/file.ts`, `pkg/src/file.ts`, a test/ helper by file name). It does not follow imports of imports: the full run does.
const elegir = (ref) => {
  const git = (...a) => {
    const r = spawnSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
    if (r.status === 0) return r.stdout;
    console.error(`--rapidas: git ${a.join(" ")} falló. Pasa un commit que exista (--rapidas <sha>), trae origin/main (git fetch) o corre todo: npm run gates`);
    process.exit(2);
  };
  const sha = git("rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`).trim();
  const desde = git("merge-base", sha, "HEAD").trim();
  const cambiados = [git("diff", "--name-only", "--no-renames", "-z", desde), git("ls-files", "--others", "--exclude-standard", "-z")]
    .join("").split("\0").filter((f) => f && !f.startsWith("node_modules/"));
  const claves = cambiados.filter((f) => !/^test\/[^/]+\.test\.ts$/.test(f)).map((f) => {
    const t = f.split("/");
    return t.slice(t[0] === "test" ? -1 : t.at(-2) === "src" ? -3 : -2).join("/");
  });
  const nombra = (f) => { const s = readFileSync(join(root, f), "utf8"); return claves.some((k) => s.includes(k)); };
  return { desde, pruebas: todas.filter((f) => cambiados.includes(f) || nombra(f)) };
};
const opcion = process.argv.indexOf("--rapidas");
const tanda = opcion < 0 ? null : elegir(process.argv[opcion + 1] ?? "origin/main");
const elegidas = tanda?.pruebas ?? todas;
const aisladas = AISLADAS.filter((f) => elegidas.includes(f));
const resto = elegidas.filter((f) => !AISLADAS.includes(f));
// `node --test` with no file would run the whole tree: an empty list is never handed to it
const NADA = { status: 0, stdout: "ℹ pass 0\nℹ fail 0\n", casos: [] };

// Flaky tests (failed, then passed alone) are named at the end and need an entry in test/inestables.json (tools/inestables.ts).
const inestables = [];
const lista = leerLista(root);
// `node --test` with the usual report on stdout plus one JSON line per test, to know WHICH test failed and which passed on repeat
const probar = (ficheros) => {
  const dir = mkdtempSync(join(tmpdir(), "gates-"));
  const jsonl = join(dir, "casos.jsonl");
  const r = spawnSync(process.execPath, ["--test", `--test-concurrency=${testConcurrency()}`, "--test-reporter=spec", "--test-reporter-destination=stdout",
    `--test-reporter=${pathToFileURL(join(root, "tools/inestables.ts"))}`, `--test-reporter-destination=${jsonl}`, ...ficheros], { cwd: root, encoding: "utf8" });
  let casos = [];
  try { casos = readFileSync(jsonl, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { /* no report: nothing can count as passed on repeat */ }
  rmSync(dir, { recursive: true, force: true });
  return { ...r, casos };
};

gate("pruebas unitarias", "todas en verde", () => {
  const ausentes = AISLADAS.filter((f) => !todas.includes(f));
  if (ausentes.length) return [false, `prueba aislada que no existe: ${ausentes.join(", ")}`];
  const num = (o, k) => Number(o.stdout.match(new RegExp(`ℹ ${k} (\\d+)`))?.[1] ?? 0);
  if (!elegidas.length) return [true, "ninguna prueba nombra lo cambiado"];
  const sola = aisladas.length ? spawnSync(process.execPath, ["--test", ...aisladas], { cwd: root, encoding: "utf8" }) : NADA;
  if (sola.status !== 0) {
    process.stderr.write(sola.stdout.slice(sola.stdout.lastIndexOf("✖ failing tests")));
    return [false, `aisladas (${aisladas.join(", ")}): ${num(sola, "pass")} bien, ${num(sola, "fail")} mal, sin repetir`];
  }
  const r0 = resto.length ? probar(resto) : NADA;
  // same shape the rest of the gate always read: totals of the concurrent run plus the isolated ones
  const r = { status: r0.status, stdout: r0.stdout.replace(/ℹ pass (\d+)/, (_, n) => `ℹ pass ${Number(n) + num(sola, "pass")}`) };
  const pass = r.stdout.match(/ℹ pass (\d+)/)?.[1], fail = r.stdout.match(/ℹ fail (\d+)/)?.[1];
  if (r.status === 0) return [true, `${pass} bien, ${fail} mal (${aisladas.length} aislada${aisladas.length > 1 ? "s" : ""} + ${resto.length} ficheros)`];
  // name what failed (the gate used to say only «1 mal»), then run ONLY those files once more, alone: a timing test that lost a
  // race with the rest of the suite on a shared runner passes there; a real failure fails again and the gate stays red
  const tras = r.stdout.slice(r.stdout.lastIndexOf("✖ failing tests"));
  const ficheros = [...new Set([...tras.matchAll(/test at (?:\S*\/)?(test\/[^\s:]+\.test\.ts):\d+/g)].map((m) => m[1]))];
  for (const l of tras.split("\n").filter((x) => /^✖ /.test(x) && !/failing tests/.test(x))) console.error(`[pruebas unitarias] falló: ${l.slice(2)}`);
  if (!ficheros.length) return [false, `${pass} bien, ${fail} mal`];
  const otra = probar(ficheros);
  console.error(`[pruebas unitarias] repetidas solas (${ficheros.join(", ")}): ${otra.status === 0 ? "bien" : "mal otra vez"}`);
  if (otra.status !== 0) process.stderr.write(otra.stdout.slice(otra.stdout.lastIndexOf("✖ failing tests")));
  for (const c of r0.casos.filter((x) => !x.ok)) {
    const es = (x) => x.file === c.file && x.test === c.test;
    // a file or a hook that broke once leaves no "pass" of its own behind: a clean repeat is its pass
    const paso = !otra.casos.some((x) => !x.ok && es(x)) && (otra.status === 0 || otra.casos.some((x) => x.ok && es(x)));
    if (paso && !inestables.some(es)) inestables.push({ file: c.file, test: c.test });
  }
  // green on repeat but the report named nothing: still not silent
  if (otra.status === 0 && !r0.casos.some((x) => !x.ok)) inestables.push({ file: ficheros.join(", "), test: "(sin nombre)" });
  return [otra.status === 0, `${pass} bien, ${fail} mal; repetidas solas: ${otra.status === 0 ? "bien" : "mal"} (${ficheros.join(", ")})`];
});

gate("inestables", "todas declaradas", () => {
  const r = resumen(inestables, lista);
  return [r.ok, `${inestables.length} (${r.sinDeclarar} sin declarar)${lista.errores.length ? " · lista mal" : ""}`];
});

gate("capas", "0 imports prohibidos", () => {
  const v = checkLayers(root);
  return [v.length === 0, v.length ? v[0] : "0"];
});

// strict TypeScript as a ratchet (BACKLOG D1): a package at 0 errors stays at 0, a file with errors may not get more
gate("tipos (tsc estricto)", "0 errores nuevos", () => puertaTipos());

let base;
gate("determinismo", "misma semilla = misma huella", () => {
  const a = runHeadless({ ticks: 2000, seed: 42, bots: 50, k: 50 });
  const b = runHeadless({ ticks: 2000, seed: 42, bots: 50, k: 50 });
  const c = runHeadless({ ticks: 200, seed: 43, bots: 50, k: 50 });
  base = a;
  return [a.hash === b.hash && a.hash !== c.hash, `${a.hash} = ${b.hash}`];
});

gate("ancho de banda (K=50, 10 Hz)", "≤ 70 kbit/s por persona", () => {
  const kbit = (base.bytesPerClientPerSec * 8) / 1000;
  return [kbit <= 70, `${kbit.toFixed(1)} kbit/s, ve ${base.avgVisible} de media`];
});

gate("plaza de 1.000, un hilo", "tick p99 ≤ 25 ms", () => {
  const r = runHeadless({ ticks: 100, seed: 7, bots: 1000, k: 50, warmup: 20 });
  return [r.tickP99ms <= 25, `p50 ${r.tickP50ms} ms · p99 ${r.tickP99ms} ms`];
});

gate("tamaño de la página (D2)", `≤ ${TOPE_GZ / 1000} kB gz · ≤ ${(topeBr() / 1000).toFixed(0)} kB br`, () => {
  construir();
  const m = medirArranque();
  const margen = avisoMargen(m);
  return [m.pasa, `${(m.totalGz / 1000).toFixed(1)} kB gz · ${(m.totalBr / 1000).toFixed(1)} kB br en ${m.ficheros.length} ficheros${margen ? " · AVISO: margen < 20 kB" : ""}`];
});

const w = (s, n) => String(s).padEnd(n);
console.log(`\n${w("Puerta", 34)}${w("Debe", 32)}${w("Sale", 44)}${w("Estado", 8)}ms`);
console.log("-".repeat(124));
for (const r of rows) console.log(`${w(r.name, 34)}${w(r.budget, 32)}${w(r.got, 44)}${w(r.state, 8)}${r.ms}`);
const failed = rows.filter((r) => r.state === "FALLA").length;
if (tanda) console.log(`\nTanda corta: ${elegidas.length} de ${todas.length} ficheros de prueba, por lo cambiado desde ${tanda.desde.slice(0, 10)}. La entera: npm run gates`);
console.log(failed ? `\n${failed} puerta(s) en rojo.` : "\nTodas las puertas que bloquean, en verde.");
for (const l of resumen(inestables, lista).lineas) console.log(l);
process.exit(failed ? 1 : 0);
