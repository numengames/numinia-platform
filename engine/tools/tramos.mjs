#!/usr/bin/env node
// One report per slice of the unpublished history, so the owner can decide what goes up. It never pushes and never writes
// in the repository: each cut is extracted with `git archive` into a disposable folder, its own gates run there, and the
// secret scanner reads the slice's commits.
//   node tools/tramos.mjs [--tramo 3 | --tramo 3,4] [--salida <dir>] [--rehacer] [--sin-puertas] [--gitleaks <bin>]
// Running it again continues: a slice that already has a complete report is skipped. The cuts live in tools/tramos.json.
// The gates are heavy: run it as `flock $TMPDIR/puertas.lock nice -n 19 node tools/tramos.mjs …`.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFragmento } from "./lib/cambios.mjs";

const FORMATOS = ["schemas", "packages/schema", "packages/net", "packages/sim", "features/formatos.ts", "limits.json",
  "package.json", "package-lock.json", ".github/workflows", ".gitleaks.toml"];
const MARCA = ".tramos"; // only a folder that carries it is ever deleted

const { values: op } = opciones(process.argv.slice(2));
const raiz = resolve(op.raiz ?? fileURLToPath(new URL("..", import.meta.url)));
const salida = resolve(op.salida ?? join(tmpdir(), "tramos-informe"));
const trabajo = resolve(op.trabajo ?? tmpdir());
const gitleaks = op.gitleaks ?? "gitleaks";
// an inherited GIT_DIR would send the throwaway repository's writes into the real one
const entorno = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_") && k !== "NODE_TEST_CONTEXT"));

function opciones(args) {
  const values = {};
  const conValor = ["raiz", "cortes", "salida", "trabajo", "tramo", "gitleaks", "modulos"], solas = ["rehacer", "sin-puertas"];
  for (let i = 0; i < args.length; i++) {
    const k = args[i].replace(/^--/, "");
    if (solas.includes(k)) values[k] = true;
    else if (conValor.includes(k) && args[i + 1] !== undefined) values[k] = args[++i];
    else fallar(`opción desconocida o sin valor: ${args[i]}`);
  }
  return { values };
}

function fallar(texto) { console.error(`[tramos] ${texto}`); process.exit(2); }

function correr(orden, args, o = {}) {
  const r = spawnSync(orden, args, { encoding: "utf8", env: entorno, maxBuffer: 256 * 1024 * 1024, ...o });
  if (r.error && r.error.code !== "ETIMEDOUT") fallar(`no se pudo ejecutar ${orden}: ${r.error.message}`);
  if (r.signal && r.error?.code !== "ETIMEDOUT") throw new Error(`pasada cortada (${r.signal})`);
  return r;
}

function git(dir, ...args) {
  const r = correr("git", ["--no-optional-locks", "-C", dir, "-c", "core.quotepath=false", ...args]);
  if (r.status !== 0) fallar(`git ${args[0]}: ${r.stderr.trim()}`);
  return r.stdout;
}

const lineas = (t) => t.split("\n").filter(Boolean);
const ver = (ref, ruta) => { const r = correr("git", ["-C", raiz, "show", `${ref}:${ruta}`]); return r.status === 0 ? r.stdout : null; };

function numstat(rango, rutas = []) {
  return lineas(git(raiz, "diff", "--numstat", "--no-renames", rango, "--", ...rutas)).map((l) => {
    const [mas, menos, ruta] = l.split("\t");
    return { ruta, mas: Number(mas) || 0, menos: Number(menos) || 0 };
  });
}

function cambios(rango, corte) {
  return lineas(git(raiz, "diff", "--name-only", "--no-renames", "--diff-filter=AM", rango, "--", ".changeset"))
    .filter((f) => f.endsWith(".md") && !f.endsWith("README.md"))
    .map((f) => {
      try {
        const c = parseFragmento(ver(corte, f), f);
        const titulo = /^## \S+ \S+ · (.+) · [^·]+$/m.exec(c.cuerpo)?.[1] ?? f;
        const que = /^- Qué: (.+)$/m.exec(c.cuerpo)?.[1] ?? "";
        return { fichero: f, salto: Object.values(c.bumps)[0], titulo, que };
      } catch (e) { return { fichero: f, salto: "ilegible", titulo: f, que: String(e.message) }; }
    });
}

