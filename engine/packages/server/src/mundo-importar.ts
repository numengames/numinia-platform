// mundo-importar: checking an uploaded or copied zip by rule and unpacking it into a new folder. Nothing of a running
// world is touched here (mundo-cambio.ts swaps it in).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, rm, unlink } from "node:fs/promises";
import { join } from "node:path";
import { comprobarFichero, motivo, TIPOS } from "../../net/src/ficheros.ts";
import { explicarJson } from "../../core/src/index.ts";
import { APP_ID } from "./apps.ts";
import { AVENTURA_CARPETA, AVENTURA_FICHERO_MAX, AVENTURA_NOMBRE } from "./aventura.ts";
import { juzgarModelo, medirModelo } from "./presupuesto-glb.ts";
import { EXTRAS } from "./mundo-extras.ts";
import { forzarArbol } from "./duradero.ts";
import { ACTIVO, appRota, DATOS_FICHERO, ENTORNO_FICHERO, ENTORNO_FICHERO_MAX, ESQUEMA_COPIA as ESQUEMA, ficheroDeApp, listar, MB, TOPES } from "./mundo-exportar.ts";
import type { Fichero } from "./mundo-exportar.ts";
import { ErrorZip, extraer, leerZip } from "./zip.ts";
import type { TopesZip } from "./zip.ts";

export const ESQUEMA_1 = "numinia-engine/mundo@1";

export type Importado = { ficheros: number; bytes: number; esquema: string; motor: string; creado: string; partes: string[]; avisos: string[] };

/** Checks the zip at `zip` and unpacks it into `destino` (a NEW folder, world layout: datos/ (+activos/), aventura/,
 * entorno/), on disk when it resolves. Throws ErrorZip (rule + Spanish message); on any failure `destino` is removed. */
