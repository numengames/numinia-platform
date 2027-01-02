// `purge-no-identity`: deletes from a world's datos/ what was saved for people without identity. Those entries were kept under
// the seat number of the connection (`e<number>`), which the next visitor may get, so they belong to nobody.
// Which part of a key is a person comes from what each piece declares (`store.personas`): a lock, a thing or a reading that is
// called «e5» is not touched. Without --backup it only says what it would delete. With it, datos/ is copied whole to a new
// folder outside the world and checked byte by byte before the first deletion. The world's server must be stopped.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { claveSuya } from "../../feature/src/personas.ts";
import type { Personas } from "../../feature/src/personas.ts";
import { ESQUEMA_DATOS, FileStorage, leerFoto, repetirDiario } from "../../server/src/datos.ts";
import type { Plegado } from "../../server/src/datos.ts";
import { forzarArbolSync, forzarSync } from "../../server/src/duradero.ts";
import { CAMBIO_NOTA } from "../../server/src/mundo-cambio.ts";
import { PARTES } from "./migrate.ts";

/** A seat number as it was saved. Six digits are far more than any world's seats and fewer than a guest id's twelve characters. */
const ASIENTO = /^e(0|[1-9]\d{0,5})$/;

/** Was this entry saved for somebody without identity? */
export const sinIdentidad = (personas: Personas, clave: string): boolean =>
  clave.replace(/~\d+$/, "").split(":").some((x) => ASIENTO.test(x) && claveSuya(personas, clave, x));

export type Nota = { path: string; message: string };
export type Informe = { borrado: { pieza: string; entradas: number }[]; intacto: Nota[] };
type Pieza = { id: string; version: number; claves: string[]; quedan: string };

const esEnlace = (p: string) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };
const texto = (p: string) => (existsSync(p) ? readFileSync(p, "utf8") : null);
const contenido = (m: Plegado) => JSON.stringify([[...m.state], [...m.store]]);

function plegar(datos: string, id: string): { m: Plegado; esquema: unknown } {
  const m: Plegado = { version: 0, state: new Map(), store: new Map() };
  const foto = texto(join(datos, `${id}.json`)), diario = texto(join(datos, `${id}.jsonl`));
  let esquema: unknown;
  if (foto !== null) { leerFoto(foto, m); esquema = JSON.parse(foto).schema; }
  if (diario !== null) repetirDiario(diario, m); // a torn line is not data for the engine either: it stays only in the backup
  return { m, esquema };
}

/** What would go, piece by piece, and what is left alone with its reason. Writes nothing. */
function plan(mundo: string): { piezas: Pieza[]; intacto: Nota[] } {
  const datos = join(mundo, "datos"), piezas: Pieza[] = [], intacto: Nota[] = [];
  const no = (path: string, message: string) => void intacto.push({ path, message });
  for (const n of readdirSync(mundo).sort()) if (n.startsWith("datos.antes-")) no(n, "an earlier world kept by the server; it may hold entries of this kind");
  const nombres = readdirSync(datos).sort();
  for (const n of nombres) if (/\.jsonl?\.(roto-\d+|tmp)$/.test(n)) no(`datos/${n}`, "set aside or half written, the engine does not read it; it may hold entries of this kind");
  for (const id of new Set(nombres.flatMap((n) => /^(.+)\.jsonl?$/.exec(n)?.[1] ?? []))) {
    const path = `datos/${id}`;
    if ([".json", ".jsonl"].some((x) => esEnlace(join(datos, id + x)))) { no(path, "is a link: it would change a file outside this world"); continue; }
    let leido: ReturnType<typeof plegar>;
    try { leido = plegar(datos, id); } catch { no(path, "the saved data cannot be read"); continue; }
    const { m, esquema } = leido, f = PARTES.find((p) => p.feature.id === id)?.feature;
    if (!m.store.size) continue;
    if (!f?.store) { no(path, "no piece of this engine keeps data under this name"); continue; }
    if (esquema !== undefined && esquema !== ESQUEMA_DATOS) { no(path, `schema ${JSON.stringify(esquema).slice(0, 60)} is not one this engine knows`); continue; }
    if (m.version > f.version) { no(path, `saved by version ${m.version} of the piece, this engine has ${f.version}`); continue; }
    const personas = f.store.personas, claves = [...m.store.keys()].filter((k) => sinIdentidad(personas, k));
    if (!claves.length) continue;
    for (const k of claves) m.store.delete(k);
    piezas.push({ id, version: m.version, claves, quedan: contenido(m) });
  }
  return { piezas, intacto };
}