// The reference fingerprint pinned by the engine test: the clearest sign that a format changed.
const huella = (ref) => /assert\.equal\(hex\(h\), "([0-9a-f]{8})"\)/.exec(ver(ref, "test/engine.test.ts") ?? "")?.[1] ?? null;

/** Scans the commits of the slice (merge resolutions included). Values are redacted and never copied into the report. */
function escanear(config, rango, informe) {
  const r = correr(gitleaks, ["git", raiz, "--redact", "--no-banner", "--report-format", "json", "--report-path", informe,
    ...(config ? ["--config", config] : []), `--log-opts=--diff-merges=first-parent ${rango}`]);
  let avisos = [];
  if (existsSync(informe)) {
    const vistos = new Map(JSON.parse(readFileSync(informe, "utf8") || "[]").map((a) => [`${a.File}:${a.StartLine}:${a.RuleID}`,
      { fichero: a.File, linea: a.StartLine, regla: a.RuleID, commit: String(a.Commit).slice(0, 8) }]));
    avisos = [...vistos.values()];
  }
  // rc 1 means "findings"; anything else, or a 1 with nothing to show, is a scan that did not happen
  const fallo = r.status !== 0 && !(r.status === 1 && avisos.length);
  return { rc: r.status, avisos, error: fallo ? (r.stderr || r.stdout).trim().split("\n").slice(-3).join(" · ") : null };
}

function puertas(corte, carpeta, registro) {
  const src = join(carpeta, "src"), tmp = join(carpeta, "tmp"), tar = join(carpeta, "corte.tar");
  mkdirSync(src); mkdirSync(tmp);
  git(raiz, "archive", "--format=tar", `--output=${tar}`, corte);
  const x = correr("tar", ["-xf", tar, "-C", src]);
  if (x.status !== 0) fallar(`tar: ${x.stderr.trim()}`);
  rmSync(tar);
  // some checks list the tracked files: give the extracted cut a throwaway repository of its own
  git(src, "init", "-q");
  git(src, "add", "-A", "-f", ".");
  const modulos = resolve(op.modulos ?? join(raiz, "node_modules"));
  // a copy, not a link: relative links inside must point into the cut
  if (existsSync(modulos)) {
    const c = correr("cp", ["-a", "--reflink=auto", modulos, join(src, "node_modules")]);
    if (c.status !== 0) fallar(`cp node_modules: ${c.stderr.trim()}`);
  }
  if (!existsSync(join(src, "tools/gates.mjs"))) return { rc: null, resumen: ["el corte no trae tools/gates.mjs"] };
  const env = { ...entorno, TMPDIR: tmp };
  if (existsSync(join(src, "tools/novedades-generar.mjs"))) correr(process.execPath, ["tools/novedades-generar.mjs"], { cwd: src, env });
  const t0 = Date.now();
  const r = correr(process.execPath, ["tools/gates.mjs"], { cwd: src, env, timeout: 30 * 60_000 });
  const texto = `${r.stdout}\n${r.stderr}`;
  writeFileSync(registro, texto);
  const i = r.stdout.lastIndexOf("\nPuerta ");
  const resumen = lineas(i >= 0 ? r.stdout.slice(i) : texto.slice(-2000));
  const fallos = [...new Set(lineas(texto).filter((l) => /^\[pruebas unitarias\] |^\s*✖ /.test(l)).map((l) => l.trim()))].slice(0, 20);
  return { rc: r.status, segundos: Math.round((Date.now() - t0) / 1000), resumen, fallos };
}

