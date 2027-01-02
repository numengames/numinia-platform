// espacio-base — server part (H2, H8). Stores and sends what the world's espacio-base.json says, already validated (esquema.ts, read by
// features/mundo.ts `conMundo`); every page draws the same mesh from it and the instance builds the same collision mesh. A world without
// the file publishes nothing (the page draws exactly what it drew before).
//
// Interruptor (H8, R-1, «el fichero manda», the same pattern as naturaleza's `encender`): the intent `encender` — only for whoever may build
// (`api.puede "construir"`). The server re-reads espacio-base.json, changes ONLY `activa` (every other key kept; no file = it creates
// `{ schema, activa, semilla }` with the default seed), validates it, writes it atomically and updates the state: every page draws or tears
// down the mesh live and the instance rebuilds the collision. `restaurar` (H8): the file goes back to `{ schema, activa: true, semilla: default }`
// (nothing of the old one is kept). What a restore also removes (objects, elements) belongs to those pieces: the page asks each (apps/plaza/entorno.ts).
import { serverPart } from "../../packages/feature/src/index.ts";
import { espacioBase, MUNDO } from "./feature.ts";
import { leerEspacioBase, ESQUEMA, DEFECTOS } from "./esquema.ts";
import type { EspacioBaseMundo } from "./esquema.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { textoEspacio } from "./textos.ts";

export const FICHERO = "espacio-base.json";
/** How the server touches the world's folder (features/mundo.ts passes them; none = no folder: the switch changes only this run). */
export type OpcionesEspacioBase = {
  leer?: (fichero: string) => unknown;
  /** `nuevo`: the file did not exist, create it only if it still does not (a broken file that `leer` could not parse is never overwritten). */
  escribir?: (fichero: string, datos: unknown, o?: { nuevo?: boolean }) => void;
};

/** What a new world's file says: on, with the default seed. */
export const ficheroNuevo = (activa = true): Record<string, unknown> => ({ schema: ESQUEMA, activa, semilla: DEFECTOS.semilla });

/** The file after the switch: the world's own keys verbatim with `activa` changed (an existing seed is never replaced); no file = the smallest one. null = not an object. Pure. */
export function conActiva(crudo: unknown, activa: boolean): Record<string, unknown> | null {
  if (crudo === undefined) return ficheroNuevo(activa);
  if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) return null;
  return { ...(crudo as Record<string, unknown>), activa };
}

const cortar = (t: string, n = 150) => (new TextEncoder().encode(t).length <= n ? t : `${t.slice(0, n - 1)}…`);

