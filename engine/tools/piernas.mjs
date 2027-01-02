// piernas: run the browser legs and leave ONE JSON report per pass (leg, result, seconds, PC load, commit).
//   node tools/piernas.mjs [leg …]        all legs, or the named ones (`salto`, `e2e#firefox`)
//   --sigue                               go on with the last report (or --salida) where it was cut
//   --a-la-vez N                          N legs at once, each on its own ports (default 1)
//   --puertos A-B                         ports the legs may use (default 19200-19599)
//   --tope S                              time cap of EVERY leg, seconds (default 120; slow 600; «// e2e-tiempo: S» wins over both)
//   --salida FILE                         the report (default .run/piernas/<time>-<commit>.json; logs in <report>.logs/)
//   --lista                               only print what was discovered
//   --grupo FILE[#name]                   a group (JSON: piernas, env, tope; #name = that key of the file): run its legs; names on the command line win
//   --romper                              sabotage: the shared page is served broken (tools/e2e-roto.vite.mjs); the pass must be red
// Exit 0 = every selected leg green (or unstable: red once, green on its one repeat). 1 = a red or a missing one. 2 = bad call.
// A leg is every tools/e2e-piernas/*.mjs and tools/e2e*.mjs, except the modules that say «// e2e-auxiliar» in their first lines.
// Each leg gets its own process mark (PIERNAS_MARCA): whatever it leaves alive is killed by that mark, and nothing else is.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, openSync, closeSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { loadavg, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values: opt, positionals: pedidas } = parseArgs({ allowPositionals: true, options: {
  sigue: { type: "boolean" }, lista: { type: "boolean" }, "a-la-vez": { type: "string" }, puertos: { type: "string" },
  tope: { type: "string" }, salida: { type: "string" }, raiz: { type: "string" },
  grupo: { type: "string" }, romper: { type: "boolean" },
} });
const RAIZ = resolve(opt.raiz ?? new URL("..", import.meta.url).pathname);
const mal = (msg) => { console.error(`piernas: ${msg}`); process.exit(2); };
const N = Number(opt["a-la-vez"] ?? 1);
const [P0, P1] = (opt.puertos ?? "19200-19599").split("-").map(Number);
if (!Number.isInteger(N) || N < 1) mal("--a-la-vez wants a whole number from 1");
if (!(P0 > 0 && P1 >= P0 && P1 < 65536)) mal("--puertos wants a range like 19200-19599");
if (opt.tope !== undefined && !(Number(opt.tope) > 0)) mal("--tope wants seconds");
if (opt.grupo !== undefined) {
  let grupo;
  const [fichero, nombre] = opt.grupo.split("#"); // FILE#name = another list of the same file
  try { grupo = JSON.parse(readFileSync(resolve(RAIZ, fichero), "utf8")); } catch (e) { mal(`--grupo: cannot read ${fichero}: ${e.message}`); }
  if (nombre !== undefined) grupo = grupo[nombre] ?? {};
  if (!Array.isArray(grupo.piernas) || !grupo.piernas.length) mal(`--grupo: ${opt.grupo} lists no legs`);
  if (!pedidas.length) pedidas.push(...grupo.piernas);
  opt.tope ??= grupo.tope === undefined ? undefined : String(grupo.tope);
  Object.assign(process.env, grupo.env);
}

// ---- discovery: the folders are the list ----
const leer = (f) => { try { return readFileSync(f, "utf8"); } catch { return ""; } };
const esAuxiliar = (texto) => /^\/\/ e2e-auxiliar\b/m.test(texto.split("\n").slice(0, 3).join("\n"));
function descubrir() {
  const hallado = new Map();
  for (const [dir, patron] of [["tools", /^e2e.*\.mjs$/], ["tools/e2e-piernas", /\.mjs$/]]) {
    let nombres = [];
    try { nombres = readdirSync(join(RAIZ, dir)).sort(); } catch { continue; }
    for (const f of nombres.filter((n) => patron.test(n))) {
      const fichero = join(dir, f), texto = leer(join(RAIZ, fichero));
      if (esAuxiliar(texto)) continue;
      const id = f.slice(0, -4);
      // the main battery leg runs once per engine and once more over https, as tools/auto.sh does
      if (fichero === "tools/e2e.mjs") for (const v of ["chromium", "firefox", "https"]) hallado.set(`${id}#${v}`, { fichero, variante: v });
      else hallado.set(id, { fichero });
    }
  }
  return hallado;
}

