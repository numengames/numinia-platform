// One person's data in this world, all of it in one place: what the pieces keep (store.personas, feature/personas.ts), where
// they last stood and what they uploaded. roles-mundo.ts decides WHO may ask and when; this file only gathers and erases.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Instance } from "../../instance/src/index.ts";
import type { Subidas } from "./subidas.ts";
import type { FileStorage } from "./datos.ts";

export const DATOS_PERSONA = "numinia-engine/datos-persona@1";
export type DatosDePersona = { formato: typeof DATOS_PERSONA; persona: string; cuando: string; piezas: Record<string, Record<string, unknown>>; sitio?: { x: number; y: number; z: number }; subidas: Record<string, unknown>[] };
export type Personas = {
  reunir(id: string): Promise<DatosDePersona>;
  /** Erase in memory and on disk. Rejects if something could not be written: the caller keeps its mark and tries again. */
  olvidar(id: string): Promise<void>;
  /** Everything waiting is on disk now, or it rejects. */
  guardar(): Promise<void>;
  /** Files under datos/ that still name them (a copy set aside, a piece this world no longer runs). */
  quedan(id: string): Promise<string[]>;
};

export function crearPersonas(o: { inst: Pick<Instance, "features" | "sitioDe" | "olvidarSitio">; subidas: Pick<Subidas, "dePersona" | "olvidarPersona">; datos: FileStorage | null; ahora?: () => number }): Personas {
  const guardar = async () => {
    if (!o.datos) return;
    await o.datos.flush(); await o.datos.flush(); // the second takes what came in while the first was writing
    const s = o.datos.salud();
    if (!s.ok) throw new Error("datos/ does not take writes now");
  };
  return {
    guardar,
    async reunir(id) {
      const sitio = o.inst.sitioDe(id);
      return { formato: DATOS_PERSONA, persona: id, cuando: new Date((o.ahora ?? Date.now)()).toISOString(), piezas: o.inst.features.reunirPersona(id), ...(sitio ? { sitio } : {}), subidas: await o.subidas.dePersona(id) };
    },
    async olvidar(id) {
      const fallan = o.inst.features.olvidarPersona(id);
      o.inst.olvidarSitio(id);
      await o.subidas.olvidarPersona(id);
      await guardar();
      if (fallan.length) throw new Error(`these pieces failed to erase: ${fallan.join(", ")}`);
    },
    async quedan(id) {
      if (!o.datos) return [];
      const dir = o.datos.dir, out: string[] = [];
      for (const f of await readdir(dir, { recursive: true, withFileTypes: true })) {
        if (!f.isFile() || !/\.(json|jsonl|tmp)$|\.roto-\d+$/.test(f.name)) continue;
        const ruta = join(f.parentPath, f.name);
        if ((await readFile(ruta, "utf8").catch(() => "")).includes(id)) out.push(ruta.slice(dir.length + 1));
      }
      return out;
    },
  };
}
