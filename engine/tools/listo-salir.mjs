// Is this commit ready for the first stable version? Eight conditions, each answered yes, no or «sin dato» (no data), with its evidence.
//   npm run listo                                   reads the reports already made on THIS commit and says which are missing
//   npm run listo -- --correr                       runs the missing ones, one after another (hours: put it behind the machine's turn)
//   npm run listo -- --correr --solo banco,dist     runs those again (gates, piernas, superficies, banco, auditorias, dist, instalacion, documentos)
// A report counts only if it is of the commit being judged and was made on a clean tree. Missing data is never a yes.
// Writes .run/listo/<commit>.json and .txt. Exit 0 = all eight yes, 1 = at least one no, 2 = some data missing (or a bad call).
// It never publishes, tags, bumps a version or fetches: approving each pull request and declaring the version are the owner's.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { deProduccion, faltan, FICHERO } from "./avisos-terceros.mjs";

const PRODUCTORES = ["gates", "piernas", "superficies", "banco", "auditorias", "dist", "instalacion", "documentos"];
const mal = (msg) => { console.error(`listo: ${msg}`); process.exit(2); };
let opt;
try { opt = parseArgs({ options: { correr: { type: "boolean" }, solo: { type: "string" }, raiz: { type: "string" } } }).values; } catch (e) { mal(e.message); }
const solo = opt.solo?.split(",") ?? PRODUCTORES;
for (const s of solo) if (!PRODUCTORES.includes(s)) mal(`--solo: «${s}» no existe (${PRODUCTORES.join(", ")})`);
const RAIZ = resolve(opt.raiz ?? fileURLToPath(new URL("..", import.meta.url)));

const GATES_SEGUIDAS = 20, BANCOS = 3, ESCENAS = ["plaza", "piezas"], PERSONAS = 1000;
const PARTES_INSTALACION = ["instalador", "imagen", "actualizar", "volver"];
const PRUEBA_DOCUMENTOS = "test/cifras-documentos.test.ts";
// The surfaces of docs/COMPATIBILIDAD.md that today have BOTH a version constant and a test fed with another version's
// file or message. A surface of that table that is not listed here has not shown it, so condition 3 is a no.
const SUPERFICIES = {
  cable: { fichero: "packages/net/src/index.ts", constante: "export const WIRE_FORMAT =", prueba: "test/formato-distinto.test.ts", marca: "a server of format 1" },
  zip: { fichero: "packages/server/src/mundo-zip.ts", constante: "export const ESQUEMA =", prueba: "test/mundo-zip.test.ts", marca: "mundo@1 zips" },
  piezas: { fichero: "features/servidor.ts", constante: "export const VERSIONES_PIEZAS", prueba: "test/feature.test.ts", marca: "a newer page reads the server's messages" },
  "api-piezas": { fichero: "packages/feature/src/api-piezas.ts", constante: "export const API_VERSION =", prueba: "test/api-piezas.test.ts", marca: "asks for another API version does not load" },
  "datos-pieza": { fichero: "packages/server/src/datos.ts", constante: "export const ESQUEMA_DATOS =", prueba: "test/versiones-superficies.test.ts", marca: "data of a later version" },
  huella: { fichero: "packages/sim/src/index.ts", constante: "export const HUELLA_REFERENCIA =", prueba: "test/versiones-superficies.test.ts", marca: "recording of another simulation" },
  "mundo-json": { fichero: "packages/server/src/mundo-carpeta.ts", constante: "export const ESQUEMA_MUNDO =", prueba: "test/versiones-superficies.test.ts", marca: "mundo.json of a later version" },
  limites: { fichero: "tools/tamano.mjs", constante: "export const ESQUEMA_LIMITES =", prueba: "test/versiones-superficies.test.ts", marca: "limits.json of another version" },
};
const pruebasSuperficies = [...new Set(Object.values(SUPERFICIES).map((s) => s.prueba))];

const git = (...a) => spawnSync("git", a, { cwd: RAIZ, encoding: "utf8" });
const salidaGit = (...a) => { const r = git(...a); return r.status === 0 ? r.stdout.trim() : ""; };
const arbol = () => ({ commit: salidaGit("rev-parse", "HEAD"), sucio: git("status", "--porcelain").stdout?.trim() !== "" });
const { commit, sucio } = arbol();
if (!commit) mal(`${RAIZ} no es un repositorio con commits`);

