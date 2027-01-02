// The world half of `check` (A07-M1): a world folder (entorno/, aventura/, mundo.json) goes through the SAME readers the server
// runs at start, in memory: no port, no network, nothing written. A problem is what those readers say (their log, the discards
// channel, anything they throw; datos/ goes through the server's own start-up check), plus three things they accept in silence: a file in entorno/ that nobody reads, a `schema` version they do not know and a top-level key nobody looks at.
// An issue = exit 1: whatever would stop the start, and faults in what the world says. A warning: the server starts anyway (or only fails once a switch is on).
import { revisarFormato } from "../../../features/formatos.ts";
import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { leerConfianza } from "../../../features/bienes/server.ts";
import { alDescartar } from "../../feature/src/descartes.ts";
import funciones from "../../../features/servidor.ts";
import { aparicionDelMundo, conMundo, enlaceDardosDelMundo, movimientoDelMundo, sueloDelMundo, temaDelMundo, vueloDelMundo } from "../../../features/mundo.ts";
import { Instance } from "../../instance/src/index.ts";
import { construirMalla } from "../../server/src/colision-mundo.ts";
import { conEnlace } from "../../feature/src/index.ts";
import type { ServerPart } from "../../feature/src/index.ts";
import { Activos, BIBLIOTECA } from "../../server/src/activos.ts";
import { leerFicha, leerInterfaz, leerMapa, leerTema, lectorAventura } from "../../server/src/aventura.ts";
import { avataresDelMundo } from "../../server/src/avatares-mundo.ts";
import { leerApps } from "../../server/src/apps.ts";
import { leerCondiciones, puertaDeEntorno, PUERTA_POR_DEFECTO } from "../../server/src/condiciones.ts";
import { elegirFuente } from "../../server/src/condiciones-fuente.ts";
import { condicionesFeature } from "../../server/src/condiciones-puerta.ts";
import { FileStorage } from "../../server/src/datos.ts";
import { qaAuto } from "../../server/src/qa-auto.ts";
import { rolesFeature } from "../../server/src/roles-mundo.ts";
import { entornoEnIdioma } from "../../server/src/entorno-idioma.ts";
import { idiomaDelMundo } from "../../server/src/idiomas.ts";
import { ESQUEMA_MUNDO } from "../../server/src/mundo-carpeta.ts";
import { ESQUEMA_1 } from "../../server/src/mundo-zip.ts";
import { checkFolder } from "./check.ts";
import type { CheckResult } from "./check.ts";

/** What a reader says when it leaves something out (the rest of its log is news: «3 doors», a missing secret…). */
const FALLO = /no se (pone|usa|carga)|no cabe|not used|desconocid|no está en|no entiendo|no cumple|falló|no tiene el modelo|no vale|inválid|con errores|^\[mundo\] /;
const NOTICIA = /naturaleza se dibuja sobre|^\[mundo\] dardos enlazados|no es JSON/; // broken JSON is already reported by checkFolder
/** A piece that logs without naming its file. */
const FICHERO: Record<string, string> = { puertas: "interacciones", botones: "interacciones", cogibles: "interacciones", trampolin: "trampolines", musica: "altavoces", video: "videos", baculo: "baculos", asiento: "asientos", jetpack: "jetpacks", lectura: "lecturas", aspecto: "aspectos" };
const NOTAS = new Set(["schema", "$schema", "notas", "nota", "_doc"]);
/** Values the readers take for the house's without a word when they have another type. */
const GRUPOS = ["cielo", "sol", "luz", "niebla", "suelo", "tono"];
const AT = /^[A-Za-z_]\w*(\[[^\]]*\])?(\.[A-Za-z_]\w*(\[[^\]]*\])?)*$/;

export const SIN_CUBRIR = "not covered: app scripts (apps/*/main.ts), sesiones/, LEEME-IA.md, misnamed files in aventura/, values inside an entry that a reader silently replaces with its default. The public schemas (schemas/) are not run here: the readers are asked instead, because a schema cannot say everything a reader refuses (they are for checking a file before sending it)";