/** What a leg needs, read from its source and from the local modules it imports. */
function necesidades({ fichero, variante }) {
  const ruta = join(RAIZ, fichero), texto = leer(ruta);
  let todo = texto;
  for (const m of texto.matchAll(/from "(\.\.?\/[^"]+\.mjs)"/g)) todo += leer(resolve(dirname(ruta), m[1]));
  const compartido = /process\.env\.(BASE|SERVER_HTTP)\b/.test(todo);
  const puertos = [];
  for (const nombre of new Set([...todo.matchAll(/process\.env\.(E2E_\w*PORT)\b/g)].map((m) => m[1]))) {
    // a leg may use the ports after the one it is given (SP + 1, SP + 2, env + 7…): reserve them all
    const vars = [...todo.matchAll(new RegExp(`(\\w+)\\s*=\\s*Number\\(process\\.env\\.${nombre}\\b`, "g"))].map((m) => m[1]);
    const mayor = (re) => Math.max(0, ...[...todo.matchAll(re)].map((m) => Number(m[1])));
    const salto = mayor(new RegExp(`process\\.env\\.${nombre}\\)\\s*\\+\\s*(\\d+)`, "g")) +
      Math.max(0, ...vars.map((v) => mayor(new RegExp(`\\b${v}\\s*\\+\\s*(\\d+)`, "g"))));
    puertos.push({ nombre, ancho: 1 + salto });
  }
  const cabeza = texto.split("\n").slice(0, 3).join("\n");
  const propio = /^\/\/ e2e-tiempo: (\d+)/m.exec(cabeza)?.[1];
  const tope = Number(propio ?? opt.tope ?? (cabeza.startsWith("// e2e-lenta") ? 600 : 120));
  const bloques = puertos.map((p) => p.ancho);
  if (compartido) bloques.push(1, 1, ...(variante === "https" ? [1] : []));
  return { compartido, puertos, tope, bloques };
}

// ---- ports: a pool shared by the legs running now; a port somebody else listens on is skipped ----
const tomados = new Set();
const libre = (puerto) => new Promise((ok) => { const s = createServer(); s.once("error", () => ok(false)); s.listen(puerto, () => s.close(() => ok(true))); });
let turno = Promise.resolve();
/** One start per block width, or null when the pool cannot give them all now. Serialised: two legs never get the same port. */
function reservar(bloques) {
  const r = turno.then(async () => {
    const inicios = [], mios = [];
    for (const ancho of bloques) {
      let inicio = null;
      for (let p = P0; p + ancho - 1 <= P1 && inicio === null; p++) {
        let vale = true;
        for (let i = 0; i < ancho && vale; i++) vale = !tomados.has(p + i) && await libre(p + i);
        if (vale) inicio = p;
      }
      if (inicio === null) { for (const p of mios) tomados.delete(p); return null; }
      for (let i = 0; i < ancho; i++) { tomados.add(inicio + i); mios.push(inicio + i); }
      inicios.push(inicio);
    }
    return { inicios, soltar: () => { for (const p of mios) tomados.delete(p); } };
  });
  turno = r.catch(() => {});
  return r;
}