const texto = (f) => { try { return readFileSync(join(RAIZ, f), "utf8"); } catch { return null; } };
const json = (f) => { try { return JSON.parse(texto(f)); } catch { return null; } };
const EVIDENCIA = ".run/listo/evidencia";

// ---- answers ----
/** Evidence of what was looked at, also when it was not there. */
const mirado = (orden, fichero) => ({ orden, fichero, fecha: new Date().toISOString(), commit });
const si = (detalle, evidencia = {}) => ({ estado: "sí", detalle, evidencia });
const no = (detalle, hacer, evidencia = {}) => ({ estado: "no", detalle, hacer, evidencia });
const sinDato = (detalle, hacer, evidencia = {}) => ({ estado: "sin dato", detalle, hacer, evidencia });
/** A condition made of several parts: one no = no; else one missing = «sin dato»; else yes. */
function juntar(partes) {
  const peor = partes.some((p) => p.estado === "no") ? "no" : partes.some((p) => p.estado === "sin dato") ? "sin dato" : "sí";
  return {
    estado: peor, detalle: [...new Set(partes.map((p) => `[${p.estado}] ${p.detalle}`))].join(" · "),
    hacer: [...new Set(partes.filter((p) => p.estado !== "sí").map((p) => p.hacer))].join(" · "),
    evidencia: partes.map((p) => p.evidencia).filter((e) => Object.keys(e).length),
  };
}

// ---- reports ----
/** Why a report cannot be used as evidence of this commit, or null. */
function noVale(r) {
  if (!r) return "no hay informe";
  if (r.commit !== commit) return `el informe es de otro commit (${String(r.commit).slice(0, 8)})`;
  if (r.sucio !== false) return "el informe se hizo con cambios sin guardar (o no dice que no los hubiera)";
  return null;
}
/** Reads the report `id` and hands it to `juzgar` only if it is evidence of this commit. */
function informe(id, hacer, juzgar) {
  const fichero = `${EVIDENCIA}/${id}.json`, r = json(fichero), porque = noVale(r);
  const evidencia = r ? { orden: r.orden, fichero, fecha: r.fecha, commit: r.commit } : mirado("npm run listo (sin informe)", fichero);
  if (porque) return sinDato(`${id}: ${porque}`, hacer, evidencia);
  const p = juzgar(r);
  return { ...p, hacer: p.hacer ?? hacer, evidencia };
}
const correrSolo = (id) => `npm run listo -- --correr --solo ${id}`;

// ---- the eight conditions ----
function condicionGates() {
  return informe("gates", correrSolo("gates"), (r) => {
    const veces = r.veces ?? [];
    const malas = veces.filter((v) => v.rc !== 0 || v.repeticiones !== false);
    if (malas.length) return no(`npm run gates: ${malas.length} de ${veces.length} pasadas en rojo o con pruebas repetidas`, `arregla lo que falla (salida en ${malas[0].log}) y vuelve a pasar las ${GATES_SEGUIDAS}`);
    if (veces.length < GATES_SEGUIDAS) return sinDato(`npm run gates: solo ${veces.length} de ${GATES_SEGUIDAS} pasadas`, correrSolo("gates"));
    return si(`npm run gates en verde ${veces.length} veces seguidas, sin repetir`);
  });
}

