// mundo (H4): read a world's data files from its folder (MUNDO_DIR), for the composition root to hand to the features
// (features/mundo.ts). A missing file is not an error (the house default is used); a broken one is logged and skipped.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { explicarJson } from "../../core/src/index.ts";
import { crearCarpetaSync, escribirDuraderoSync } from "../../agent/src/duradero-sync.ts";

export const leerMundo = (dir: string, log: (l: string) => void = console.log) => (fichero: string): unknown => {
  const ruta = join(dir, fichero);
  if (!existsSync(ruta)) return undefined;
  let texto: string | null = null;
  try { texto = readFileSync(ruta, "utf8"); return JSON.parse(texto); }
  catch (e) { log(`[mundo] ${ruta} no es JSON válido (${texto === null ? (e as Error).message : explicarJson(texto, e)}): uso el de la casa`); return undefined; }
};

/** D-041 historias 5-6: reescribe un fichero del mundo mientras la instancia corre (editar_receptores del cable).
 * Escribe en un fichero temporal, lo fuerza a disco y lo renombra encima (rename es atómico en el mismo disco): nunca
 * deja el fichero a medias ni tras un corte de luz. Quien llama decide cuándo (un cambio aceptado) y registra si falla. */
export const escribirMundo = (dir: string, log: (l: string) => void = console.log) => (fichero: string, datos: unknown, o: { nuevo?: boolean } = {}): void => {
  const ruta = join(dir, fichero), tmp = `${ruta}.tmp${process.pid}`;
  try {
    // a world that never had an entorno/ folder (its zip brought none; `sembrar` makes only the root) gets it now:
    // without it the first in-world switch failed with ENOENT on alchemiststower (2026-10-19)
    crearCarpetaSync(dir, 0o755);
    // Interruptor «Naturaleza»: `nuevo` = the caller saw no file. It fails if one appeared (or was there but broken, so
    // `leerMundo` said undefined): a world's hand-written file is never overwritten by a fresh one. Still atomic.
    escribirDuraderoSync(tmp, ruta, JSON.stringify(datos, null, 2) + "\n", { nuevo: o.nuevo });
  } catch (e) { log(`[mundo] no pude escribir ${ruta}: ${(e as Error).message}`); throw e; }
};