export async function importarMundo(zip: string, destino: string, topes: TopesZip = TOPES): Promise<Importado> {
  try {
    const entradas = (await leerZip(zip, topes)).filter((e) => !e.nombre.startsWith("__MACOSX/") && !e.nombre.endsWith("/.DS_Store") && e.nombre !== ".DS_Store");
    const manifiestos = entradas.filter((e) => e.nombre === "mundo.json" || /^[^/]+\/mundo\.json$/.test(e.nombre));
    if (manifiestos.length !== 1) throw new ErrorZip("ruta", manifiestos.length ? "trae más de un mundo.json" : "no es la copia de un mundo: falta mundo.json (descárgalo con «Descargar el mundo» de otro servidor)");
    const raiz = manifiestos[0].nombre.slice(0, -"mundo.json".length);
    await mkdir(join(destino, "datos", "activos"), { recursive: true });
    const tmpManifiesto = join(destino, ".mundo.json");
    if (manifiestos[0].tamano > 8 * MB) throw new ErrorZip("grande", "mundo.json es demasiado grande");
    await extraer(zip, manifiestos[0], tmpManifiesto);
    let m: { schema?: unknown; esquema?: unknown; motor?: unknown; hecho?: unknown; creado?: unknown; ficheros?: unknown };
    const textoManifiesto = readFileSync(tmpManifiesto, "utf8");
    try { m = JSON.parse(textoManifiesto); } catch (e) { throw new ErrorZip("ruta", `mundo.json no es JSON válido (${explicarJson(textoManifiesto, e)}): ábrelo, arréglalo y vuelve a comprimir la carpeta`); }
    await unlink(tmpManifiesto);
    const esquema = m?.esquema === ESQUEMA ? ESQUEMA : m?.schema === ESQUEMA_1 ? ESQUEMA_1 : null;
    if (!esquema || !Array.isArray(m.ficheros)) throw new ErrorZip("ruta", `mundo.json no es ${ESQUEMA} (ni ${ESQUEMA_1})`);
    const lista = m.ficheros as Fichero[];
    if (!lista.every((f) => f && typeof f.ruta === "string" && Number.isInteger(f.bytes) && typeof f.sha256 === "string")) throw new ErrorZip("ruta", "mundo.json tiene ficheros sin ruta, bytes o sha256");
    const esperados = new Map(lista.map((f) => [f.ruta, f]));
    if (esperados.size !== lista.length) throw new ErrorZip("repetido", "mundo.json lista un fichero dos veces");
    let bytes = 0, n = 0;
    const avisos: string[] = [], deApp = new Map<string, { n: number; bytes: number }>();
    const partes = new Set<string>();
    for (const e of entradas) {
      if (e === manifiestos[0] || e.nombre.endsWith("/")) continue;
      if (!e.nombre.startsWith(raiz)) throw new ErrorZip("ruta", `«${e.nombre}» está fuera de la copia del mundo`);
      const rel = e.nombre.slice(raiz.length);
      if (esquema === ESQUEMA && (EXTRAS as readonly string[]).includes(rel)) continue; // run-it-yourself extras: not the world
      const f = esperados.get(rel);
      if (!f) throw new ErrorZip("ruta", `«${rel}» no está en mundo.json`);
      let disco: string, modo = 0o640, activo: RegExpExecArray | null = null;
      const trozos = rel.split("/");
      if (rel.startsWith("datos/activos/")) {
        activo = ACTIVO.exec(rel.slice("datos/activos/".length));
        if (!activo || !TIPOS[activo[2]]) throw new ErrorZip("ruta", `«${rel}» no es un fichero subido (<sha256>.<tipo>)`);
        disco = join(destino, "datos", "activos", activo[0]);
      } else if (trozos[0] === "datos") {
        if (trozos.length !== 2 || !DATOS_FICHERO.test(trozos[1])) throw new ErrorZip("ruta", `«${rel}» no es un fichero del mundo`);
        disco = join(destino, "datos", trozos[1]);
      } else if (trozos[0] === "aventura" && esquema === ESQUEMA) {
        const ok = (trozos.length === 2 && AVENTURA_NOMBRE.test(trozos[1])) || (trozos.length === 3 && AVENTURA_CARPETA.test(trozos[1]) && AVENTURA_NOMBRE.test(trozos[2]));
        if (!ok) throw new ErrorZip("ruta", `«${rel}» no es un fichero de aventura (aventura/<carpeta>/<nombre>.json|md|txt)`);
        if (e.tamano > AVENTURA_FICHERO_MAX) throw new ErrorZip("grande", `«${rel}» pasa de ${AVENTURA_FICHERO_MAX / 1024} kB`);
        await mkdir(join(destino, ...trozos.slice(0, -1)), { recursive: true });
        disco = join(destino, ...trozos); modo = 0o644; // the inhabitants' service (another user) reads it too
      } else if (trozos[0] === "entorno" && esquema === ESQUEMA) {
        if (trozos.length !== 2 || !ENTORNO_FICHERO.test(trozos[1])) throw new ErrorZip("ruta", `«${rel}» no es un fichero de entorno (entorno/<nombre>.json)`);
        if (e.tamano > ENTORNO_FICHERO_MAX) throw new ErrorZip("grande", `«${rel}» pasa de 1 MB`);
        await mkdir(join(destino, "entorno"), { recursive: true });
        disco = join(destino, "entorno", trozos[1]); modo = 0o644;
      } else if (trozos[0] === "apps" && esquema === ESQUEMA) {
        if (trozos.length < 3 || !APP_ID.test(trozos[1]) || !ficheroDeApp(trozos.slice(2))) throw new ErrorZip("ruta", `«${rel}» no es un fichero de una app`);
        await mkdir(join(destino, ...trozos.slice(0, -1)), { recursive: true });
        disco = join(destino, ...trozos); modo = 0o644;
      } else throw new ErrorZip("ruta", `«${rel}» no es un fichero del mundo`);
      const h = createHash("sha256");
      await extraer(zip, e, disco, (t) => h.update(t), modo);
      const sha = h.digest("hex");
      if (e.tamano !== f.bytes || sha !== f.sha256) throw new ErrorZip("crc", `«${rel}» no es el que dice mundo.json (bytes o sha256)`);
      if (activo) {
        if (sha !== activo[1]) throw new ErrorZip("crc", `«${rel}»: su sha256 no es el de su nombre`);
        const ok = comprobarFichero(activo[2], readFileSync(disco));
        if (!ok.ok) throw new ErrorZip("ruta", `«${rel}» no vale: ${motivo(ok.issues)}`);
        if (activo[2] === "glb" || activo[2] === "vrm") { // the upload would refuse it; a copy of a world still gets in
          const coste = medirModelo(readFileSync(disco)), pesa = coste && juzgarModelo(coste).rechazo;
          if (pesa) avisos.push(`el modelo «${rel}» pasa de los topes y entra igual. ${pesa.es}`);
        }
      } else if (trozos[0] === "datos" && rel.endsWith(".json")) { // what the engine wrote itself; a person's adventure or
        // environment may hold a broken file: the engine skips it with a line in its log, so it travels as it is
        const textoJson = readFileSync(disco, "utf8");
        try { JSON.parse(textoJson); } catch (e) { throw new ErrorZip("ruta", `«${rel}» no es JSON válido (${explicarJson(textoJson, e)})`); }
      }
      if (trozos[0] === "apps") {
        const c = deApp.get(trozos[1]) ?? { n: 0, bytes: 0 };
        deApp.set(trozos[1], { n: c.n + 1, bytes: c.bytes + e.tamano });
      } else partes.add(trozos[0]);
      esperados.delete(rel); bytes += e.tamano; n++;
    }
    if (esperados.size) throw new ErrorZip("cortado", `faltan ${esperados.size} fichero(s) de mundo.json, p. ej. «${[...esperados.keys()][0]}»`);
    for (const id of listar(join(destino, "apps"))) { // the same check the server makes when it loads them; nothing runs
      const porQue = appRota(join(destino, "apps", id), id);
      if (porQue === null) { partes.add("apps"); continue; }
      await rm(join(destino, "apps", id), { recursive: true, force: true });
      n -= deApp.get(id)?.n ?? 0; bytes -= deApp.get(id)?.bytes ?? 0;
      avisos.push(`la app «${id}» no vale y se queda fuera: ${porQue}`);
    }
    // an empty apps/ would set the world's apps aside and put nothing in their place
    if (!partes.has("apps")) await rm(join(destino, "apps"), { recursive: true, force: true });
    await forzarArbol(destino); // on disk before anyone swaps it in for the world that is there
    const motor = typeof m.motor === "string" ? m.motor : String((m.motor as { build?: unknown } | undefined)?.build ?? "");
    return { ficheros: n, bytes, esquema, motor, creado: String(m.creado ?? m.hecho ?? ""), partes: [...partes].sort(), avisos };
  } catch (e) {
    await rm(destino, { recursive: true, force: true });
    throw e;
  }
}