const enMundo: WorldPart = {
  files: ["espacio-base.json"],
  load: (w) => {
    // espacio-base.json (numinia-engine/espacio-base@1, H2): a wrong file is not used (every issue logged)
    const crudo = w.read("espacio-base.json"), leido = crudo === undefined ? null : leerEspacioBase(crudo);
    if (leido && !leido.ok) w.log(`[mundo] espacio-base.json no se usa (suelo plano): ${leido.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
    const base = leido?.ok ? leido.value : null;
    return base || w.io.escribir ? crearEspacioBase(base, w.io, w.language) : undefined;
  },
};
/** `idioma`: the world's; omitted = Spanish. */
export const crearEspacioBase = (mundo: EspacioBaseMundo | null = null, opts: OpcionesEspacioBase = {}, idioma = "es") => serverPart(espacioBase, (api) => {
  if (mundo) {
    api.state.set(MUNDO, { activa: mundo.activa, semilla: mundo.semilla }); // `objeto` is not state: features/objetos plants it once (H5)
    api.log(`espacio base: ${mundo.activa ? "encendido" : "apagado"} (semilla ${mundo.semilla})`);
  }
  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo) }, { to: e }); return false; };
  const tx = (clave: Parameters<typeof textoEspacio>[1], vars?: Record<string, string | number>) => textoEspacio(idioma, clave, vars);
  /** Would `queda` switch it: against what the world shows, or against what the folder's file says (someone may have edited it). */
  const conmuta = (queda: boolean): boolean => {
    if (queda !== ((api.state.get(MUNDO) as { activa?: boolean } | undefined)?.activa === true)) return true;
    let crudo: unknown;
    try { crudo = opts.leer?.(FICHERO); } catch { return false; } // unreadable file: only what the world shows counts
    return crudo !== undefined && ((crudo as { activa?: unknown } | null)?.activa !== false) !== queda;
  };
  // The sky, background and fog are the world's: an AI switches the base space on or off only with the owner's yes («construir-ajeno»), as with `entorno`.
  const puedeDejar = (e: number, queda: boolean) => api.who(e)?.id.startsWith("ia-") !== true || api.puede(e, "construir-ajeno") || !conmuta(queda) || rechazar(e, tx("ajeno"));
  /** Write `nuevo` (already validated) and publish it; false = refused (the builder was told). */
  const guardar = (e: number, nuevo: Record<string, unknown>, existia: boolean, verbo: string): boolean => {
    const r = leerEspacioBase(nuevo);
    if (!r.ok) return rechazar(e, tx("errores", { ruta: r.issues[0].path }));
    if (!puedeDejar(e, r.value.activa)) return false;
    if (api.emit("suelo", { quien: e, valor: JSON.stringify({ activa: r.value.activa, semilla: r.value.semilla }) }, "server") > 0) return rechazar(e, tx("mueve"));
    if (opts.escribir) {
      try { opts.escribir(FICHERO, nuevo, { nuevo: !existia }); }
      catch (err) { api.log(`no pude escribir ${FICHERO}: ${(err as Error).message}`); return rechazar(e, tx("no_guarda", { codigo: (err as NodeJS.ErrnoException).code ?? "error" })); }
    } else api.log("sin carpeta del mundo donde escribir: el cambio vale hasta que el servidor se reinicie");
    api.state.set(MUNDO, { activa: r.value.activa, semilla: r.value.semilla });
    api.emit("cambiado", { estado: r.value.activa ? "encendido" : "apagado" }, "all");
    api.log(`${verbo} la entidad ${e} desde el mundo → espacio base ${r.value.activa ? "encendido" : "apagado"} (semilla ${r.value.semilla})`);
    return true;
  };

  api.on("encender", (e, m) => {
    if (!api.puede(e, "construir")) return rechazar(e, tx("cerrado"));
    const activa = m.activa === true;
    if (opts.leer) {
      const crudo = opts.leer(FICHERO), nuevo = conActiva(crudo, activa);
      if (!nuevo) return rechazar(e, tx("no_objeto"));
      return guardar(e, nuevo, crudo !== undefined, activa ? "lo enciende" : "lo apaga");
    }
    const ahora = api.state.get(MUNDO) as { semilla?: number } | undefined;
    return guardar(e, { ...ficheroNuevo(activa), semilla: ahora?.semilla ?? DEFECTOS.semilla }, true, activa ? "lo enciende" : "lo apaga");
  });

  api.on("semilla", (e, m) => {
    if (!api.puede(e, "construir")) return rechazar(e, tx("cerrado_semilla"));
    const semilla = Number(m.semilla);
    if (!Number.isInteger(semilla) || semilla < 0 || semilla > 2147483647) return rechazar(e, tx("semilla"));
    if (opts.leer) {
      const crudo = opts.leer(FICHERO);
      if (crudo !== undefined && (typeof crudo !== "object" || crudo === null || Array.isArray(crudo))) return rechazar(e, tx("no_objeto_panel"));
      return guardar(e, { ...(crudo as Record<string, unknown> ?? ficheroNuevo()), semilla }, crudo !== undefined, "le cambia la semilla");
    }
    const ahora = api.state.get(MUNDO) as { activa?: boolean } | undefined;
    return guardar(e, { ...ficheroNuevo(ahora?.activa !== false), semilla }, true, "le cambia la semilla");
  });

  api.on("restaurar", (e) => {
    if (!api.puede(e, "construir")) return rechazar(e, tx("cerrado_restaurar"));
    let existia = true;
    if (opts.leer) { try { existia = opts.leer(FICHERO) !== undefined; } catch { existia = true; } }
    return guardar(e, ficheroNuevo(true), existia, "lo restaura");
  });
}, enMundo);

export default crearEspacioBase();