/** Every file under `dir` with its bytes, to compare two moments or two folders. */
const huella = (dir: string): Map<string, Buffer> => new Map(readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => { const p = join(e.parentPath, e.name); return [p.slice(dir.length), readFileSync(p)]; }));
const iguales = (a: Map<string, Buffer>, b: Map<string, Buffer>) => a.size === b.size && [...a].every(([n, x]) => b.get(n)?.equals(x));

/** `copia` = the new folder for the backup (must not exist, outside the world); null = only say. `trasCopia` runs between the
 *  backup and the first deletion (tests). Throws before deleting anything when the backup is not whole. */
export async function purgar(mundo: string, copia: string | null, trasCopia: () => void = () => {}): Promise<Informe> {
  const raiz = realpathSync(mundo), datos = join(raiz, "datos");
  if (!existsSync(datos)) throw new Error(`${mundo} is not a world folder with saved data (no datos/)`);
  if (esEnlace(datos)) throw new Error(`${datos} is a link: give the world folder that really holds datos/`);
  if (existsSync(join(raiz, CAMBIO_NOTA))) throw new Error(`${mundo} has a half-done change of world: start its server once to finish it, stop it and repeat`);
  const fin = copia === null ? null : resolve(copia);
  if (fin !== null) {
    if (existsSync(fin) || esEnlace(fin)) throw new Error(`${copia} already exists: give a new folder name for the backup`);
    let padre = dirname(fin);
    while (!existsSync(padre)) padre = dirname(padre);
    if (`${realpathSync(padre)}${sep}`.startsWith(`${raiz}${sep}`)) throw new Error("the backup cannot be inside the world");
  }
  const antes = fin === null ? null : huella(datos);
  const { piezas, intacto } = plan(raiz);
  const informe: Informe = { borrado: piezas.map((p) => ({ pieza: p.id, entradas: p.claves.length })), intacto };
  if (fin === null || antes === null || !piezas.length) return informe;

  const obra = join(dirname(fin), `.${basename(fin)}.half-done-${process.pid}`);
  try {
    mkdirSync(dirname(fin), { recursive: true });
    mkdirSync(obra, { mode: 0o700 }); // it holds people's data
    cpSync(datos, join(obra, "datos"), { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
    if (!iguales(antes, huella(join(obra, "datos")))) throw new Error("the backup is not the same as datos/: nothing was deleted. If the world's server is running, stop it");
    forzarArbolSync(obra);
    renameSync(obra, fin);
    forzarSync(dirname(fin));
  } catch (e) { rmSync(obra, { recursive: true, force: true }); throw e; }

  trasCopia();
  if (!iguales(antes, huella(datos))) throw new Error("datos/ changed meanwhile: the world's server is running. Nothing was deleted; stop it and repeat with a new backup folder");
  const s = new FileStorage(datos);
  for (const p of piezas) {
    s.load(p.id);
    for (const key of p.claves) s.record(p.id, p.version, { op: "kd", key });
    s.purgar(p.id); // out of the snapshot and of the journal, not only marked as deleted
  }
  await s.flush();
  const mal = piezas.filter((p) => { try { return contenido(plegar(datos, p.id).m) !== p.quedan; } catch { return true; } });
  if (s.stats.fallos || mal.length) throw new Error(`datos/ was not left as expected (${mal.map((p) => p.id).join(", ") || "a write failed"}): put back ${join(fin, "datos")} in its place`);
  return informe;
}

async function main(args: string[]): Promise<number> {
  const i = args.indexOf("--backup"), copia = i < 0 ? null : args[i + 1];
  const resto = i < 0 ? args : args.toSpliced(i, 2);
  if (resto.length !== 1 || copia === undefined || [...resto, copia ?? ""].some((a) => a.startsWith("-"))) {
    console.error("usage: purge-no-identity.ts <world folder>                          says what it would delete, writes nothing\n"
      + "       purge-no-identity.ts <world folder> --backup <new folder>     copies datos/ there, then deletes\nStop the world's server first.");
    return 2;
  }
  const r = await purgar(resto[0], copia);
  for (const b of r.borrado) console.log(`${copia === null ? "would delete" : "deleted"} ${b.entradas} saved without identity in datos/${b.pieza}`);
  for (const n of r.intacto) console.log(`left as it was ${n.path}: ${n.message}`);
  const total = r.borrado.reduce((n, b) => n + b.entradas, 0);
  console.log(copia === null ? `dry run: ${total} entries would be deleted; nothing written`
    : total ? `${total} entries deleted. Backup in ${copia} (it holds people's data: delete it when you no longer need it). To go back, with the server stopped, put its datos/ in place of the world's`
      : "nothing to delete: no backup made, nothing written");
  return r.intacto.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(`purge-no-identity: ${String((e as Error)?.message ?? e)}`); process.exitCode = 2; });
}
