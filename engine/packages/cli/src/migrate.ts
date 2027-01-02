// `migrate` (A07-M4): a world made with an older engine, brought to today's formats IN A COPY. The original is only read; the
// copy is built under a temporary name and gets its real one when every step is done, so a cut run leaves no half world.
// Every format that goes past version 1 needs its steps in PASOS (test/migrate.test.ts fails and says which one is missing).
// A file whose content needs no change keeps its bytes, whatever version number it carries.
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync } from "node:fs";
import { lockWorld } from "../../server/src/world-lock.ts";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { sellar } from "../../../features/cerradura/sello.ts";
import { CLAVE_SELLO } from "../../../features/cerradura/server.ts";
import { CODIGO_MAX, CODIGO_MIN } from "../../../features/cerradura/feature.ts";
import { HDR_NUEVO } from "../../../features/entorno/client.ts";
import { FORMATOS } from "../../../features/formatos.ts";
import { colisionDe } from "../../../features/objetos/feature.ts";
import funciones from "../../../features/servidor.ts";
import type { ServerPart, StorageOp } from "../../feature/src/index.ts";
import { condicionesFeature } from "../../server/src/condiciones-puerta.ts";
import { FileStorage, leerFoto, repetirDiario } from "../../server/src/datos.ts";
import type { Plegado } from "../../server/src/datos.ts";
import { escribirDuradero } from "../../server/src/duradero.ts";
import { ESQUEMA_MUNDO } from "../../server/src/mundo-carpeta.ts";
import { qaAuto } from "../../server/src/qa-auto.ts";
import { rolesFeature } from "../../server/src/roles-mundo.ts";

/** One version step (v → v+1): null = what is saved reads as it is. A file step gets the parsed file and returns the new
 *  one; a datos/ step gets the piece's folded save and returns the changes to record. */
export type Paso = null | ((x: any) => any);