export function isWorld(folder: string): boolean {
  return ["entorno", "aventura", "mundo.json"].some((p) => existsSync(join(folder, p)));
}

/** What is wrong with the shape of one path the start reads: null = nothing (or not there). */
function forma(p: string, carpeta: boolean): { clase: "kind" | "perm" | "link"; dice: string } | null {
  try { lstatSync(p); } catch { return null; }
  let s;
  try { s = statSync(p); } catch { return { clase: "link", dice: "is a link to nothing or cannot be reached" }; }
  if (s.isDirectory() !== carpeta) return { clase: "kind", dice: carpeta ? "expected a folder, found a file" : "expected a file, found a folder" };
  try { accessSync(p, carpeta ? constants.R_OK | constants.X_OK : constants.R_OK); return null; } catch { return { clase: "perm", dice: "cannot be read (permissions)" }; }
}

/** A reader missing something: what an unreadable path (which the start puts up with) leaves behind. */
const FALTA = /there is no |no hay ning[uú]n|no está en los ficheros|no file of that hash|^no licence|^LEEME-IA\.md |illegal operation on a directory|permission denied/;
const listar = (d: string): string[] => { try { return readdirSync(d).sort(); } catch { return []; } };
const ficheroDe = (dir: string, id: string): string => listar(dir).find((n) => {
  try { return n.endsWith(".json") && JSON.parse(readFileSync(join(dir, n), "utf8")).id === id; } catch { return false; }
}) ?? `${id}.json`;
const AVENTURA = ["misiones", "pnj", "cosas", "objetos", "secuencias", "habitantes", "agentes", "escenas", "idiomas", "bienes"];

