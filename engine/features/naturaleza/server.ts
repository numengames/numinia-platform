// naturaleza — server part (N4). The server stores and sends what the world's naturaleza.json says, already validated
// (esquema.ts, read by features/mundo.ts `conMundo`); every page builds the same landscape from it. Nothing in the simulation.
// A world without the file publishes nothing (the page draws exactly what it drew before).
//
// Interruptor (R-1, «el fichero manda»): the intent `encender` — only for whoever may build in this world (`api.puede
// "construir"`, the same permission as the builder, the environment and the cable; never a role of its own). The server
// re-reads the world's naturaleza.json, changes ONLY `activa` (every other key kept verbatim; no file = it creates
// `{ schema, activa }`), validates the result like at start, writes it atomically (tmp + rename) and then updates the state:
// every page builds or tears down the nature live, and the instance rebuilds the terrain's collision (N5) from the same state.
import { serverPart } from "../../packages/feature/src/index.ts";
import { naturaleza, MUNDO } from "./feature.ts";
import { leerNaturaleza, ESQUEMA, DEFECTOS } from "./esquema.ts";
import type { NaturalezaMundo } from "./esquema.ts";
import type { TablaFauna } from "../../packages/relieve/src/fauna.ts";
import { FAUNA_CASA } from "./fauna-casa.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { leerEspacioBase } from "../espaciobase/esquema.ts";
import { validarTabla } from "../../packages/relieve/src/fauna.ts";

export { estanqueHeredado } from "../estanque-heredado.ts";

export const FICHERO = "naturaleza.json";
/** How the server touches the world's folder (features/mundo.ts passes them; none = no folder: the switch changes only this run). */
export type OpcionesNaturaleza = {
  leer?: (fichero: string) => unknown;
  /** `nuevo`: the file did not exist, create it only if it still does not (a broken file that `leer` could not parse is never overwritten). */
  escribir?: (fichero: string, datos: unknown, o?: { nuevo?: boolean }) => void;
};

/** The file after the switch: the world's own keys verbatim with `activa` changed; no file = the smallest one. null = not an object. Pure. */
export function conActiva(crudo: unknown, activa: boolean): Record<string, unknown> | null {
  if (crudo === undefined) return { schema: ESQUEMA, activa };
  if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) return null;
  return { ...(crudo as Record<string, unknown>), activa };
}

const cortar = (t: string, n = 150) => (new TextEncoder().encode(t).length <= n ? t : `${t.slice(0, n - 1)}…`);

// B1 («la base manda»): the espacio base is the ground of everything; the nature is paint over its relief. The state carries `base` (the base's seed,
// -1 = no base) so every page and the sim know which height to follow. It is NOT in naturaleza.json: this part reads the espacio base's shared state
// (`api.estadoDe`, read-only) when it publishes and again every tick, republishing only when the seed changed — so a hot switch of the base (its `encender`,
// `semilla`, `restaurar`) is followed without the base feature knowing about the nature.
const baseDe = (e: { get(key: string): Record<string, unknown> | undefined }): number => {
  const b = e.get("mundo");
  return b && b.activa !== false && typeof b.semilla === "number" ? b.semilla : -1;
};

/** The refusal of the owner's setting about AIs, in the world's language (`rechazado.motivo`: 160 bytes at most). */
const AJENO = {
  es: "La naturaleza es del mundo: para encenderla o apagarla, una IA necesita permiso del dueño del mundo (/ia-ajeno sí).",
  en: "Nature belongs to the world: to switch it on or off, an AI needs the world owner's yes (/ia-ajeno sí).",
};