// ---- processes: kill only what carries the leg's mark or descends from what we started ----
function suyos(marca, raices) {
  const padres = new Map(), marcados = [];
  for (const d of readdirSync("/proc")) {
    if (!/^\d+$/.test(d) || Number(d) === process.pid) continue;
    const stat = leer(`/proc/${d}/stat`);
    if (stat) padres.set(Number(d), Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]));
    if (leer(`/proc/${d}/environ`).split("\0").includes(`PIERNAS_MARCA=${marca}`)) marcados.push(Number(d));
  }
  const todos = new Set([...marcados, ...raices.filter((p) => padres.has(p))]);
  for (let antes = -1; antes !== todos.size; ) { antes = todos.size; for (const [hijo, padre] of padres) if (todos.has(padre)) todos.add(hijo); }
  todos.delete(process.pid);
  return [...todos].filter((p) => !/^State:\s+Z/m.test(leer(`/proc/${p}/status`)));
}
const senal = (pids, s) => { for (const p of pids) try { process.kill(p, s); } catch { /* already gone */ } };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vivas = new Map(); // mark → pids we started
async function limpiar(marca) {
  const raices = vivas.get(marca) ?? [], primeros = suyos(marca, raices);
  if (primeros.length) {
    senal(primeros, "SIGTERM");
    for (let i = 0; i < 20 && suyos(marca, primeros).length; i++) await dormir(100);
    senal(suyos(marca, primeros), "SIGKILL");
  }
  vivas.delete(marca);
}
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => { for (const [m, raices] of vivas) senal(suyos(m, raices), "SIGKILL"); process.exit(130); });

