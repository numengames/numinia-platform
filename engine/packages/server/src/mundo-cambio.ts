// mundo-cambio: the atomic swap of a world's parts (datos/ aventura/ entorno/ apps/) and finishing one that was cut.
import { existsSync, readFileSync } from "node:fs";
import { open, readdir, rename, rm, unlink } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { listar } from "./mundo-exportar.ts";
import { syncDir } from "./duradero.ts";

export const COPIAS_ANTES = 2;      // earlier worlds kept on the server after an upload
/** The parts of a world folder a zip carries and an upload swaps. */
export const PARTES = ["datos", "aventura", "entorno", "apps"] as const;
/** The swap from the unpacked world at `nuevo` into a world folder. A zip with no apps/ (every copy made before apps
 * travelled, or a world without any) leaves the apps that are there: they are never set aside without a replacement. */
export const cambiosDeMundo = (nuevo: string): { parte: string; nuevo: string }[] =>
  PARTES.filter((p) => p !== "apps" || existsSync(join(nuevo, p))).map((p) => ({ parte: p, nuevo: join(nuevo, p) }));

export const sello = (d = new Date()) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

/** Moves `nuevo` into `datos`, keeping the current one as datos.antes-<UTC> (only the last COPIAS_ANTES). */
export async function cambiarDatos(datos: string, nuevo: string, cuando = new Date()): Promise<string | null> {
  const r = await cambiarPartes(dirname(resolve(datos)), [{ parte: basename(resolve(datos)), nuevo }], cuando);
  return r[0] ?? null;
}

/** Where `importar` (mundo-cli.ts) unpacks, inside the world folder. */
export const IMPORTANDO = ".importando-";
/** The note of a swap under way, in the folder whose parts move: written before the first rename, removed after the last. */
export const CAMBIO_NOTA = ".mundo-cambio.json";
type Parte = { parte: string; nuevo: string | null; habia: boolean }; // nuevo: relative to the folder; habia: there was one before
type Nota = { sello: string; partes: Parte[] };

/** Swaps several folders of one parent at once (a world: datos/, aventura/, entorno/). Each current one is kept as
 * <name>.antes-<UTC> (only the last COPIAS_ANTES of each); a part with no new folder is left out (an @1 zip has no
 * aventura/: the next start seeds one). Any failure puts back what was moved. A cut half way (the process dies) leaves
 * CAMBIO_NOTA behind and `recuperarCambio` finishes the swap at the next start. `paso` is awaited after the note and
 * after every rename (tests stop the swap there). Returns the folders kept. */
export async function cambiarPartes(padre: string, cambios: { parte: string; nuevo: string | null }[], cuando = new Date(), paso: () => unknown = () => {}): Promise<string[]> {
  const nota = join(padre, CAMBIO_NOTA), marca = sello(cuando);
  if (existsSync(nota)) throw new Error(`hay un cambio de mundo a medias (${nota}): reinicia el servidor para terminarlo`);
  const partes: Parte[] = cambios.map((c) => ({ parte: c.parte, nuevo: c.nuevo && existsSync(c.nuevo) ? relative(padre, c.nuevo) : null, habia: existsSync(join(padre, c.parte)) }));
  const ocupado = partes.find((p) => p.habia && existsSync(join(padre, `${p.parte}.antes-${marca}`)));
  if (ocupado) throw new Error(`ya existe ${ocupado.parte}.antes-${marca}: vuelve a intentarlo en un segundo`);
  await escribirNota(nota, { sello: marca, partes });
  const hechos: { actual: string; antes: string | null; puesto: boolean }[] = [], guardadas: string[] = [];
  try {
    await paso();
    for (const p of partes) {
      const h = { actual: join(padre, p.parte), antes: null as string | null, puesto: false };
      hechos.push(h);
      if (p.habia) { const antes = join(padre, `${p.parte}.antes-${marca}`); await rename(h.actual, antes); h.antes = antes; guardadas.push(antes); await paso(); }
      if (p.nuevo) { await rename(join(padre, p.nuevo), h.actual); h.puesto = true; await paso(); }
    }
  } catch (e) {
    let entero = true; // whether everything went back: if not, the note stays for the next start
    const fallo = () => { entero = false; };
    for (const h of hechos.reverse()) {
      if (h.puesto) await rename(h.actual, `${h.actual}.fallida-${marca}`).catch(fallo);
      if (h.antes) await rename(h.antes, h.actual).catch(fallo);
    }
    if (entero) await unlink(nota);
    throw e;
  }
  await unlink(nota);
  for (const c of cambios) {
    const viejas = (await readdir(padre)).filter((f) => f.startsWith(`${c.parte}.antes-`)).sort();
    for (const v of viejas.slice(0, Math.max(0, viejas.length - COPIAS_ANTES))) await rm(join(padre, v), { recursive: true, force: true });
  }
  return guardadas;
}