function piernasQueHay() {
  const r = spawnSync(process.execPath, ["tools/piernas.mjs", "--lista"], { cwd: RAIZ, encoding: "utf8" });
  return r.status === 0 ? r.stdout.split("\n").filter((l) => l && !/^\d+ legs$/.test(l)) : [];
}
function condicionPiernas() {
  const hacer = `npm run listo -- --correr --solo piernas (o node tools/piernas.mjs, todas, sobre este commit)`;
  const carpeta = join(RAIZ, ".run/piernas");
  const ficheros = [".run", ".run/piernas"].flatMap((d) => (existsSync(join(RAIZ, d)) ? readdirSync(join(RAIZ, d)).filter((f) => f.endsWith(".json")).map((f) => `${d}/${f}`) : []));
  const todos = ficheros.map((fichero) => ({ fichero, r: json(fichero) })).filter((x) => x.r?.schema === "numinia-engine/piernas@1")
    .sort((a, b) => String(a.r.inicio).localeCompare(String(b.r.inicio)));
  const valen = todos.filter((x) => !noVale(x.r));
  const completo = valen.filter((x) => x.r.todas === true).at(-1);
  const evidencia = (x) => ({ orden: "node tools/piernas.mjs", fichero: x.fichero, fecha: x.r.fin ?? x.r.inicio, commit: x.r.commit });
  // the latest word on each leg wins: a later red of this commit is not hidden by an earlier green pass
  const ultima = new Map();
  for (const x of valen) for (const [id, p] of Object.entries(x.r.piernas ?? {})) if (p.resultado !== "falta") ultima.set(id, { ...p, x });
  const rojas = [...ultima].filter(([, p]) => p.resultado !== "verde");
  if (rojas.length) return no(`piernas en rojo o inestables: ${rojas.map(([id, p]) => `${id} (${p.resultado})`).join(", ")}`, "arréglalas y repite la pasada entera", evidencia(rojas[0][1].x));
  if (!completo) {
    const porque = todos.length ? noVale(todos.at(-1).r) ?? "no es una pasada entera" : "no hay informe";
    return sinDato(`piernas: ${carpeta.slice(RAIZ.length + 1)}: ${porque}`, hacer, todos.length ? evidencia(todos.at(-1)) : mirado("npm run listo (sin informe)", ".run/piernas/"));
  }
  const hay = piernasQueHay();
  if (!hay.length) return sinDato("piernas: no se pudo listar las que hay (node tools/piernas.mjs --lista)", hacer, evidencia(completo));
  const sinPasar = hay.filter((id) => { const p = completo.r.piernas?.[id]; return !(p?.resultado === "verde" && p.commit === commit && !p.sucio); });
  if (sinPasar.length) return sinDato(`piernas sin un verde limpio en la pasada entera: ${sinPasar.join(", ")}`, hacer, evidencia(completo));
  return si(`${hay.length} piernas en verde, lentas incluidas`, evidencia(completo));
}

function condicionSuperficies() {
  const doc = "docs/COMPATIBILIDAD.md";
  const nombres = [...(texto(doc)?.split("## Tabla del contrato")[1]?.split("\n## ")[0] ?? "").matchAll(/^\| `([\w-]+)`/gm)].map((m) => m[1]);
  const evidencia = { orden: "lectura de ficheros", fichero: doc, fecha: new Date().toISOString(), commit };
  if (!nombres.length) return sinDato(`${doc}: no se lee la tabla del contrato`, "arregla la tabla", evidencia);
  const sinPrueba = nombres.filter((n) => {
    const s = SUPERFICIES[n];
    return !(s && texto(s.fichero)?.includes(s.constante) && texto(s.prueba)?.includes(s.marca));
  });
  const declaradas = sinPrueba.length
    ? no(`sin constante de versión con prueba de la versión anterior: ${sinPrueba.join(", ")}`, "añade a cada una su constante y su prueba, y decláralas en SUPERFICIES de tools/listo-salir.mjs")
    : si(`las ${nombres.length} superficies tienen constante y prueba de otra versión`);
  declaradas.evidencia = evidencia;
  const pasan = informe("superficies", correrSolo("superficies"), (r) => (r.rc === 0 && pruebasSuperficies.every((p) => r.pruebas?.includes(p))
    ? si(`pasan ${r.pruebas.join(", ")}`)
    : no(`fallan o faltan pruebas de superficies (salida ${r.rc})`, `arregla la prueba (salida en ${r.log})`)));
  return juntar([declaradas, pasan]);
}