function informeDe(t) {
  const rango = `${t.prev}...${t.corte}`, commits = [t.corte, `^${t.prev}`, `^${t.base}`];
  const carpeta = join(trabajo, `tramo-${t.id}-${t.corte.slice(0, 8)}`);
  borrar(carpeta); // left over by an interrupted run
  mkdirSync(carpeta);
  writeFileSync(join(carpeta, MARCA), "");
  try {
    const asuntos = lineas(git(raiz, "log", "--first-parent", "--reverse", "--format=%h %s", ...commits));
    const ficheros = numstat(rango);
    const estados = lineas(git(raiz, "diff", "--name-status", "--no-renames", rango)).map((l) => l[0]);
    // the configuration that would judge this push is the cut's own; the last cut's one tells old test strings apart
    const config = (ref, nombre) => {
      const texto = ver(ref, ".gitleaks.toml");
      if (texto === null) return null;
      writeFileSync(join(carpeta, nombre), texto);
      return join(carpeta, nombre);
    };
    const claves = escanear(config(t.corte, "propia.toml"), commits.join(" "), join(carpeta, "claves.json"));
    const clavesUltima = t.corte === t.ultimo ? claves
      : escanear(config(t.ultimo, "ultima.toml"), commits.join(" "), join(carpeta, "claves-ultima.json"));
    const lock = ver(t.corte, "package-lock.json");
    const lockInstalado = existsSync(join(raiz, "package-lock.json")) ? readFileSync(join(raiz, "package-lock.json"), "utf8") : null;
    return {
      tramo: t.tramo, etiqueta: t.etiqueta, corte: t.corte, anterior: t.prev, base: t.base,
      commits: Number(git(raiz, "rev-list", "--count", ...commits)),
      asuntos,
      ficheros: { total: ficheros.length, nuevos: estados.filter((e) => e === "A").length, borrados: estados.filter((e) => e === "D").length,
        mas: ficheros.reduce((a, f) => a + f.mas, 0), menos: ficheros.reduce((a, f) => a + f.menos, 0), lista: ficheros.map((f) => f.ruta) },
      formatos: { huella: [huella(t.prev), huella(t.corte)], ficheros: numstat(rango, FORMATOS) },
      cambios: cambios(rango, t.corte),
      claves, clavesUltima,
      dependenciasDistintas: lock !== lockInstalado,
      puertas: op["sin-puertas"] ? null : puertas(t.corte, carpeta, join(salida, `tramo-${t.id}-puertas.log`)),
    };
  } finally {
    borrar(carpeta);
  }
}

function borrar(carpeta) {
  if (!existsSync(carpeta)) return;
  if (!existsSync(join(carpeta, MARCA)) || !carpeta.startsWith(trabajo + sep)) fallar(`no borro ${carpeta}: no la creó esta herramienta`);
  rmSync(carpeta, { recursive: true, force: true, maxRetries: 3 });
}

const rc = (p) => (p === null ? "no lanzadas" : `rc ${p.rc ?? "sin salida"}`);
const corto = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function escaneo(titulo, c) {
  return [`${titulo}: rc ${c.rc}, ${c.error ? `NO SE PUDO MIRAR (${c.error})` : `${c.avisos.length} aviso(s)`}`,
    ...c.avisos.map((a) => `- ${a.fichero}:${a.linea} · ${a.regla} · ${a.commit}`)];
}

function markdown(i) {
  const saltos = ["major", "minor", "patch", "ilegible"].map((s) => [s, i.cambios.filter((c) => c.salto === s).length]).filter(([, n]) => n);
  const f = i.ficheros;
  return [
    `# Tramo ${i.tramo} · ${i.etiqueta} · ${i.corte.slice(0, 8)}`, "",
    `Desde ${i.anterior.slice(0, 8)} (ya publicado: ${i.base.slice(0, 8)}).`, "",
    `- Commits: ${i.commits} (${i.asuntos.length} en la línea principal)`,
    `- Ficheros: ${f.total} (${f.nuevos} nuevos, ${f.borrados} borrados), +${f.mas} / −${f.menos}`,
    `- Puertas: ${rc(i.puertas)}`,
    `- Buscador de claves: rc ${i.claves.rc}, ${i.claves.error ? "no se pudo mirar" : `${i.claves.avisos.length} aviso(s)`}`, "",
    "## Qué trae", "",
    `${i.cambios.length} notas de cambio${saltos.length ? `: ${saltos.map(([s, n]) => `${n} ${s}`).join(", ")}` : ""}.`, "",
    ...i.cambios.map((c) => `- (${c.salto}) ${c.titulo}${c.que ? `: ${corto(c.que, 240)}` : ""}`), "",
    "## Formatos, límites, dependencias y publicación", "",
    `Huella de referencia: ${i.formatos.huella[0] === i.formatos.huella[1] ? `sin cambio (${i.formatos.huella[1] ?? "no encontrada"})` : `${i.formatos.huella[0]} → ${i.formatos.huella[1]}`}`, "",
    ...(i.formatos.ficheros.length ? i.formatos.ficheros.map((x) => `- ${x.ruta} +${x.mas} / −${x.menos}`) : ["Sin diferencias."]), "",
    "## Puertas", "",
    ...(i.puertas ? ["```", ...i.puertas.resumen, ...(i.puertas.fallos ?? []), "```"] : ["No lanzadas."]),
    ...(i.puertas && i.dependenciasDistintas ? ["", "Aviso: el corte pide otro `package-lock.json`; las puertas han usado las dependencias ya instaladas."] : []), "",
    "## Claves", "",
    ...escaneo("Con la configuración del corte", i.claves),
    ...escaneo("Con la configuración del último corte", i.clavesUltima), "",
    "## Commits de la línea principal", "", ...i.asuntos.map((a) => `- ${a}`), "",
    "## Lista de ficheros", "", ...f.lista.map((r) => `- ${r}`), "",
  ].join("\n");
}

