// mundo-exportar: what a world's zip carries (the inventory and its allow lists) and writing it.
// The format is described in mundo-zip.ts, the door of these files.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, lstatSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import type { Writable } from "node:stream";
import { SUBIDAS_TOTAL_MB, TIPOS } from "../../net/src/ficheros.ts";
import { APP_ARCHIVO, APP_ID, leerApp } from "./apps.ts";
import { AVENTURA_CARPETA, AVENTURA_FICHERO_MAX, AVENTURA_NOMBRE } from "./aventura.ts";
import { extrasDelZip } from "./mundo-extras.ts";
import { extraEnIdioma } from "./mundo-pagina.ts";
import { datosDePlantilla, viajaEnPlantilla } from "./mundo-plantilla.ts";
import type { Motor } from "./version.ts";
import { escribirZip } from "./zip.ts";
import type { EntradaEscribir, TopesZip } from "./zip.ts";

export const MB = 1024 * 1024;
/** The schema of the copies written today; mundo-zip.ts publishes it as ESQUEMA. */
export const ESQUEMA_COPIA = "numinia-engine/mundo@2";
/** Caps of an uploaded world: every upload (1 GB) plus room for the features' files. */
export const TOPES: TopesZip & { zip: number } = { zip: (SUBIDAS_TOTAL_MB + 128) * MB, entradas: 20000, porFichero: 64 * MB, total: (SUBIDAS_TOTAL_MB + 256) * MB, ratio: 200 };
export const ENTORNO_FICHERO_MAX = MB;

export const DATOS_FICHERO = /^[a-z0-9][a-z0-9_-]{0,40}\.(json|jsonl)$/;
export const ACTIVO = /^([0-9a-f]{64})\.([a-z0-9]{1,8})$/;
/** Where each person stood (instance SITIO_FICHERO: person id + spot + time): server-only, never in a zip. */
const SOLO_SERVIDOR = /^sesion\.jsonl?$/;
export const ENTORNO_FICHERO = /^[a-z0-9][a-z0-9_-]{0,40}\.json$/;

export type Fichero = { ruta: string; bytes: number; sha256: string };
export type Modo = "copia" | "plantilla";
export type Manifiesto = { esquema: typeof ESQUEMA_COPIA; motor: Motor; creado: string; ficheros: Fichero[] };
/** Where a world's parts are on disk (subidas/aventura/entorno: null = none). */
export type Origen = { datos: string; subidas: string | null; aventura: string | null; entorno: string | null; apps?: string | null };
type Inventariado = { ruta: string; disco: string; parte: "datos" | "activo" | "aventura" | "entorno" | "app" };

const regular = (p: string) => { try { return statSync(p).isFile(); } catch { return false; } };
export const listar = (d: string | null) => { try { return d ? readdirSync(d).sort() : []; } catch { return []; } };
const leible = (p: string, max: number) => { try { const s = statSync(p); return s.isFile() && s.size <= max; } catch { return false; } };

/** Whether `trozos` (the path inside apps/<id>/) is a file of the app format. An allow list, so a key never travels. */
export function ficheroDeApp(trozos: string[]): boolean {
  const [a, b] = trozos;
  if (trozos.length === 1) return ["app.json", "main.ts", "README.md", "IMPORTADO.md"].includes(a);
  if (trozos.length !== 2) return false;
  if (a === "por-portar") return b === "script.js";
  const m = a === "assets" ? APP_ARCHIVO.exec(b) : null;
  return !!m && !!TIPOS[m[2]];
}

/** The app folders (never a link: it could point at the keys). */
function carpetasDeApps(dir: string | null | undefined): string[] {
  return listar(dir ?? null).filter((id) => APP_ID.test(id) && esCarpeta(join(dir!, id)));
}
export const esCarpeta = (p: string) => { try { return lstatSync(p).isDirectory(); } catch { return false; } };
const normal = (p: string) => { try { const s = lstatSync(p); return s.isFile() && s.size <= TOPES.porFichero; } catch { return false; } };