function condicionBanco() {
  const filas = json("limits.json")?.limits ?? [];
  return juntar(ESCENAS.map((escena) => {
    const clave = `tick_p99_${escena}_${PERSONAS}`, tope = filas.find((l) => l.key === clave)?.value;
    return informe("banco", correrSolo("banco"), (r) => {
      const de = (r.ejecuciones ?? []).filter((e) => e.escena === escena);
      if (typeof tope !== "number") return sinDato(`${escena}: limits.json no publica ${clave}`, `publica ${clave} en limits.json (decide el dueño qué cifra)`);
      // the bench report names its own commit (short): a copied report of another one does not pass as this one
      const validas = de.filter((e) => e.informe?.personas === PERSONAS && e.informe.fiable === true && e.informe.entorno?.commit && commit.startsWith(e.informe.entorno.commit));
      const altas = validas.filter((e) => !(e.informe.tickP99Ms <= tope));
      const cifras = validas.map((e) => e.informe.tickP99Ms).join(" / ");
      if (altas.length) return no(`${escena}: p99 ${cifras} ms, tope ${tope} ms`, "baja el coste del tick y repite en otro commit");
      if (validas.length < BANCOS) return sinDato(`${escena}: ${validas.length} de ${BANCOS} ejecuciones fiables con ${PERSONAS} (${de.length} hechas)`, `repite con el PC sin otra carga: ${correrSolo("banco")}`);
      return si(`${escena}: p99 ${cifras} ms ≤ ${tope} ms`);
    });
  }));
}

function condicionLimites() {
  const filas = json("limits.json")?.limits;
  const evidencia = { orden: "limits.json contra git ls-files", fichero: "limits.json", fecha: new Date().toISOString(), commit };
  if (!Array.isArray(filas)) return sinDato("limits.json no se puede leer", "arregla limits.json", evidencia);
  const enGit = new Set(salidaGit("ls-files").split("\n"));
  const medidos = filas.filter((l) => l.state === "measured");
  const huerfanos = medidos.filter((l) => !enGit.has(l.test));
  if (!medidos.length) return sinDato("limits.json no tiene ningún límite «measured»", "revisa limits.json", evidencia);
  if (huerfanos.length) return { ...no(`${huerfanos.length} límites «measured» sin prueba que exista: ${huerfanos.slice(0, 8).map((l) => `${l.key} → ${l.test ?? "(ninguna)"}`).join(", ")}`, "nombra la prueba que lo mide o márcalo «estimated»"), evidencia };
  return si(`${medidos.length} límites «measured», todos nombran un fichero del repositorio (no comprueba que ese fichero mida la cifra)`, evidencia);
}

function condicionAuditorias() {
  const uno = (clave, nombre) => informe("auditorias", correrSolo("auditorias"), (r) => (r[clave]?.limpio === true ? si(`${nombre} limpio`)
    : r[clave]?.limpio === false ? no(`${nombre}: hay hallazgos`, `corrígelos (salida en ${r[clave].log})`)
      : sinDato(`${nombre}: no se pudo pasar`, `instala o arregla ${nombre} (salida en ${r[clave]?.log}) y ${correrSolo("auditorias")}`)));
  const dist = informe("dist", correrSolo("dist"), (r) => (r.rc !== 0 ? no("npm run build falla", `arregla la construcción (salida en ${r.log})`)
    : !r.fichero ? no(`dist/plaza/ no lleva ${FICHERO}`, "genera los avisos de terceros al construir")
      : r.sinAviso?.length === 0 ? si(`dist/ lleva ${FICHERO} con todos los de producción`)
        : no(`${FICHERO} no lleva el aviso de: ${r.sinAviso?.join(", ")}`, "añade sus avisos")));
  return juntar([uno("reuse", "reuse lint"), uno("gitleaks", "gitleaks"), uno("audit", "npm audit"), dist]);
}

function condicionInstalacion() {
  const hacer = `prueba a mano en una máquina limpia y apúntalo en ${EVIDENCIA}/instalacion-real.json: {"schema":"numinia-engine/instalacion@1","commit":"<sha>","sucio":false,"fecha":"<UTC>","orden":"…","partes":{${PARTES_INSTALACION.map((p) => `"${p}":{"ok":true,"orden":"…"}`).join(",")}}}`;
  const partes = PARTES_INSTALACION.map((p) => informe("instalacion-real", hacer, (r) => {
    const x = r.partes?.[p];
    if (r.schema !== "numinia-engine/instalacion@1" || typeof x?.ok !== "boolean" || !x.orden) return sinDato(`${p}: sin resultado con su orden`, hacer);
    return x.ok ? si(`${p}: probado (${x.orden})`) : no(`${p}: falló (${x.orden})`, "arréglalo y repite la prueba");
  }));
  const ensayo = informe("instalacion", correrSolo("instalacion"), (r) => (r.rc === 0 ? si("deploy-check (ensayo local del instalador, no sustituye a la máquina limpia)") : no("deploy-check falla", `salida en ${r.log}`)));
  return juntar([ensayo, ...partes]);
}