/** The steps of every format past version 1, in order: entry 0 is 1→2. Raising a version = adding one entry here. */
export const PASOS: Readonly<Record<string, readonly Paso[]>> = {
  "mundo.json": [(m) => ({ ...m, esquema: ESQUEMA_MUNDO })],
  // datos/<piece>: the pieces that save something. Their new fields have defaults; what did need a rewrite is in ARREGLOS.
  "datos/bienes": [null], // the server builds the per-owner index itself at start
  "datos/dardos": [null, null, null, null, null],
  "datos/disparadores": [null],
  "datos/entorno": [null],
  "datos/gestos": [null],
  "datos/ia": [null, null, null, null, null],
  "datos/inventario": [null, null, null, null, null, null, null],
  "datos/jetpack": [null, null],
  // Versions 18 to 24 keep the stored progress format; language is per connection.
  "datos/misiones": [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  // 8→9: the area, surface and emitter fields default to «as before», so a saved thing needs no rewrite.
  // 9→10: no link unless a mirror explicitly names its origin.
  "datos/objetos": [null, null, null, null, null, null, null, null, null, null],
  "datos/pesca": [null, null, null, null, null],
  "datos/pnj": [null, null, null, null, null, null, null, null],
  "datos/web": [null, null, null], // 3→4: only new messages, the saved state is the same
};

/** Old forms that no version number tells apart (the same ones the engine accepts on load). Each returns nothing twice. */
const ARREGLOS: Readonly<Record<string, (m: Plegado) => StorageOp[]>> = {
  objetos: (m) => [...m.state].filter(([, e]) => e.value.solido === true && colisionDe(e.value) !== e.value.colision)
    .map(([key, e]) => ({ op: "s", key, value: { ...e.value, colision: colisionDe(e.value) }, at: e.at })),
  entorno: (m) => [...m.state].filter(([, e]) => Object.hasOwn(HDR_NUEVO, String(e.value.hdr)))
    .map(([key, e]) => ({ op: "s", key, value: { ...e.value, hdr: HDR_NUEVO[String(e.value.hdr)] }, at: e.at })),
  cerradura: (m) => [...m.store].flatMap(([k, claro]): StorageOp[] => {
    if (!k.startsWith("c:") || !esCodigo(claro)) return [];
    const sello = CLAVE_SELLO(k.slice(2)); // a code that already has its seal only loses the clear copy
    return [...(m.store.has(sello) ? [] : [{ op: "k", key: sello, value: sellar(String(claro)) } as const]), { op: "kd", key: k }];
  }),
};
const esCodigo = (v: unknown) => typeof v === "string" && v.length >= CODIGO_MIN && v.length <= CODIGO_MAX && /^\d+$/.test(v);

/** The files of aventura/ by the name in their `schema`, all read at one version today. */
export const AVENTURA: Readonly<Record<string, number>> = Object.fromEntries(
  "agente condiciones confianza cosa escena evento ficha habitante mision objeto particulas pnj secuencia trazo".split(" ").map((n) => [n, 1]));

/** Every piece that may save something, the engine's own included. */
export const PARTES: readonly ServerPart[] = [...funciones, ...[rolesFeature, qaAuto, condicionesFeature].map((feature) => ({ feature }) as unknown as ServerPart)];
const version = (esquema: unknown) => Number(/@(\d+)$/.exec(String(esquema))?.[1] ?? NaN);

/** Today's version of every format, read from the code that reads each one. */
export function actuales(): Record<string, number> {
  return {
    "mundo.json": version(ESQUEMA_MUNDO),
    ...Object.fromEntries([...FORMATOS].map(([f, x]) => [`entorno/${f}`, version(x.esquema)])),
    ...Object.fromEntries(Object.entries(AVENTURA).map(([n, v]) => [`aventura/${n}`, v])),
    ...Object.fromEntries(PARTES.filter((p) => p.feature.state?.persist || p.feature.store).map((p) => [`datos/${p.feature.id}`, p.feature.version])),
  };
}

/** What is missing in `pasos` for those versions (nothing = empty list). */
export function faltan(hoy: Record<string, number>, pasos: typeof PASOS = PASOS): string[] {
  return Object.entries(hoy).flatMap(([f, v]) => {
    const n = pasos[f]?.length ?? 0;
    if (n === v - 1) return [];
    return [n < v - 1 ? `${f} is at version ${v}: write the step ${n + 1}→${n + 2} in PASOS (packages/cli/src/migrate.ts; null when nothing has to be rewritten)`
      : `${f} is at version ${v} and PASOS has ${n} steps: remove the extra ones`];
  });
}

export type Nota = { path: string; message: string };
type Cambio = Nota & { aplica(copia: string): Promise<void> };

const listar = (d: string) => { try { return readdirSync(d, { recursive: true, encoding: "utf8" }).sort(); } catch { return []; } };
const esEnlace = (p: string) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };

/** Read the world and say what would change and what this command does not know. Writes nothing. */
function plan(mundo: string): { cambios: Cambio[]; desconocido: Nota[] } {
  const cambios: Cambio[] = [], desconocido: Nota[] = [];
  const no = (path: string, message: string) => void desconocido.push({ path, message: `${message}; left as it was` });
  const enlaces = listar(mundo).filter((p) => esEnlace(join(mundo, p)));
  for (const p of enlaces) no(p, "is a link: the copy points to the same place as the original");
  /** A path reached through a link is never written: it would change what is outside the copy. */
  const enlazado = (rel: string) => enlaces.some((e) => rel === e || rel.startsWith(`${e}${sep}`));

  /** One JSON file: its `campo` says the version; `retoca` fixes old values in its text. */
  const fichero = (rel: string, formato: string, hoy: number, campo: "schema" | "esquema", nombre: string) => {
    if (enlazado(rel) || enlazado(`${rel}.tmp`)) return;
    let texto: string, doc: any;
    try { texto = readFileSync(join(mundo, rel), "utf8"); doc = JSON.parse(texto); } catch { return no(rel, "cannot be read as JSON"); }
    let nuevo = texto;
    const dice: string[] = [];
    if (doc?.[campo] !== undefined) {
      const v = version(doc[campo]);
      if (!String(doc[campo]).endsWith(`${nombre}@${v}`) || !(v >= 1 && v <= hoy)) return no(rel, `${campo} ${JSON.stringify(doc[campo]).slice(0, 60)} is not one this engine knows (${nombre}@${hoy})`);
      let d = doc;
      for (let i = v; i < hoy; i++) { const paso = PASOS[formato]?.[i - 1]; if (paso) d = paso(d); }
      if (d !== doc) { nuevo = `${JSON.stringify(d, null, 1)}\n`; dice.push(`${nombre}@${v} → @${hoy}`); }
    }
    if (rel === join("entorno", "entorno.json")) for (const [viejo, hdr] of Object.entries(HDR_NUEVO)) {
      if (nuevo.includes(`"${viejo}"`)) { nuevo = nuevo.replaceAll(`"${viejo}"`, `"${hdr}"`); dice.push("house sky file renamed"); }
    }
    if (nuevo !== texto) cambios.push({ path: rel, message: dice.join(", "), aplica: (copia) => escribirDuradero(join(copia, `${rel}.tmp`), join(copia, rel), nuevo) });
  };

  if (existsSync(join(mundo, "mundo.json"))) fichero("mundo.json", "mundo.json", version(ESQUEMA_MUNDO), "esquema", "mundo");
  for (const n of listar(join(mundo, "entorno")).filter((n) => n.endsWith(".json") && !n.includes(sep))) {
    const rel = join("entorno", n), f = FORMATOS.get(n);
    if (!f) no(rel, "the engine reads no file of this name");
    else fichero(rel, rel, version(f.esquema), "schema", f.esquema.slice(0, f.esquema.indexOf("@")));
  }
  for (const n of listar(join(mundo, "aventura")).filter((n) => n.endsWith(".json"))) {
    const rel = join("aventura", n);
    let nombre = "";
    try { nombre = /([a-z]+)@\d+$/.exec(String(JSON.parse(readFileSync(join(mundo, rel), "utf8"))?.schema))?.[1] ?? ""; } catch { no(rel, "cannot be read as JSON"); continue; }
    if (Object.hasOwn(AVENTURA, nombre)) fichero(rel, `aventura/${nombre}`, AVENTURA[nombre], "schema", nombre);
  }

  const datos = join(mundo, "datos");
  const guardados = new Set(listar(datos).filter((n) => !n.includes(sep)).flatMap((n) => /^(.+)\.jsonl?$/.exec(n)?.[1] ?? []));
  for (const id of guardados) {
    const rel = join("datos", id), rutas = [`${rel}.json`, `${rel}.jsonl`];
    if (rutas.some((r) => enlazado(r) || enlazado(`${r}.tmp`))) continue;
    const m: Plegado = { version: 0, state: new Map(), store: new Map() };
    let rotas = 0, esquema: unknown;
    try {
      const [foto, diario] = rutas.map((r) => existsSync(join(mundo, r)) ? readFileSync(join(mundo, r), "utf8") : null);
      if (foto !== null) { leerFoto(foto, m); esquema = JSON.parse(foto).schema; }
      if (diario !== null) rotas = repetirDiario(diario, m).rotas;
    } catch { no(rel, "the saved data cannot be read"); continue; }
    const parte = PARTES.find((p) => p.feature.id === id);
    if (!parte) { if (m.state.size || m.store.size) no(rel, "no piece of this engine has this name"); continue; }
    const hoy = parte.feature.version;
    if (esquema !== undefined && esquema !== "numinia-engine/datos@1") { no(rel, `schema ${JSON.stringify(esquema).slice(0, 60)} is not one this engine knows`); continue; }
    if (m.version > hoy) { no(rel, `saved by version ${m.version} of the piece, this engine has ${hoy}`); continue; }
    if (rotas) { no(rel, `${rotas} broken line(s) in its journal (rewriting it would drop them)`); continue; }
    const leido = new FileStorage(datos).preparar([parte]);
    if (!leido.ok) { no(rel, `this version does not accept the save and there is no step for it (${leido.issues.map((i) => i.message).join("; ")})`); continue; }
    if (id === "cerradura") for (const [k, v] of m.store) if (k.startsWith("c:") && !esCodigo(v)) no(rel, `the clear code under ${k} is not a valid code`);
    const pasos = [...(PASOS[`datos/${id}`] ?? []).slice(Math.max(m.version, 1) - 1), ARREGLOS[id]].filter((p) => !!p);
    const ops: StorageOp[] = [];
    // on a throwaway view, so each step sees what the one before left
    const vista: Plegado = { version: m.version, state: new Map(m.state), store: new Map(m.store) };
    for (const paso of pasos) for (const op of paso(vista) as StorageOp[]) {
      ops.push(op);
      if (op.op === "s") vista.state.set(op.key, { value: op.value, at: op.at });
      else if (op.op === "k") vista.store.set(op.key, op.value);
      else (op.op === "sd" ? vista.state : vista.store).delete(op.key);
    }
    if (ops.length) cambios.push({ path: rel, message: `${ops.length} change(s) to the saved data of ${id}`, aplica: async (copia) => {
      const s = new FileStorage(join(copia, "datos"));
      s.load(id);
      for (const op of ops) s.record(id, hoy, op);
      s.purgar(id); // nothing replaced (a clear code) stays in the files
      await s.flush();
      if (s.stats.fallos) throw new Error(`${rel}: could not be written`);
    } });
  }
  return { cambios, desconocido };
}