/** .tmp + rename, forced to disk: the note is there whole or not at all. */
async function escribirNota(ruta: string, nota: Nota): Promise<void> {
  const tmp = `${ruta}.tmp`;
  const f = await open(tmp, "w", 0o640);
  try { await f.writeFile(JSON.stringify(nota) + "\n"); await f.sync(); } finally { await f.close(); }
  await rename(tmp, ruta);
  await syncDir(dirname(ruta)); // Windows refuses a folder's fsync (EPERM): not a failure
}

/** Before anything reads the world: finishes a swap that was cut half way. The new world was checked whole before the
 * note was written, so it goes forward; if a new part is nowhere to be found, the earlier world comes back. Nothing is
 * deleted. Without a note nothing is touched. Throws (the server must not start) when it cannot leave a whole world. */
export async function recuperarCambio(padre: string, log: (l: string) => void = () => {}): Promise<"nuevo" | "anterior" | null> {
  const nota = join(padre, CAMBIO_NOTA);
  if (!existsSync(nota)) {
    // `importar` unpacks into .importando-* inside an empty folder: cut there, no part of a world is in place yet, and
    // starting would seed a new, empty one over what the owner believes was imported.
    const resto = listar(padre).find((f) => f.startsWith(IMPORTANDO));
    if (resto && ![...PARTES, "mundo.json"].some((p) => existsSync(join(padre, p)))) throw new Error(`un «importar» se cortó mientras descomprimía (${join(padre, resto)}): aquí todavía no hay mundo y no arranco uno vacío. Borra esa carpeta y vuelve a importar el zip`);
    return null;
  }
  let n: Nota;
  try {
    n = JSON.parse(readFileSync(nota, "utf8")) as Nota;
    if (typeof n.sello !== "string" || !n.partes.every((p) => typeof p.parte === "string" && basename(p.parte) === p.parte)) throw new Error("forma desconocida");
  } catch (e) { throw new Error(`${nota} dice que hay un cambio de mundo a medias y no se puede leer (${(e as Error).message}): no toco nada; revisa ${padre} a mano y quita la nota`); }
  const rutas = (p: Parte) => ({ actual: join(padre, p.parte), antes: join(padre, `${p.parte}.antes-${n.sello}`), nuevo: p.nuevo ? join(padre, p.nuevo) : null });
  const apartar = async (actual: string) => { if (existsSync(actual)) await rename(actual, `${actual}.fallida-${n.sello}`); };
  const moved = (p: Parte) => !p.habia || existsSync(rutas(p).antes);
  const adelante = n.partes.every((p) => { const r = rutas(p); return !r.nuevo || existsSync(r.nuevo) || (moved(p) && existsSync(r.actual)); });
  for (const p of n.partes) {
    const r = rutas(p);
    if (adelante) {
      const falta = !!r.nuevo && existsSync(r.nuevo); // the new part is still in staging: what is in place is the old one
      if (p.habia && (falta || !r.nuevo) && existsSync(r.actual)) {
        if (!existsSync(r.antes)) await rename(r.actual, r.antes);
        else if (falta) await apartar(r.actual);
      }
      if (falta) await rename(r.nuevo!, r.actual);
    } else {
      // placed by the cut swap (not the old one): set aside before the old one returns
      if (r.nuevo && !existsSync(r.nuevo) && moved(p)) await apartar(r.actual);
      if (p.habia && existsSync(r.antes)) { await apartar(r.actual); await rename(r.antes, r.actual); }
    }
  }
  await unlink(nota);
  const guardadas = n.partes.map((p) => rutas(p).antes).filter((a) => existsSync(a)).map((a) => basename(a));
  log(adelante
    ? `[mundo] había un cambio de mundo a medias: lo he terminado; queda el mundo NUEVO en ${padre}${guardadas.length ? ` (el anterior en ${guardadas.join(", ")})` : ""}`
    : `[mundo] había un cambio de mundo a medias y faltan partes del nuevo: queda el mundo ANTERIOR en ${padre} (lo llegado del nuevo, en *.fallida-${n.sello})`);
  return adelante ? "nuevo" : "anterior";
}