function condicionPublicacion() {
  const ahora = new Date().toISOString();
  const de = (parte, orden, fichero) => ({ ...parte, evidencia: { orden, fichero, fecha: ahora, commit } });
  const carpeta = join(RAIZ, ".changeset");
  const pendientes = existsSync(carpeta) ? readdirSync(carpeta).filter((f) => f.endsWith(".md") && f !== "README.md") : null;
  const cambios = de(pendientes === null ? sinDato("no hay carpeta .changeset", "revisa el árbol") : pendientes.length ? no(`${pendientes.length} changesets pendientes`, "junta la versión (npm run cambios:juntar) en su propio PR") : si("0 changesets pendientes"), "lectura de ficheros", ".changeset/");
  const version = json("package.json")?.version ?? "";
  const dicha = /version \*\*(\d+\.\d+)(?:\.x|\.\d+)?\*\*/.exec(texto("README.md") ?? "")?.[1];
  const readme = de(!dicha || !version ? sinDato("README.md o package.json no dicen versión de forma legible", "escribe «version **X.Y.x**» en README.md")
    : version.startsWith(`${dicha}.`) ? si("README.md y package.json dicen la misma versión") : no(`README.md dice ${dicha}.x y package.json ${version}`, "actualiza README.md"), "lectura de ficheros", "README.md, package.json");
  const enAgents = /reference fingerprint is pinned in a test \(`([0-9a-f]{8})`/.exec(texto("AGENTS.md") ?? "")?.[1];
  const enPrueba = /assert\.equal\(hex\(h\), "([0-9a-f]{8})"\)/.exec(texto("test/engine.test.ts") ?? "")?.[1];
  const huella = de(!enAgents || !enPrueba ? sinDato("no se lee la huella en AGENTS.md o en test/engine.test.ts", "revisa esos dos ficheros")
    : enAgents === enPrueba ? si("AGENTS.md dice la huella que fija la prueba") : no(`AGENTS.md dice la huella ${enAgents} y la prueba fija ${enPrueba}`, "actualiza AGENTS.md"), "lectura de ficheros", "AGENTS.md, test/engine.test.ts");
  const cifras = informe("documentos", correrSolo("documentos"), (r) => (r.rc === 0 ? si(`pasa ${PRUEBA_DOCUMENTOS}`) : no(`falla ${PRUEBA_DOCUMENTOS}: cifras viejas en los documentos`, `actualiza las cifras (salida en ${r.log})`)));
  const remoto = salidaGit("rev-parse", "--verify", "refs/remotes/origin/main");
  const origen = de(!remoto ? sinDato("no hay referencia origin/main", "git fetch origin")
    : remoto === commit ? si("origin/main es este commit (según el último fetch: el guion no hace fetch)") : no(`origin/main es ${remoto.slice(0, 8)}, no este commit (según el último fetch)`, "sube este commit por PR (lo aprueba el dueño) y haz git fetch"), "git rev-parse origin/main", "refs/remotes/origin/main");
  return juntar([cambios, readme, huella, cifras, origen]);
}

const CONDICIONES = [
  ["Puertas en verde 20 veces seguidas, sin repeticiones", condicionGates],
  ["Todas las piernas de navegador en verde, lentas incluidas, con informe", condicionPiernas],
  ["Cada superficie del contrato con su versión y una prueba de la versión anterior", condicionSuperficies],
  [`Banco plaza y piezas con ${PERSONAS}: p99 dentro del límite, ${BANCOS} ejecuciones`, condicionBanco],
  ["Cada límite «measured» nombra una prueba que existe", condicionLimites],
  ["reuse, gitleaks y npm audit limpios; avisos de terceros en dist/", condicionAuditorias],
  ["Instalación limpia (instalador e imagen), actualización y vuelta atrás", condicionInstalacion],
  ["Sin changesets pendientes; documentos de acuerdo; origin/main es este commit", condicionPublicacion],
];

// ---- running what is missing ----
const LOGS = ".run/listo/logs";
/** Runs a command, keeps its output in a log, and says how it ended. */
function lanzar(nombre, orden, args) {
  mkdirSync(join(RAIZ, LOGS), { recursive: true });
  console.log(`listo: corriendo ${nombre}: ${[orden, ...args].join(" ")}`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // inside a `node --test` run a nested one would report nothing and exit 0
  const r = spawnSync(orden, args, { cwd: RAIZ, encoding: "utf8", env, maxBuffer: 256 * 1024 * 1024 });
  const log = `${LOGS}/${nombre}.log`;
  writeFileSync(join(RAIZ, log), `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ? r.error.message : ""}`);
  return { rc: r.status, stdout: r.stdout ?? "", salida: `${r.stdout ?? ""}${r.stderr ?? ""}`, log };
}
function guardar(id, orden, datos) {
  mkdirSync(join(RAIZ, EVIDENCIA), { recursive: true });
  const t = arbol(); // the tree must still be the same, and clean, when the run ends
  writeFileSync(join(RAIZ, EVIDENCIA, `${id}.json`), `${JSON.stringify({ commit, sucio: t.sucio || t.commit !== commit, fecha: new Date().toISOString(), orden, ...datos }, null, 2)}\n`);
}
// a report of this commit is not made again, unless --solo asks for it by name (a noisy bench, a tool that could not run)
const tiene = (id) => !opt.solo && !noVale(json(`${EVIDENCIA}/${id}.json`));
const nodo = process.execPath;
const CORREDORES = {
  gates() {
    const r0 = json(`${EVIDENCIA}/gates.json`);
    if (!opt.solo && !noVale(r0) && (r0.veces?.length >= GATES_SEGUIDAS || r0.veces?.some((v) => v.rc !== 0 || v.repeticiones !== false))) return;
    const veces = []; // twenty IN A ROW: an interrupted series starts again
    while (veces.length < GATES_SEGUIDAS) {
      const r = lanzar(`gates-${veces.length + 1}`, nodo, ["tools/gates.mjs"]);
      veces.push({ rc: r.rc, repeticiones: /repetidas solas|^INESTABLE/m.test(r.salida), log: r.log });
      guardar("gates", "node tools/gates.mjs (×20)", { veces });
      if (r.rc !== 0 || veces.at(-1).repeticiones) return;
    }
  },
  piernas() {
    if (!opt.solo && condicionPiernas().estado !== "sin dato") return;
    lanzar("piernas", nodo, ["tools/piernas.mjs", "--salida", `.run/piernas/listo-${commit.slice(0, 8)}-${Date.now()}.json`]);
  },
  superficies() {
    if (tiene("superficies")) return;
    const r = lanzar("superficies", nodo, ["--test", ...pruebasSuperficies]);
    guardar("superficies", `node --test ${pruebasSuperficies.join(" ")}`, { rc: r.rc, log: r.log, pruebas: pruebasSuperficies });
  },
  banco() {
    if (tiene("banco")) return;
    const ejecuciones = [];
    for (const escena of ESCENAS) for (let i = 1; i <= BANCOS; i++) {
      const r = lanzar(`banco-${escena}-${i}`, nodo, ["packages/server/src/bench.ts", "--bots", String(PERSONAS), "--escena", escena]);
      let informeBanco = null;
      try { informeBanco = JSON.parse(r.stdout.trim().split("\n").at(-1)); } catch { /* no report: it does not count */ }
      ejecuciones.push({ escena, rc: r.rc, log: r.log, informe: r.rc === 0 ? informeBanco : null });
      guardar("banco", `node packages/server/src/bench.ts --bots ${PERSONAS} --escena plaza|piezas`, { ejecuciones });
    }
  },
  auditorias() {
    if (tiene("auditorias")) return;
    // limpio: true / false / null (the tool could not run: that is missing data, not a clean result)
    const reuse = lanzar("reuse", "reuse", ["lint"]);
    const gitleaks = lanzar("gitleaks", "gitleaks", ["git", "--no-banner", "--redact", "--exit-code", "3", "."]);
    const audit = lanzar("audit", "npm", ["audit", "--json"]);
    let total;
    try { total = JSON.parse(audit.stdout).metadata.vulnerabilities.total; } catch { /* no network, no lockfile… */ }
    guardar("auditorias", "reuse lint; gitleaks git; npm audit", {
      reuse: { limpio: reuse.rc === 0 ? true : reuse.rc === 1 ? false : null, log: reuse.log },
      gitleaks: { limpio: gitleaks.rc === 0 ? true : gitleaks.rc === 3 ? false : null, log: gitleaks.log },
      audit: { limpio: typeof total === "number" ? total === 0 : null, log: audit.log },
    });
  },
  dist() {
    if (tiene("dist")) return;
    const r = lanzar("dist", "npm", ["run", "build"]);
    const avisos = texto(`dist/plaza/${FICHERO}`);
    guardar("dist", "npm run build", { rc: r.rc, log: r.log, fichero: avisos !== null, sinAviso: avisos === null ? null : [...new Set(faltan(avisos, deProduccion(RAIZ).map((k) => join(RAIZ, k))))] });
  },
  instalacion() {
    if (tiene("instalacion")) return;
    let r = lanzar("deploy", "npm", ["run", "deploy"]);
    if (r.rc === 0) r = lanzar("deploy-check", nodo, ["tools/deploy-check.mjs"]);
    guardar("instalacion", "npm run deploy; node tools/deploy-check.mjs", { rc: r.rc, log: r.log });
  },
  documentos() {
    if (tiene("documentos")) return;
    const r = lanzar("documentos", nodo, ["--test", PRUEBA_DOCUMENTOS]);
    guardar("documentos", `node --test ${PRUEBA_DOCUMENTOS}`, { rc: r.rc, log: r.log });
  },
};
if (opt.correr) {
  if (sucio) mal("hay cambios sin guardar: lo que se corriera no serviría de prueba. Haz commit (o aparta los cambios) y repite");
  lanzar("novedades", nodo, ["tools/novedades-generar.mjs"]);
  for (const id of PRODUCTORES) if (solo.includes(id)) CORREDORES[id]();
}

// ---- the report ----
const fin = arbol();
const limpio = !sucio && !fin.sucio && fin.commit === commit;
const condiciones = CONDICIONES.map(([titulo, juzgar], i) => {
  const r = limpio ? juzgar() : sinDato("hay cambios sin guardar (o cambió el commit): nada prueba este árbol", "haz commit o aparta los cambios y repite", mirado("git status --porcelain", "."));
  return { n: i + 1, titulo, estado: r.estado, detalle: r.detalle, hacer: r.estado === "sí" ? "" : r.hacer, evidencia: [r.evidencia].flat() };
});
const decideElDueno = ["Aprobar cada PR", "Declarar la versión estable"].map((titulo) => ({ titulo, estado: "decide el dueño" }));
const cuantas = (e) => condiciones.filter((c) => c.estado === e).length;
const codigo = cuantas("no") ? 1 : cuantas("sin dato") ? 2 : 0;
const resultado = codigo === 0 ? "LISTO" : "NO LISTO";
const lineas = [
  `¿Listo para la versión estable? ${resultado} · ${cuantas("sí")} sí, ${cuantas("no")} no, ${cuantas("sin dato")} sin dato · commit ${commit}${limpio ? "" : " (con cambios sin guardar)"}`,
  ...condiciones.flatMap((c) => [
    "", `${c.n}. ${c.estado.toUpperCase()} · ${c.titulo}`, `   ${c.detalle}`,
    ...c.evidencia.map((e) => `   prueba: ${[e.orden, e.fichero, e.fecha, e.commit?.slice(0, 8)].filter(Boolean).join(" · ")}`).filter((l, j, a) => a.indexOf(l) === j),
    ...(c.hacer ? [`   qué hacer: ${c.hacer}`] : []),
  ]),
  "", ...decideElDueno.map((d) => `- ${d.titulo}: ${d.estado}`),
];
const salida = `.run/listo/${commit.slice(0, 8)}`;
mkdirSync(join(RAIZ, ".run/listo"), { recursive: true });
writeFileSync(join(RAIZ, `${salida}.json`), `${JSON.stringify({ schema: "numinia-engine/listo@1", commit, limpio, fecha: new Date().toISOString(), resultado, codigo, condiciones, decideElDueno }, null, 2)}\n`);
writeFileSync(join(RAIZ, `${salida}.txt`), `${lineas.join("\n")}\n`);
console.log(lineas.join("\n"));
console.log(`\nescrito ${salida}.json y ${salida}.txt`);
process.exitCode = codigo;