export type Informe = { cambios: Nota[]; desconocido: Nota[] };

/** `destino` = the new world folder (must not exist); null = dry run. Throws without leaving `destino` behind. */
export async function migrar(mundo: string, destino: string | null): Promise<Informe> {
  const origen = realpathSync(mundo);
  const release = await lockWorld(origen);
  try { return await migrateLocked(origen, destino); }
  finally { release(); }
}

async function migrateLocked(origen: string, destino: string | null): Promise<Informe> {
  if (!["entorno", "aventura", "datos", "mundo.json"].some((p) => existsSync(join(origen, p)))) throw new Error(`${origen} is not a world folder (no entorno/, aventura/, datos/ nor mundo.json)`);
  const fin = destino === null ? null : resolve(destino);
  if (fin !== null) {
    if (existsSync(fin) || esEnlace(fin)) throw new Error(`${destino} already exists: give a new folder name`);
    let padre = dirname(fin);
    while (!existsSync(padre)) padre = dirname(padre);
    if (`${realpathSync(padre)}${sep}`.startsWith(`${origen}${sep}`)) throw new Error("the new folder cannot be inside the world");
  }
  const { cambios, desconocido } = plan(origen);
  if (fin !== null) {
    // Never reuse or clean up another run's interrupted copy, even after PID reuse.
    mkdirSync(dirname(fin), { recursive: true });
    const obra = mkdtempSync(join(dirname(fin), `.${basename(fin)}.half-done-`));
    try {
      cpSync(origen, obra, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true, errorOnExist: true, force: false });
      for (const c of cambios) await c.aplica(obra);
      renameSync(obra, fin);
    } catch (e) { rmSync(obra, { recursive: true, force: true }); throw e; }
  }
  return { cambios: cambios.map(({ path, message }) => ({ path, message })), desconocido };
}

async function main(args: string[]): Promise<number> {
  const ensayo = args.includes("--ensayo"), [mundo, destino, ...sobra] = args.filter((a) => a !== "--ensayo");
  if (!mundo || sobra.length || args.some((a) => a.startsWith("-") && a !== "--ensayo") || (!ensayo && !destino)) {
    console.error("usage: migrate.ts <world folder> <new folder> | migrate.ts <world folder> --ensayo\nStop the world's server first.");
    return 2;
  }
  const r = await migrar(mundo, ensayo ? null : destino);
  for (const c of r.cambios) console.log(`${ensayo ? "would change" : "changed"} ${c.path}: ${c.message}`);
  for (const d of r.desconocido) console.log(`not migrated ${d.path}: ${d.message}`);
  console.log(ensayo ? `dry run: ${r.cambios.length} file(s) would change; nothing written`
    : `${r.cambios.length} file(s) changed in ${destino}; ${mundo} was not touched. Check it: npm run check -- ${destino}`);
  return r.desconocido.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(`migrate: ${String((e as Error)?.message ?? e)}`); process.exitCode = 2; });
}
