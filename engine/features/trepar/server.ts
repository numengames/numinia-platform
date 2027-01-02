// trepar — server part (TRE1, sim 11). The simulation does the climbing (a face flagged `trepable`, the 1.5 m/s, the ceiling, the mantle).
// This part (1) keeps the switch: the state entry «mundo» says climbing is on (the simulation reads it), who may flip it is
// features/interruptor.ts, and it is written to `entorno/trepar.json` (`numinia-engine/trepar@1`: `{ activa }`); (2) lets an agent hold the
// climb button (`trepar`: the instance ORs it into that avatar's input; nothing a page says is trusted); (3) reads what the simulation
// did (`api.trepas()`, after the step) and tells whoever is within 30 m that someone started to climb (`trepa`) or reached the top (`corona`).
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { NO_PUEDE, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer, textoApagada } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { CLAVE, VER_M, trepar } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";

export type Opciones = { activa?: boolean };
export const FICHERO = "trepar.json", ESQUEMA = "numinia-engine/trepar@1";
const dm = (m: number) => Math.round(m * 10);
/** Ticks without climbing after which the next climb is a new «starts to climb» (a climb is announced once, not every tick). */
const PAUSA_TICKS = 10;

/** `entorno/trepar.json`: `{ activa?: boolean }`. No file = off (null). A file without `activa` is on; anything not an object is said and off. */
export function leerTrepar(crudo: unknown): { valor: Opciones; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor: { activa: false }, problemas: ["trepar.json debe ser un objeto { activa }"] };
  const o = crudo as Record<string, unknown>, problemas: string[] = [];
  if (o.activa !== undefined && typeof o.activa !== "boolean") problemas.push("activa: debe ser true o false");
  return { valor: { activa: o.activa !== false }, problemas };
}

const enMundo: WorldPart = {
  files: ["trepar.json"],
  load: (w) => {
    const leido = leerTrepar(w.read("trepar.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] trepar.json: ${pr}`);
    return crearTrepar(leido?.valor ?? null, w.io, w.language);
  },
};
export const crearTrepar = (opts: Opciones | null = null, io?: EntornoMundo, /** the world's language */ idioma?: string) => serverPart(trepar, (api: ServerApi) => {
  // without a folder to write, what the switch changed lives in the server's store, so it survives a restart
  const guardado = io?.escribir ? undefined : api.store.get("estado") as Opciones | undefined;
  let encendido = guardado?.activa ?? (opts !== null && opts.activa === true);
  const publicar = () => { if (encendido) api.state.set(CLAVE, { activa: true }); else if (api.state.get(CLAVE)) api.state.delete(CLAVE); };
  /** A refusal in the WORLD's language (omitted = Spanish, unknown = English). */
  const tx = (en: string, es: string): string => (idioma === undefined || idioma === "es" ? es : en);
  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: e }); };
  const ultima = new Map<number, number>(); // person -> last tick the simulation had them climbing
  api.on("encender", conDeshacer(api, "trepar", () => encendido, (e, m) => {
    if (!puedeInterruptor(api, e)) return rechazar(e, tx("Switching a piece of the world on or off is for whoever directs here (permission «Manage rituals», or the Director's staff) or whoever rules the world.", NO_PUEDE));
    const activa = m.activa === true;
    if (activa === encendido) return rechazar(e, activa ? tx("Climbing is already on.", "El trepar ya está encendido.") : tx("Climbing is already off.", "El trepar ya está apagado."));
    const fallo = guardarEnMundo(io, FICHERO, ESQUEMA, { activa }, api.log);
    if (fallo === "sin carpeta") api.store.set("estado", { activa });
    else if (fallo) return rechazar(e, tx(`${FICHERO} could not be saved (if it is not a JSON object, fix it by hand; details in the server log): it does not change.`, fallo));
    encendido = activa; publicar();
    if (!activa) {
      // An intent can be held away from any wall; recent climb events do not track those holds.
      for (const p of api.players()) api.trepar(p, false);
      ultima.clear();
    }
    api.log(`[trepar] ${api.who(e)?.nombre ?? `Persona ${e}`} ${activa ? "enciende" : "apaga"} el trepar`);
  }));
  vigilarPermiso(api);
  api.on("trepar", (e, m) => {
    const on = m.on === true;
    if (on && !encendido) return rechazar(e, textoApagada(idioma, "trepar"));
    if (!api.trepar(e, on)) rechazar(e, tx("You cannot climb right now.", "Ahora no puedes trepar."));
  });
  api.onTick((t) => {
    if (!encendido) return;
    for (const d of api.trepas()) {
      const antes = ultima.get(d.entity);
      ultima.set(d.entity, t);
      const dondeX = dm(d.x), dondeY = dm(d.y), dondeZ = dm(d.z);
      if (d.que === "corona") {
        api.emit("corona", { quien: d.entity, x: dondeX, y: dondeY, z: dondeZ }, { to: d.entity });
      } else if (antes === undefined || t - antes > PAUSA_TICKS) api.emit("trepa", { quien: d.entity, x: dondeX, y: dondeY, z: dondeZ }, { near: d.entity, radius: VER_M });
    }
    for (const [e, ult] of ultima) if (t - ult > PAUSA_TICKS) ultima.delete(e);
  });
  api.onLeave((e) => { ultima.delete(e); api.trepar(e, false); });
  publicar();
  if (encendido) api.log("trepar: el trepar está encendido");
}, enMundo);

export default crearTrepar();