const enMundo: WorldPart = {
  files: ["naturaleza.json", "fauna.json", "espacio-base.json"],
  load: (w) => {
    // naturaleza.json (numinia-engine/naturaleza@1) and fauna.json (numinia-engine/fauna@1: the world's own animals instead of the house
    // table); a wrong file is not used (every issue logged). B1: with the espacio base on too, both stay: its mesh is the ground.
    const crudoFauna = w.read("fauna.json"), leidaFauna = crudoFauna === undefined ? null : validarTabla(crudoFauna);
    if (leidaFauna && !leidaFauna.ok) w.log(`[mundo] fauna.json no se usa (uso la tabla de la casa): ${leidaFauna.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
    const fauna = leidaFauna?.ok ? leidaFauna.value : undefined;
    const crudo = w.read("naturaleza.json"), leido = crudo === undefined ? null : leerNaturaleza(crudo, (fauna ?? FAUNA_CASA).especies.map((e) => e.id));
    if (leido && !leido.ok) w.log(`[mundo] naturaleza.json no se usa (suelo plano): ${leido.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
    const naturaleza_ = leido?.ok ? leido.value : null;
    const crudoBase = w.read("espacio-base.json"), base = crudoBase === undefined ? null : leerEspacioBase(crudoBase);
    if (base?.ok && base.value.activa && naturaleza_?.activa) w.log("[mundo] espacio base y naturaleza encendidos: la naturaleza se dibuja sobre el relieve de la base");
    return naturaleza_ || w.io.escribir ? crearNaturaleza(naturaleza_, fauna, w.io, w.language) : w.language !== undefined && w.language !== "es" ? crearNaturaleza(null, undefined, {}, w.language) : undefined;
  },
};
/** `idioma`: the world's; omitted = Spanish. */
export const crearNaturaleza = (mundo: NaturalezaMundo | null = null, fauna?: TablaFauna, opts: OpcionesNaturaleza = {}, idioma = "es") => serverPart(naturaleza, (api) => {
  const tx = (es: string, en: string): string => (idioma === "es" ? es : en);
  const baseAhora = () => baseDe(api.estadoDe("espacio-base"));
  const estanqueTxt = (m: NaturalezaMundo) => !m.estanque ? "sin estanque" : (m.base ?? -1) >= 0 ? "estanque: sobre el espacio base no se talla cuenca; pon un elemento de agua (elementos → poner agua)" : "con estanque";
  const decir = (m: NaturalezaMundo, fauna?: TablaFauna) => `naturaleza: ${m.activa ? "encendida" : "apagada"} (semilla ${m.semilla}, ${m.tamano} m, plaza ${m.plaza} m, árboles ${m.arboles}, hierba ${m.hierba}, ${estanqueTxt(m)}, paleta ${m.paleta}, fauna ${m.fauna ? `${(fauna ?? FAUNA_CASA).especies.length} especies${fauna ? " del mundo" : ""}, densidad ${m.faunaDensidad}${m.faunaEspecies ? `, solo ${m.faunaEspecies}` : ""}` : "apagada"})`;
  if (mundo) {
    api.state.set(MUNDO, { ...mundo, base: baseAhora() });
    api.log(decir({ ...mundo, base: baseAhora() }, fauna));
  }
  api.onTick(() => { // B1: follow the espacio base's hot changes
    const ahora = api.state.get(MUNDO) as NaturalezaMundo | undefined, b = baseAhora();
    if (ahora && (ahora.base ?? -1) !== b) api.state.set(MUNDO, { ...ahora, base: b });
  });
  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo) }, { to: e }); return false; };
  const ids = (fauna ?? FAUNA_CASA).especies.map((x) => x.id);
  /** Would `queda` switch it: against what the world shows, or against what the folder's file says (someone may have edited it). */
  const conmuta = (queda: boolean): boolean => {
    if (queda !== ((api.state.get(MUNDO) as { activa?: boolean } | undefined)?.activa === true)) return true;
    let crudo: unknown;
    try { crudo = opts.leer?.(FICHERO); } catch { return false; } // unreadable file: only what the world shows counts
    return crudo !== undefined && ((crudo as { activa?: unknown } | null)?.activa !== false) !== queda;
  };
  // Nature puts its own sky and fog, which are the world's: an AI switches it on or off only with the owner's yes («construir-ajeno»), as with `entorno`.
  const puedeDejar = (e: number, queda: boolean) => api.who(e)?.id.startsWith("ia-") !== true || api.puede(e, "construir-ajeno") || !conmuta(queda) || rechazar(e, AJENO[idioma === "es" ? "es" : "en"]);

  api.on("encender", (e, m) => {
    if (!api.puede(e, "construir")) return rechazar(e, tx("No puedes encender ni apagar la naturaleza: es cosa de quien tiene permiso de construir en este mundo.", "You cannot switch nature on or off: that is for whoever may build in this world."));
    const activa = m.activa === true;
    let valor: NaturalezaMundo;
    const mueveAjeno = (v: NaturalezaMundo) => api.emit("suelo", { quien: e, valor: JSON.stringify({ activa: v.activa, semilla: v.semilla, tamano: v.tamano, plaza: v.plaza, estanque: v.estanque, soloFauna: v.soloFauna }) }, "server") > 0;
    if (opts.leer) {
      const crudo = opts.leer(FICHERO), nuevo = conActiva(crudo, activa);
      if (!nuevo) return rechazar(e, tx("naturaleza.json no es un objeto JSON: arréglalo a mano antes de usar el interruptor.", "naturaleza.json is not a JSON object: fix it by hand before using the switch."));
      const r = leerNaturaleza(nuevo, ids);
      if (!r.ok) return rechazar(e, tx(`naturaleza.json tiene errores (${r.issues[0].path}): arréglalo a mano; el interruptor no lo toca.`, `naturaleza.json has errors (${r.issues[0].path}): fix it by hand; the switch does not touch it.`));
      valor = r.value;
      if (!puedeDejar(e, activa)) return false;
      if (mueveAjeno(valor)) return rechazar(e, tx("Ese cambio del suelo movería cosas de otro: no se hace. Pide al dueño del mundo /ia-ajeno sí.", "That ground change would move things that are not yours: not done. Ask the world owner for /ia-ajeno sí."));
      if (opts.escribir) {
        try { opts.escribir(FICHERO, nuevo, { nuevo: crudo === undefined }); }
        catch (err) { api.log(`no pude escribir ${FICHERO}: ${(err as Error).message}`); return rechazar(e, tx(`No he podido guardar naturaleza.json (${(err as NodeJS.ErrnoException).code ?? "error"}; más en el registro del servidor): la naturaleza no cambia.`, `I could not save naturaleza.json (${(err as NodeJS.ErrnoException).code ?? "error"}; more in the server log): nature does not change.`)); }
      } else api.log(`sin carpeta del mundo donde escribir: el cambio vale hasta que el servidor se reinicie`);
    } else {
      const ahora = api.state.get(MUNDO) as NaturalezaMundo | undefined;
      valor = { ...(ahora ?? mundo ?? DEFECTOS), activa };
      if (!puedeDejar(e, activa)) return false;
      if (mueveAjeno(valor)) return rechazar(e, tx("Ese cambio del suelo movería cosas de otro: no se hace. Pide al dueño del mundo /ia-ajeno sí.", "That ground change would move things that are not yours: not done. Ask the world owner for /ia-ajeno sí."));
      api.log(`sin carpeta del mundo donde escribir: el cambio vale hasta que el servidor se reinicie`);
    }
    api.state.set(MUNDO, { ...valor, base: baseAhora() }); // B1: the switch keeps the base seed
    api.emit("cambiado", { estado: activa ? "encendida" : "apagada" }, "all");
    api.log(`la ${activa ? "enciende" : "apaga"} la entidad ${e} desde el mundo → ${decir({ ...valor, base: baseAhora() }, fauna)}`);
    return undefined;
  });
}, enMundo);

export default crearNaturaleza();