/** Why the engine would not load the app in `carpeta` (null = it loads). Nothing runs. */
export function appRota(carpeta: string, id: string): string | null {
  try {
    const r = leerApp(carpeta, id);
    return r.ok ? null : r.issues.map((i) => `${i.path}: ${i.message}`).join("; ");
  } catch (e) { return `no se puede leer (${(e as NodeJS.ErrnoException).code ?? "error"})`; }
}

/** The app folders that stay out of a copy, each with its reason. */
export function appsFuera(dir: string | null | undefined): { id: string; porQue: string }[] {
  return listar(dir ?? null).filter((id) => !id.startsWith(".") && esCarpeta(join(dir!, id))).flatMap((id) => {
    const porQue = APP_ID.test(id) ? appRota(join(dir!, id), id) : "el nombre de su carpeta no vale (minúsculas, cifras y guiones, 1–32 caracteres)";
    return porQue === null ? [] : [{ id, porQue }];
  });
}
export const avisoFuera = (a: { id: string; porQue: string }) => `la app «${a.id}» se queda fuera de la copia (en el mundo sigue como está): ${a.porQue}`;

/** What goes in the zip, from the world's folders. */
export function inventario(o: Origen): Inventariado[] {
  const out: Inventariado[] = [];
  for (const f of listar(o.datos)) if (DATOS_FICHERO.test(f) && !SOLO_SERVIDOR.test(f) && regular(join(o.datos, f))) out.push({ ruta: `datos/${f}`, disco: join(o.datos, f), parte: "datos" });
  for (const f of listar(o.subidas)) {
    const m = ACTIVO.exec(f);
    if (m && TIPOS[m[2]] && regular(join(o.subidas!, f))) out.push({ ruta: `datos/activos/${f}`, disco: join(o.subidas!, f), parte: "activo" });
  }
  for (const f of listar(o.aventura)) { // what the engine reads: <aventura>/<file> and <aventura>/<folder>/<file>
    const p = join(o.aventura!, f);
    if (AVENTURA_NOMBRE.test(f) && leible(p, AVENTURA_FICHERO_MAX)) out.push({ ruta: `aventura/${f}`, disco: p, parte: "aventura" });
    else if (AVENTURA_CARPETA.test(f)) for (const g of listar(p)) if (AVENTURA_NOMBRE.test(g) && leible(join(p, g), AVENTURA_FICHERO_MAX)) out.push({ ruta: `aventura/${f}/${g}`, disco: join(p, g), parte: "aventura" });
  }
  for (const f of listar(o.entorno)) if (ENTORNO_FICHERO.test(f) && leible(join(o.entorno!, f), ENTORNO_FICHERO_MAX)) out.push({ ruta: `entorno/${f}`, disco: join(o.entorno!, f), parte: "entorno" });
  for (const id of carpetasDeApps(o.apps)) {
    const app = join(o.apps!, id);
    const dentro = [...listar(app).map((f) => [f]), ...["assets", "por-portar"].flatMap((d) => esCarpeta(join(app, d)) ? listar(join(app, d)).map((f) => [d, f]) : [])];
    for (const t of dentro) if (ficheroDeApp(t) && normal(join(app, ...t))) out.push({ ruta: `apps/${id}/${t.join("/")}`, disco: join(app, ...t), parte: "app" });
  }
  return out;
}

/** A journal (.jsonl) up to its last complete line (a line being appended now belongs to the next copy). */
export function hastaUltimaLinea(b: Buffer): Buffer {
  const fin = b.lastIndexOf(0x0a);
  return fin < 0 ? Buffer.alloc(0) : b.subarray(0, fin + 1);
}

/** One feature's snapshot and journal as they are at ONE moment (datos.ts writes the snapshot .tmp + rename, then
 * empties the journal): both are read, and read again while either changed in between (≤ 5 times). */
export function leerFuncion(json: string, jsonl: string): { json?: Buffer; jsonl?: Buffer } {
  const st = (p: string) => { try { const s = statSync(p); return `${s.ino}:${s.size}:${s.mtimeMs}`; } catch { return "-"; } };
  const leer = (p: string) => { try { return readFileSync(p); } catch { return undefined; } };
  for (let i = 0; ; i++) {
    const a = `${st(json)}|${st(jsonl)}`;
    const l = leer(jsonl), j = leer(json);
    if (a === `${st(json)}|${st(jsonl)}` || i >= 5) return { json: j, jsonl: l && hastaUltimaLinea(l) };
  }
}