// ---- one attempt of one leg ----
const limpio = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(E2E_\w*PORT|BASE|SERVER_HTTP|BROWSER|HTTPS)$/.test(k)));
function lanzar(marca, args, env, log) {
  const fd = openSync(log, "a");
  const hijo = spawn(process.execPath, args, { cwd: RAIZ, env, detached: true, stdio: ["ignore", fd, fd] });
  closeSync(fd);
  if (hijo.pid) vivas.get(marca).push(hijo.pid);
  return hijo;
}
let serie = 0;
async function intento(id, leg, need, inicios, log) {
  const marca = `${process.pid}-${++serie}`;
  vivas.set(marca, []);
  writeFileSync(log, "");
  const env = { ...limpio(), PIERNAS_MARCA: marca, PIERNAS_FOTOS: log.replace(/\.log$/, "") }; // a leg may leave the pictures of a red next to its log
  need.puertos.forEach((p, i) => { env[p.nombre] = String(inicios[i]); });
  const carga = loadavg().map((v) => Math.round(v * 100) / 100), t0 = Date.now();
  const fin = (r) => ({ segundos: Math.round((Date.now() - t0) / 100) / 10, carga, ...r });
  let datos = null;
  try {
    if (need.compartido) {
      const [sp, vp, hp] = inicios.slice(need.puertos.length);
      datos = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "piernas-"));
      const logServidor = log.replace(/\.log$/, ".servidor.log");
      writeFileSync(logServidor, "");
      const base = { ...limpio(), PIERNAS_MARCA: marca };
      const vite = [join(RAIZ, "node_modules/vite/bin/vite.js"), "--config", opt.romper ? "tools/e2e-roto.vite.mjs" : "apps/plaza/vite.config.mjs"];
      lanzar(marca, ["packages/server/src/main.ts"], { ...base, PORT: String(sp), MOTOR_CONSTRUIR: "todos", DATOS_DIR: join(datos, "datos"), SESIONES_DIR: join(datos, "sesiones") }, logServidor);
      lanzar(marca, vite, { ...base, PLAZA_PORT: String(vp) }, logServidor);
      const esperas = [vp, sp];
      if (leg.variante === "https") {
        spawnSync(process.execPath, ["tools/dev-lan.mjs", "--cert-only"], { cwd: RAIZ, stdio: "ignore", timeout: 30000 });
        lanzar(marca, vite, { ...base, PLAZA_PORT: String(hp), PLAZA_SERVER_PORT: String(sp), PLAZA_HTTPS_CERT: ".cert/lan.crt", PLAZA_HTTPS_KEY: ".cert/lan.key" }, logServidor);
        esperas.push(hp);
      }
      for (const puerto of esperas) {
        let arriba = false;
        for (let i = 0; i < 120 && !arriba; i++) { arriba = !(await libre(puerto)); if (!arriba) await dormir(250); }
        if (!arriba) return fin({ resultado: "falta", rc: null, motivo: `the shared server or page did not start (port ${puerto}); see ${logServidor}` });
      }
      env.SERVER_HTTP = `http://127.0.0.1:${sp}`;
      env.BASE = `http://127.0.0.1:${vp}/?${leg.fichero === "tools/e2e.mjs" ? "" : "webgl2&"}server=ws://127.0.0.1:${sp}`;
      if (leg.variante === "https") { env.HTTPS = "1"; env.BASE = `https://127.0.0.1:${hp}/?webgl2&server=wss://127.0.0.1:${hp}/ws`; }
    }
    if (leg.variante) env.BROWSER = leg.variante === "https" ? "chromium" : leg.variante;
    const hijo = lanzar(marca, [leg.fichero], env, log);
    let cortada = false;
    const rc = await new Promise((ok) => {
      const reloj = setTimeout(() => { cortada = true; senal(suyos(marca, vivas.get(marca) ?? []), "SIGKILL"); }, need.tope * 1000);
      hijo.on("error", () => { clearTimeout(reloj); ok(null); });
      hijo.on("exit", (code, sig) => { clearTimeout(reloj); ok(code ?? sig); });
    });
    if (cortada) return fin({ resultado: "roja", rc, motivo: `over its time cap of ${need.tope} s` });
    if (rc === null) return fin({ resultado: "falta", rc, motivo: "node could not be started" });
    // exit 2 and 3 are the legs' own «I could not run» (no browser, port in use, no voice program, no WebGL2)
    if (rc === 2 || rc === 3) return fin({ resultado: "falta", rc, motivo: `could not run here (exit ${rc}): ${leer(log).trim().split("\n").at(-1)?.slice(0, 200)}` });
    if (rc !== 0) return fin({ resultado: "roja", rc });
    if (statSync(log).size === 0) return fin({ resultado: "falta", rc, motivo: "exit 0 without printing anything: not a leg (a module says «// e2e-auxiliar»)" });
    return fin({ resultado: "verde", rc });
  } finally {
    await limpiar(marca);
    if (datos) rmSync(datos, { recursive: true, force: true });
  }
}

// ---- the pass ----
const git = (...a) => spawnSync("git", a, { cwd: RAIZ, encoding: "utf8" }).stdout?.trim() ?? "";
const commit = git("rev-parse", "HEAD") || "sin-git";
const sucio = git("status", "--porcelain") !== "";
const hallado = descubrir();
if (opt.lista) { console.log([...hallado.keys()].join("\n")); console.log(`${hallado.size} legs`); process.exit(0); }