function guardar(ruta, texto) { writeFileSync(`${ruta}.parcial`, texto); renameSync(`${ruta}.parcial`, ruta); }
const leer = (ruta) => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return null; } };

const datos = JSON.parse(readFileSync(op.cortes ?? join(raiz, "tools/tramos.json"), "utf8"));
const hash = (ref) => git(raiz, "rev-parse", "--verify", `${ref}^{commit}`).trim();
const base = hash(datos.base);
const todos = datos.cortes.map((c) => ({ ...c, corte: hash(c.corte), base, id: String(c.tramo).padStart(2, "0") }));
todos.forEach((t, n) => {
  t.prev = n ? todos[n - 1].corte : base;
  t.ultimo = todos.at(-1).corte;
  // the first cut may predate the merge of what is already published, so only cuts are checked against each other
  if (n && correr("git", ["-C", raiz, "merge-base", "--is-ancestor", t.prev, t.corte]).status !== 0) fallar(`el corte ${t.tramo} no contiene al anterior`);
});
const pedidos = op.tramo ? op.tramo.split(",").map((n) => todos.find((t) => t.tramo === Number(n)) ?? fallar(`no hay tramo ${n}`)) : todos;
if (salida === raiz || salida.startsWith(raiz + sep)) fallar("--salida no puede estar dentro del repositorio");
mkdirSync(salida, { recursive: true });
mkdirSync(trabajo, { recursive: true });
const sueltos = Number(git(raiz, "rev-list", "--count", "--first-parent", `${todos.at(-1).corte}..HEAD`));

for (const t of pedidos) {
  const json = join(salida, `tramo-${t.id}.json`), ya = leer(json);
  if (!op.rehacer && ya && ya.corte === t.corte && ya.anterior === t.prev && !ya.claves.error && !ya.clavesUltima.error && (ya.puertas || op["sin-puertas"])) {
    console.log(`[tramos] ${t.tramo}: ya hecho, se salta`);
  } else {
    console.log(`[tramos] ${t.tramo}: ${t.corte.slice(0, 8)}…`);
    let i;
    try { i = informeDe(t); } catch (e) { console.error(`[tramos] ${t.tramo}: ${e.message}`); process.exit(130); }
    guardar(join(salida, `tramo-${t.id}.md`), markdown(i));
    guardar(json, JSON.stringify(i, null, 2));
    console.log(`[tramos] ${t.tramo}: puertas ${rc(i.puertas)} · claves rc ${i.claves.rc} (${i.claves.avisos.length} avisos) → tramo-${t.id}.md`);
  }
}

const filas = todos.map((t) => {
  const i = leer(join(salida, `tramo-${t.id}.json`));
  if (!i || i.corte !== t.corte || i.anterior !== t.prev) return `| ${t.tramo} | ${t.corte.slice(0, 8)} | pendiente | | | |`;
  return `| ${t.tramo} | ${t.corte.slice(0, 8)} | ${i.commits} | ${i.ficheros.total} | ${rc(i.puertas)} | rc ${i.claves.rc}, ${i.claves.avisos.length} (último: ${i.clavesUltima.avisos.length}) |`;
});
guardar(join(salida, "INDICE.md"), ["# Tramos sin subir", "", "| Tramo | Corte | Commits | Ficheros | Puertas | Claves: avisos |", "|---|---|---|---|---|---|", ...filas, "",
  ...(sueltos ? [`Aviso: hay ${sueltos} commit(s) después del último corte: falta añadir tramos en tools/tramos.json.`, ""] : [])].join("\n"));
console.log(`[tramos] índice: ${join(salida, "INDICE.md")}`);
