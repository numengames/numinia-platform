// voltereta — server part (DSH1). The roll is a push the server gives (`ordenar({ empujar })`: the simulation's own push decays by itself, slides along
// walls and stops at them, so no new rule of the simulation and no new format). This part (1) keeps the switch: the state entry «mundo» says the
// roll is on, who may flip it is features/interruptor.ts, and it is written to `entorno/voltereta.json` (`numinia-engine/voltereta@1`: `{ activa }`);
// (2) turns the `voltereta` intent into the push, refusing with the reason what is plainly impossible now (off, in the air, seated, recharging, no
// direction, reading the norms); (3) tells whoever is within 40 m (`rueda`) so their pages play the roll clip. The page says only the heading.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { NO_PUEDE, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { CLAVE, ENFRIAMIENTO_S, VER_M, voltereta } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";

export type Opciones = { activa?: boolean };
export const FICHERO = "voltereta.json", ESQUEMA = "numinia-engine/voltereta@1";
const TICK_HZ = 20;
export const ENFRIAMIENTO_TICKS = Math.round(ENFRIAMIENTO_S * TICK_HZ);
/** Metres per second of the push: the simulation's push decays 1/8 per tick, so it carries the body ≈ 3 m (3.0 m at 7.5, measured by test/voltereta.test.ts). */
export const EMPUJE_M_S = 7.5;
export const MOTIVOS = {
  apagada: "La voltereta está apagada en este mundo (quien dirige la enciende en Funcionalidades).",
  recarga: "Aún no: la voltereta se recarga.",
  aire: "Estás en el aire: aterriza para dar la voltereta.",
  sentado: "Levántate para dar la voltereta.",
  sin: "Sin dirección no hay voltereta: mueve la palanca o una tecla de andar.",
  ahora: "Ahora no puedes dar una voltereta.",
} as const;

/** `entorno/voltereta.json`: `{ activa?: boolean }`. No file = off (null). A file without `activa` is on; anything not an object is said and off. */
export function leerVoltereta(crudo: unknown): { valor: Opciones; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor: { activa: false }, problemas: ["voltereta.json debe ser un objeto { activa }"] };
  const o = crudo as Record<string, unknown>, problemas: string[] = [];
  if (o.activa !== undefined && typeof o.activa !== "boolean") problemas.push("activa: debe ser true o false");
  return { valor: { activa: o.activa !== false }, problemas };
}

const enMundo: WorldPart = {
  files: ["voltereta.json"],
  load: (w) => {
    const leido = leerVoltereta(w.read("voltereta.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] voltereta.json: ${pr}`);
    return crearVoltereta(leido?.valor ?? null, w.io);
  },
};
export const crearVoltereta = (opts: Opciones | null = null, io?: EntornoMundo) => serverPart(voltereta, (api: ServerApi) => {
  // without a folder to write, what the switch changed lives in the server's store, so it survives a restart
  const guardado = io?.escribir ? undefined : api.store.get("estado") as Opciones | undefined;
  let encendido = guardado?.activa ?? (opts !== null && opts.activa === true);
  const publicar = () => { if (encendido) api.state.set(CLAVE, { activa: true }); else if (api.state.get(CLAVE)) api.state.delete(CLAVE); };
  const no = (e: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: e }); };
  const listoEn = new Map<number, number>(); // tick from which the person may roll again
  api.on("encender", conDeshacer(api, "voltereta", () => encendido, (e, m) => {
    if (!puedeInterruptor(api, e)) return no(e, NO_PUEDE);
    const activa = m.activa === true;
    if (activa === encendido) return no(e, activa ? "La voltereta ya está encendida." : "La voltereta ya está apagada.");
    const fallo = guardarEnMundo(io, FICHERO, ESQUEMA, { activa }, api.log);
    if (fallo === "sin carpeta") api.store.set("estado", { activa });
    else if (fallo) return no(e, fallo);
    encendido = activa; publicar();
    api.log(`[voltereta] ${api.who(e)?.nombre ?? `Persona ${e}`} ${activa ? "enciende" : "apaga"} la voltereta`);
  }, no));
  vigilarPermiso(api);
  api.on("voltereta", (e, m) => {
    if (!encendido) return no(e, MOTIVOS.apagada);
    const dx = Number(m.dx), dz = Number(m.dz), largo = Math.hypot(dx, dz);
    if (!(largo > 0)) return no(e, MOTIVOS.sin);
    const t = api.tick();
    if (t < (listoEn.get(e) ?? 0)) return no(e, MOTIVOS.recarga);
    if (api.sentado(e)) return no(e, MOTIVOS.sentado);
    if (!api.enSuelo(e)) return no(e, MOTIVOS.aire);
    if (!api.ordenar(e, { empujar: { vx: (dx / largo) * EMPUJE_M_S, vy: 0, vz: (dz / largo) * EMPUJE_M_S } })) return no(e, MOTIVOS.ahora);
    listoEn.set(e, t + ENFRIAMIENTO_TICKS);
    api.emit("rueda", { quien: e, dx: Math.round((dx / largo) * 127), dz: Math.round((dz / largo) * 127) }, { near: e, radius: VER_M });
  });
  api.onLeave((e) => { listoEn.delete(e); });
  publicar();
  if (encendido) api.log("voltereta: la voltereta está encendida");
}, enMundo);

export default crearVoltereta();