const carpeta = join(RAIZ, ".run/piernas");
let salida = opt.salida ? resolve(opt.salida) : null;
if (!salida && opt.sigue) {
  const ultimo = existsSync(carpeta) ? readdirSync(carpeta).filter((f) => f.endsWith(".json")).sort().at(-1) : undefined;
  if (!ultimo) mal("--sigue: there is no earlier report in .run/piernas; give --salida");
  salida = join(carpeta, ultimo);
}
salida ??= join(carpeta, `${new Date().toISOString().replace(/[:.]/g, "-")}-${commit.slice(0, 8)}.json`);
let previo = null;
if (opt.sigue) {
  try { previo = JSON.parse(readFileSync(salida, "utf8")); } catch (e) { mal(`--sigue: cannot read ${salida}: ${e.message}`); }
  if (previo.commit !== commit) mal(`--sigue: that report is of commit ${previo.commit}, the tree is at ${commit}: start a new pass`);
}
const todas = pedidas.length === 0 && (previo?.todas ?? true);
const seleccion = pedidas.length ? pedidas.flatMap((p) => (p === "e2e" ? [...hallado.keys()].filter((k) => k.startsWith("e2e#")) : [p])) : todas ? [...hallado.keys()] : Object.keys(previo.piernas);
const informe = { schema: "numinia-engine/piernas@1", commit, sucio, inicio: previo?.inicio ?? new Date().toISOString(), fin: null, todas, resumen: {}, piernas: previo?.piernas ?? {} };
// every selected leg is in the report from the start, so a cut pass says what is still missing
// own keys only: a leg may be called like a property every object has («constructor» was silently never run)
for (const id of seleccion) if (!Object.hasOwn(informe.piernas, id)) informe.piernas[id] = { resultado: "falta", motivo: "not run yet", commit };
function guardar() {
  const resumen = { total: 0, verde: 0, roja: 0, inestable: 0, falta: 0 };
  for (const p of Object.values(informe.piernas)) { resumen.total++; resumen[p.resultado]++; }
  informe.resumen = resumen;
  writeFileSync(`${salida}.tmp`, `${JSON.stringify(informe, null, 2)}\n`);
  renameSync(`${salida}.tmp`, salida);
}
const logs = `${salida}.logs`;
mkdirSync(logs, { recursive: true });
guardar();

const cola = [...new Set(seleccion)].filter((id) => informe.piernas[id].resultado === "falta");
function anotar(id, datos) {
  informe.piernas[id] = { ...datos, commit, ...(sucio ? { sucio } : {}) };
  guardar();
  console.log(`${datos.resultado.padEnd(9)} ${id}${datos.segundos === undefined ? "" : ` ${datos.segundos} s`}${datos.motivo ? ` — ${datos.motivo}` : ""}`);
}
async function correr(id, leg, need, reserva) {
  try {
    const intentos = [];
    for (let i = 1; i <= 2; i++) {
      const log = join(logs, `${id}.${i}.log`);
      intentos.push({ ...await intento(id, leg, need, reserva.inicios, log), log });
      if (intentos.at(-1).resultado !== "roja") break;
    }
    const ultimo = intentos.at(-1);
    const resultado = intentos.length === 2 && ultimo.resultado === "verde" ? "inestable" : intentos.length === 2 ? "roja" : ultimo.resultado;
    anotar(id, { resultado, segundos: ultimo.segundos, carga: ultimo.carga, rc: ultimo.rc, ...(ultimo.motivo ? { motivo: ultimo.motivo } : {}), intentos });
  } catch (e) {
    anotar(id, { resultado: "falta", motivo: `the runner could not run it: ${e.message}` });
  } finally { reserva.soltar(); }
}
const enCurso = new Set();
while (cola.length || enCurso.size) {
  while (cola.length && enCurso.size < N) {
    const id = cola[0], leg = hallado.get(id);
    if (!leg) { cola.shift(); anotar(id, { resultado: "falta", motivo: "there is no such leg" }); continue; }
    const need = necesidades(leg), reserva = await reservar(need.bloques);
    if (!reserva) {
      if (enCurso.size) break; // wait for a running leg to give its ports back
      cola.shift();
      anotar(id, { resultado: "falta", motivo: `not enough free ports in ${P0}-${P1} (wants blocks of ${need.bloques.join(", ")})` });
      continue;
    }
    cola.shift();
    const p = correr(id, leg, need, reserva).finally(() => enCurso.delete(p));
    enCurso.add(p);
  }
  if (enCurso.size) await Promise.race(enCurso);
}
informe.fin = new Date().toISOString();
guardar();
const r = informe.resumen;
console.log(`${r.total} legs: ${r.verde} green, ${r.roja} red, ${r.inestable} unstable, ${r.falta} missing — ${salida}`);
process.exit(r.roja || r.falta ? 1 : 0);