export async function checkWorld(folder: string, cwd = process.cwd()): Promise<CheckResult> {
  const root = resolve(cwd, folder), env = process.env;
  // M19: the world's apps with the server's own reader: their assets/ are served (and licensed by app.json) like the library's files
  let apps: ReturnType<typeof leerApps> = { apps: [], rechazadas: [] }, sinApps: unknown = null;
  try { apps = leerApps(join(root, "apps")); } catch (e) { sinApps = e; }
  // a loaded app states an admitted licence for each file (apps.ts); a rejected one is not served, and it is told below as a warning
  const enApps = listar(join(root, "apps")).filter((id) => !apps.apps.some((a) => a.carpeta === join(root, "apps", id)));
  const deApps = [...apps.apps.flatMap((a) => a.activos.map((x) => join(a.carpeta, "assets", x.archivo))),
    ...enApps.flatMap((id) => listar(join(root, "apps", id, "assets")).map((n) => join(root, "apps", id, "assets", n)))];
  const r = { ...checkFolder(root, root, true, deApps), folder };
  const rotas: string[] = []; // paths already told by their shape: what a reader says about them adds nothing
  // by name, not by array: both lists are replaced below, and a fault noted afterwards must not go to the old one
  const anota = (cual: "issues" | "warnings") => (path: string, at: string, message: string) => {
    if (!rotas.some((p) => path === p || path.startsWith(`${p}/`)) && !r[cual].some((i) => i.path === path && i.at === at && i.message === message)) r[cual].push({ path, at, message });
  };
  const bad = anota("issues"), aviso = anota("warnings");
  /** A file-system error, under the path it names: it stops the start or it does not. */
  const delDisco = (e: unknown, fatal: boolean) => {
    const x = e as NodeJS.ErrnoException, p = x.path ? relative(root, x.path) : ".";
    (fatal ? bad : aviso)(p, "", `${fatal ? "the server would not start: " : ""}cannot be read (${x.code ?? x.message})`);
  };

  // the shape of every path the start reads: [path, is a folder, what stops the start]. The rest only warns.
  const sinClaves = !((env.MOTOR_SECRET || env.JWT_SECRET) && (env.MOTOR_ADMIN || env.ADMIN_CODE));
  const rutas: [string, boolean, string][] = [
    ["mundo.json", false, "kind"], ["claves.env", false, sinClaves ? "kind perm" : ""], ["enlace.env", false, ""],
    ["datos", true, "kind link"], ["datos/activos", true, "kind"], ["datos/activos/optimizados", true, ""], ["datos/clips", true, ""], ["datos/voz", true, ""],
    ["aventura", true, "link"], ...AVENTURA.map((n): [string, boolean, string] => [`aventura/${n}`, true, ""]),
    ["entorno", true, ""], ["sesiones", true, ""], ["apps", true, ""],
    ...["entorno", "aventura", ...AVENTURA.map((n) => `aventura/${n}`)].flatMap((d) => listar(join(root, d)).filter((n) => /\.(json|md)$/.test(n)).map((n): [string, boolean, string] => [`${d}/${n}`, false, ""])),
  ];
  for (const [rel, carpeta, para] of rutas) {
    const mal = forma(join(root, rel), carpeta);
    if (!mal) continue;
    const fatal = para.includes(mal.clase);
    (fatal ? bad : aviso)(rel, "", fatal ? `the server would not start: ${mal.dice}` : mal.dice);
    r.warnings = r.warnings.filter((i) => fatal ? i.path !== rel : i.path !== rel || i.message === mal.dice);
    rotas.push(rel);
  }
  if (sinApps) delDisco(sinApps, true);
  for (const x of apps.rechazadas) for (const i of x.issues) aviso(i.path, "", `this app is not loaded: ${i.message}`);
  const sirve = (rel: string) => { const p = join(root, rel); return existsSync(p) && !forma(p, true); };
  const entorno = join(root, "entorno"), aventura = join(root, "aventura"), av = sirve("aventura") ? aventura : null;
  let deAventura: string[] = [];
  try { deAventura = av ? readdirSync(av, { recursive: true, encoding: "utf8" }) : []; } catch (e) { delDisco(e, false); }
  /** Where a fault of "<nombre>.json" lives; never a file the world does not have. */
  const donde = (nombre: string): string => {
    if (existsSync(join(entorno, nombre))) return `entorno/${nombre}`;
    const otro = deAventura.find((p) => p.endsWith(nombre));
    return otro ? `aventura/${otro}` : "entorno";
  };
  /** "plataformas[0].x: why" → place, why. */
  const linea = (path: string, resto: string) => {
    const [at, ...why] = resto.split(": ");
    bad(path, why.length && AT.test(at) ? at : "", why.length && AT.test(at) ? why.join(": ") : resto);
  };
  const deFuncion = (id: string) => `${FICHERO[id] ?? id}.json`;
  /** Whatever a reader throws while loading is a problem of the file it was reading. */
  const intenta = <T>(path: () => string, f: () => T): T | null => {
    try { return f(); } catch (e) {
      if ((e as NodeJS.ErrnoException)?.path) delDisco(e, false); else bad(path(), "", `the reader threw: ${String((e as Error)?.message ?? e)}`);
      return null;
    }
  };
  const log = (l: string) => {
    if (!FALLO.test(l) || NOTICIA.test(l) || /^\[funciones\] '[a-z-]+' falló /.test(l)) return; // a piece that threw comes by the discards channel, under its own file
    const id = /^\[([a-z-]+)\]\s*/.exec(l), texto = id ? l.slice(id[0].length) : l;
    if (/^(aventura: |inventario: objeto@1 )/.test(texto)) return; // aventura.ts says these, with their file
    const f = /([a-z][a-z-]*)\.json/.exec(texto), nombre = f?.[1] ?? (id ? FICHERO[id[1]] ?? id[1] : "entorno");
    const despues = f ? texto.slice(f.index + f[0].length) : "";
    const resto = despues.startsWith(":") ? despues.slice(1).trim() : texto.replace(/^.*?(no se usa|not used)[^:]*: /, "");
    linea(donde(`${nombre}.json`), resto);
  };
  alDescartar((d) => bad(donde(d.fichero ?? deFuncion(d.funcion!)), d.ruta, d.motivo));

  // entorno/: the server's own wiring of the pieces, with a reader that remembers what was asked for
  const pedidos = new Set<string>(), claves = new Map<string, Set<string>>(), leidas = new Map<string, Set<string>>();
  const enIdioma = entornoEnIdioma(entorno, av, log).leer, base = (f: string): unknown => { try { return enIdioma(f); } catch (e) { delDisco(e, false); return null; } };
  let ultimo = "entorno.json";
  const leer = (fichero: string): unknown => {
    pedidos.add(fichero); ultimo = fichero;
    const o = base(fichero);
    if (!o || typeof o !== "object" || Array.isArray(o)) return o;
    for (const [k, v] of Object.entries(o)) {
      if ((k === "activa" || (k === "ar" && fichero === "pesca.json")) && typeof v !== "boolean") bad(donde(fichero), k, "true or false (anything else is ignored)");
      if (fichero === "entorno.json" && GRUPOS.includes(k) && (!v || typeof v !== "object" || Array.isArray(v))) bad(donde(fichero), k, "must be an object (ignored otherwise)");
    }
    const vistas = leidas.get(fichero) ?? new Set<string>(), copia = {};
    leidas.set(fichero, vistas); claves.set(fichero, new Set(Object.keys(o)));
    for (const [k, v] of Object.entries(o)) Object.defineProperty(copia, k, { enumerable: true, configurable: true, get: () => { vistas.add(k); return v; } });
    return copia;
  };
  const activos = new Activos(BIBLIOTECA, sirve("datos/activos") ? join(root, "datos", "activos") : null);
  for (const a of apps.apps) try { activos.agregar(join(a.carpeta, "assets")); } catch (e) { delDisco(e, true); }
  let partes: readonly ServerPart[] = funciones, mundo: Instance | undefined;
  const cargado = intenta(() => donde(ultimo), () => {
    partes = conMundo(funciones, leer, log, () => {}, { idioma: idiomaDelMundo(av) });
    const aparicion = aparicionDelMundo(leer, log);
    for (const delMundo of [movimientoDelMundo, enlaceDardosDelMundo, sueloDelMundo, temaDelMundo, vueloDelMundo]) delMundo(leer, log); // the values main.ts reads apart from the pieces
    mundo = new Instance({ seed: 42, capacity: 64, k: 50, snapshotEvery: 2, features: partes, log, aventura: lectorAventura(av, log), activo: (h, ext) => activos.buscar(h, ext) !== null, aparicion });
    return true;
  });
  intenta(() => donde("avatares.json"), () => avataresDelMundo(leer, (h, ext) => activos.buscar(h, ext), (l) => linea(donde("avatares.json"), l.replace(/^\[avatares\] avatares\.json: /, ""))));

  // references to the world's files that nobody resolves at start: a moving thing's model, a screen's own video
  for (const [fichero, lista, campo] of [["movedores.json", "movedores", "modelo"], ["videos.json", "pantallas", "ref"]] as const) {
    const o = intenta(() => donde(fichero), () => base(fichero)) as Record<string, unknown> | null | undefined;
    for (const [i, x] of (Array.isArray(o?.[lista]) ? o[lista] as Record<string, unknown>[] : []).entries()) {
      const v = x?.[campo];
      if (typeof v !== "string" || (campo === "ref" && x.proveedor !== "local")) continue;
      const [hash, ext = "glb"] = v.split(".");
      if (/^[0-9a-f]{64}$/.test(hash) && !activos.aServir(hash, ext)) bad(donde(fichero), `${lista}[${i}].${campo}`, "this world has no file of that hash (datos/activos/, an app's assets/ or the library)");
    }
  }

  // datos/: the server's own start-up check, piece by piece so that every broken save is named. It only reads.
  const datos = join(root, "datos");
  let datosRotos = false, cosas: [string, Record<string, unknown>][] = [];
  if (sirve("datos")) {
    // which of the two switched pieces the start loads, decided as server.ts does
    const enlace = partes.find(conEnlace)?.enlace, propias = av ? intenta(() => "aventura/condiciones.json", () => leerCondiciones(av)) : null;
    const forzada = puertaDeEntorno(env.MOTOR_CONDICIONES_PUERTA), fuente = intenta(() => "aventura/condiciones.json", () => elegirFuente(env.MOTOR_CONDICIONES_FUENTE, av, () => {}));
    const encendida: Record<string, boolean> = {
      "qa-auto": env.MOTOR_QA === "1",
      condiciones: (forzada ?? enlace?.normasEscritas() ?? propias?.condiciones.puerta ?? PUERTA_POR_DEFECTO) || (!!enlace && (!!propias?.deFichero || forzada !== undefined || fuente !== undefined)),
    };
    const todas = [...partes, ...[rolesFeature, qaAuto, condicionesFeature].map((feature) => ({ feature }) as unknown as ServerPart)];
    for (const parte of todas) {
      const id = parte.feature.id;
      const guardado = new FileStorage(datos), res = intenta(() => `datos/${id}`, () => guardado.preparar([parte]));
      if (id === "objetos" && res?.ok) cosas = (guardado.load(id)?.state ?? []).map(([k, e]) => [k, (e as { value: Record<string, unknown> }).value]);
      for (const i of res && !res.ok ? res.issues : []) {
        // the reader names a broken snapshot; what it cannot name came from replaying the journal
        const f = /\(([a-z-]+\.jsonl?):/.exec(i.message)?.[1] ?? [`${id}.jsonl`, `${id}.json`].find((n) => existsSync(join(datos, n))) ?? id;
        datosRotos = true;
        r.issues.splice(0, r.issues.length, ...r.issues.filter((x) => x.path !== `datos/${f}` || !x.message.startsWith("invalid JSON"))); // the start-up check says it better
        if (encendida[id] === false) aviso(`datos/${f}`, "", `its switch is off, so the server starts; it will fail to start once it is on: ${i.message}`);
        else bad(`datos/${f}`, "", `the server would not start: ${i.message}`);
        r.warnings = r.warnings.filter((w) => w.path !== `datos/${f}` || !/^(cannot be read|invalid JSON)/.test(w.message));
      }
    }
  }

  // the server's own warning about a raised model floor, decided by the same code over the same state
  if (mundo) try {
    const dice = mundo.avisoDeSuelo(await construirMalla((h, ext) => { const p = activos.buscar(h, ext); return p ? readFileSync(p) : null; })(cosas));
    if (dice) aviso("entorno/entorno.json", "aparicion.y", dice);
  } catch { /* a model that cannot be read is told by the checks of references */ }

  for (const n of listar(entorno)) {
    if (!n.endsWith(".json")) continue;
    let o: Record<string, unknown>;
    try { o = JSON.parse(readFileSync(join(entorno, n), "utf8")); } catch { continue; }
    // A07-M2: the table of formats (features/formatos.ts) knows every level; what it finds below the first one only warns
    const deTabla = revisarFormato(n, o), dice = (ruta: string) => deTabla.find((a) => a.ruta === ruta)?.motivo;
    if (!pedidos.has(n)) { if (!cargado) continue; bad(`entorno/${n}`, "", dice("") ?? "the engine reads no file of this name (ignored): check the name"); continue; }
    const esquema = `numinia-engine/${n === "avatares.json" ? "avatares-mundo" : n === "interfaz.json" ? "interfaz-mundo" : n.slice(0, -5)}@1`;
    if (o?.schema !== undefined && o.schema !== esquema && !r.issues.some((i) => i.path === `entorno/${n}` && i.at.endsWith("schema"))) bad(`entorno/${n}`, "schema", `must be "${esquema}", got ${JSON.stringify(o.schema)}`);
    if (cargado) for (const k of claves.get(n) ?? []) if (!NOTAS.has(k) && !leidas.get(n)!.has(k)) bad(`entorno/${n}`, k, dice(k) ?? "the engine reads no such key (ignored): check the name");
    for (const a of deTabla) if (a.ruta !== "schema" && !r.issues.some((i) => i.path === `entorno/${n}` && (i.at === a.ruta || i.message.includes(a.ruta)))) aviso(`entorno/${n}`, a.ruta, a.motivo);
  }

  // aventura/: aventura.ts is the checker of those files; ficha's looks and the conditions are read by the server apart
  if (av) {
    const ilegibles = r.warnings.some((w) => w.path.startsWith("aventura"));
    // A world with no entorno/ has no fixed targets. A standalone adventure cannot tell us that.
    const p = spawnSync(process.execPath, [fileURLToPath(new URL("./aventura.ts", import.meta.url)), av, "--mundo"], { encoding: "utf8" });
    for (const l of p.stdout.split("\n")) {
      if (!l.startsWith("  ✗ ")) continue;
      // "<file>: <place>: why" or "<file>.<place>: why"
      const m = /^(\S+?\.(?:json|md))(?:[./]([^\s:]*))?: (.*)$/.exec(l.slice(4));
      // a fault between files names the entry, not the file ("misiones/<id>: …"): find the file that carries that id
      const e = m ? null : /^(misiones|pnj|cosas|secuencias)\/([a-z0-9-]+): (.*)$/.exec(l.slice(4));
      if (e) linea(`aventura/${e[1]}/${ficheroDe(join(av, e[1]), e[2])}`, e[3]);
      else if (!m) bad("aventura", "", l.slice(4)); else if (m[2]) bad(`aventura/${m[1]}`, m[2], m[3]); else linea(`aventura/${m[1]}`, m[3]);
    }
    if (p.status !== 0 && !p.stdout.includes("  ✗ ") && !datosRotos && !ilegibles) bad("aventura", "", `aventura.ts failed: ${p.stderr.slice(0, 300)}`);
    intenta(() => "aventura/ficha.json", () => {
      const { ficha } = leerFicha(av);
      for (const l of [...leerTema(ficha?.tema).problemas, ...leerInterfaz(ficha?.interfaz).problemas, ...leerMapa(ficha?.mapa).problemas]) linea("aventura/ficha.json", l);
    });
    intenta(() => "aventura/condiciones.json", () => { for (const l of leerCondiciones(av).problemas) linea("aventura/condiciones.json", l.replace(/^condiciones\.json: /, "")); });
    const confianza = join(av, "bienes", "confianza.json"); // the server reads it only when a receipt arrives
    if (existsSync(confianza) && !forma(confianza, false)) intenta(() => "aventura/bienes/confianza.json", () => { for (const l of leerConfianza(readFileSync(confianza, "utf8")).problemas) linea("aventura/bienes/confianza.json", l); });
  }
  alDescartar(null);

  const manifiesto = join(root, "mundo.json");
  if (existsSync(manifiesto) && !forma(manifiesto, false)) {
    let m: { esquema?: unknown } | null | undefined;
    try { m = JSON.parse(readFileSync(manifiesto, "utf8")); } catch { /* reported by checkFolder */ }
    if (m !== undefined && m?.esquema !== ESQUEMA_MUNDO && m?.esquema !== ESQUEMA_1) bad("mundo.json", "esquema", `must be "${ESQUEMA_MUNDO}", got ${JSON.stringify(m?.esquema)}`);
  }
  // something the start puts up with could not be read: what is then missing is its consequence, not a fault of its own
  if (rotas.length && !r.issues.some((x) => x.message.startsWith("the server would not start"))) {
    r.warnings.push(...r.issues.filter((x) => FALTA.test(x.message)));
    r.issues = r.issues.filter((x) => !FALTA.test(x.message));
  }
  return r;
}
