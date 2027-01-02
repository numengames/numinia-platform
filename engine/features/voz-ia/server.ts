// voz-ia — server part (VOZ1). Keeps ONE switch: is the AIs' spoken voice on in this world. Only the state entry «voz» says it (present =
// on); a world with the switch off publishes nothing and does nothing. The server decides who may flip it (features/interruptor.ts) and
// writes `entorno/voz-ia.json` (`numinia-engine/voz-ia@1`: `{ activa }`). It never sees what is spoken: that is the page's.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { NO_PUEDE, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { CLAVE, vozIa } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";

export type Opciones = { activa?: boolean };
export const FICHERO = "voz-ia.json", ESQUEMA = "numinia-engine/voz-ia@1";

/** `entorno/voz-ia.json`: `{ activa?: boolean }`. No file = off (null). A file without `activa` is on; anything not an object is said and off. */
export function leerVozIa(crudo: unknown): { valor: Opciones; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor: { activa: false }, problemas: ["voz-ia.json debe ser un objeto { activa }"] };
  const o = crudo as Record<string, unknown>, problemas: string[] = [];
  if (o.activa !== undefined && typeof o.activa !== "boolean") problemas.push("activa: debe ser true o false");
  return { valor: { activa: o.activa !== false }, problemas };
}

const enMundo: WorldPart = {
  files: ["voz-ia.json"],
  load: (w) => {
    const leido = leerVozIa(w.read("voz-ia.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] voz-ia.json: ${pr}`);
    return crearVozIa(leido?.valor ?? null, w.io);
  },
};
export const crearVozIa = (opts: Opciones | null = null, io?: EntornoMundo) => serverPart(vozIa, (api: ServerApi) => {
  // without a folder to write, what the switch changed lives in the server's store, so it survives a restart
  const guardado = io?.escribir ? undefined : api.store.get("estado") as Opciones | undefined;
  let encendido = guardado?.activa ?? (opts !== null && opts.activa === true);
  const publicar = () => { if (encendido) api.state.set(CLAVE, { activa: true }); else if (api.state.get(CLAVE)) api.state.delete(CLAVE); };
  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: e }); };
  api.on("encender", conDeshacer(api, "voz-ia", () => encendido, (e, m) => {
    if (!puedeInterruptor(api, e)) return rechazar(e, NO_PUEDE);
    const activa = m.activa === true;
    if (activa === encendido) return rechazar(e, activa ? "La voz de las IA ya está encendida." : "La voz de las IA ya está apagada.");
    const fallo = guardarEnMundo(io, FICHERO, ESQUEMA, { activa }, api.log);
    if (fallo === "sin carpeta") api.store.set("estado", { activa });
    else if (fallo) return rechazar(e, fallo);
    encendido = activa; publicar();
    api.log(`[voz-ia] ${api.who(e)?.nombre ?? `Persona ${e}`} ${activa ? "enciende" : "apaga"} la voz de las IA`);
  }));
  vigilarPermiso(api);
  publicar();
  if (encendido) api.log("voz-ia: la voz de las IA está encendida");
}, enMundo);

export default crearVozIa();