/** Writes the world's zip (mundo@2) to `w`. Small files are read now and deflated; uploads are streamed. */
export async function exportarMundo(w: Writable, o: Origen, motor: Motor, cuando = new Date(), modo: Modo = "copia", idioma?: string): Promise<{ ficheros: number; bytes: number; avisos: string[] }> {
  const fuera = appsFuera(o.apps), rotas = new Set(fuera.map((a) => a.id)), avisos = fuera.map(avisoFuera);
  const inv = inventario(o).filter((f) => f.parte !== "app" || !rotas.has(f.ruta.split("/")[1]));
  const entradas: EntradaEscribir[] = [], ficheros: Fichero[] = [];
  const poner = (ruta: string, b: Buffer) => { ficheros.push({ ruta, bytes: b.length, sha256: createHash("sha256").update(b).digest("hex") }); entradas.push({ nombre: ruta, datos: b }); };
  // the features' files, one feature at a time (snapshot + journal of the same moment, even if one appears meanwhile)
  const funciones = [...new Set(inv.filter((f) => f.parte === "datos").map((f) => f.ruta.slice("datos/".length).replace(/\.jsonl?$/, "")))].sort();
  for (const base of funciones) {
    const par = leerFuncion(join(o.datos, `${base}.json`), join(o.datos, `${base}.jsonl`));
    if (modo === "plantilla") {
      const b = datosDePlantilla(base, par.json, par.jsonl);
      if (b) poner(`datos/${base}.json`, b);
      continue;
    }
    if (par.json) poner(`datos/${base}.json`, par.json);
    if (par.jsonl) poner(`datos/${base}.jsonl`, par.jsonl);
  }
  // a template takes an upload only when something that travels names it (never somebody's own avatar): uploads go last
  const plantilla = modo === "plantilla", nombrados = new Set<string>();
  const lista = plantilla ? [...inv.filter((f) => f.parte !== "activo" && viajaEnPlantilla(f.ruta)), ...inv.filter((f) => f.parte === "activo")] : inv;
  const nombrar = (b: Buffer) => { for (const h of b.toString("latin1").match(/[0-9a-f]{64}/g) ?? []) nombrados.add(h); };
  if (plantilla) for (const e of entradas) if ("datos" in e) nombrar(Buffer.from(e.datos));
  for (const f of lista) {
    if (plantilla && f.parte === "activo" && !nombrados.has(basename(f.disco).slice(0, 64))) continue;
    if (f.parte === "activo" || (f.parte === "app" && APP_ARCHIVO.test(basename(f.disco)))) {
      ficheros.push({ ruta: f.ruta, bytes: statSync(f.disco).size, sha256: basename(f.disco).slice(0, 64) }); // named by its sha256 (H9 checked it)
      entradas.push({ nombre: f.ruta, ruta: f.disco });
    } else if (f.parte !== "datos") {
      const b = readFileSync(f.disco);
      if (plantilla) nombrar(b);
      poner(f.ruta, b);
    }
  }
  const m: Manifiesto = { esquema: ESQUEMA_COPIA, motor, creado: cuando.toISOString(), ficheros };
  // the warnings also travel in LEEME.txt: whoever downloads from the page only gets the file
  const nota = avisos.length ? `\nOJO, esta copia no lo lleva todo:\n${avisos.map((a) => `- ${a}\n`).join("")}` : "";
  const extras: EntradaEscribir[] = extrasDelZip(motor).map((x) => ({ nombre: x.nombre, datos: Buffer.from(extraEnIdioma(x.nombre === "LEEME.txt" ? x.texto + nota : x.texto, idioma)), modo: x.modo }));
  const bytes = await escribirZip(w, [{ nombre: "mundo.json", datos: Buffer.from(JSON.stringify(m, null, 1) + "\n") }, ...entradas, ...extras], cuando);
  return { ficheros: ficheros.length, bytes, avisos };
}
