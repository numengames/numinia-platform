import type { ServerApi } from "../../packages/feature/src/index.ts";
import { MS_POR_TIC, TICK_HZ } from "../reloj-pista.ts";
import { archivoVideo } from "./fuentes-video.ts";
export const LISTAS = "listas-video.json";
export const LISTAS_MAX = 16;
export type Reloj = { id: string; sonando: boolean; desde: number; ms: number; archivo?: string };
type Pista = { archivo: string; duracion: number };
export type Programa = { id: string; pistas: Pista[]; bucle: boolean; inicio?: string };
type Lista = { id: string; pistas: Pista[]; bucle: boolean; inicio?: number; indice: number; pendiente: boolean };
// Date.parse alone silently rolls impossible days into the following month.
function validUTC(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value.slice(0, 10);
}
export function leerListas(raw: unknown, log: (msg: string, path: string) => void, activo?: ServerApi["activo"]): Programa[] | undefined {
  const listas = new Map<string,Programa>();
  const fallo = (ruta: string) => {
    log(`${LISTAS}${ruta}: check the local file, UTC start and duration (docs/extender/listas-video.md)`, ruta);
    return undefined;
  };
  if (!Array.isArray(raw) || raw.length > LISTAS_MAX) return fallo("");
  for (const [i,c] of raw.entries()) {
    const row = `[${i}]`;
    if (!c || typeof c.id !== "string" || !/^[a-z0-9_-]{1,16}$/.test(c.id) || listas.has(c.id)) return fallo(`${row}.id`);
    if (!Array.isArray(c.pistas) || !c.pistas.length || c.pistas.length > 32) return fallo(`${row}.pistas`);
    for (const [j, p] of c.pistas.entries()) {
      const path = `${row}.pistas[${j}]`;
      if (!p || typeof p.archivo !== "string" || !/^[a-f0-9]{64}\.(mp4|webm)$/.test(p.archivo) ||
          (activo && !activo(p.archivo.slice(0,64),p.archivo.slice(65)))) return fallo(`${path}.archivo`);
      if (!Number.isSafeInteger(p.duracion) || p.duracion < 1000 || p.duracion > 86400000) return fallo(`${path}.duracion`);
    }
    if (c.inicio !== undefined && !validUTC(c.inicio)) return fallo(`${row}.inicio`);
    if (c.bucle !== undefined && typeof c.bucle !== "boolean") return fallo(`${row}.bucle`);
    const pistas = c.pistas.map(({ archivo, duracion }: Pista) => ({ archivo, duracion }));
    listas.set(c.id, { id:c.id, pistas, bucle:c.bucle === true, ...(c.inicio ? { inicio:new Date(c.inicio).toISOString() } : {}) });
  }
  return [...listas.values()];
}
export function conectarListas(raw: unknown, api: ServerApi, relojes: Map<string,Reloj>, avisar: (r: Reloj) => void, deConjuntos: readonly Programa[] = []) {
  const delMundo = raw === undefined ? undefined : leerListas(raw, msg => api.log(msg), (hash, ext) => api.activo(hash, ext));
  if (!delMundo && !deConjuntos.length) return;
  // A world playlist for the same source wins over the one its set brought.
  const programas = [...deConjuntos, ...(delMundo ?? [])];
  const listas = new Map<string,Lista>();
  for (const c of programas) listas.set(c.id, { ...c, indice:0, pendiente:true, inicio:c.inicio ? Date.parse(c.inicio) : undefined });
  function actualizar(l: Lista, t: number, notify = true) {
    const r = relojes.get(l.id);
    let ms = 0;
    if (l.pendiente) {
      if (r && l.inicio !== undefined && Date.now() < l.inicio) return;
      const o = api.state.get(l.id);
      if (!archivoVideo(o) || o.fuenteVideo || !api.state.keys().some(k => api.state.get(k)?.fuenteVideo === l.id)) return;
      ms = l.inicio === undefined ? 0 : Date.now() - l.inicio;
      l.pendiente = ms < 0;
    } else {
      if (!r?.sonando) return;
      ms = r.ms + (t-r.desde)*MS_POR_TIC;
      if (ms < l.pistas[l.indice].duracion) return;
    }
    const nuevo = resolveTrack(l, t, ms, !l.pendiente);
    relojes.set(l.id,nuevo); if (notify) avisar(nuevo);
    return nuevo;
  }
  // Both ticks and commands measure from the start of the current track. Resolve
  // overflow before sending any anchor, even when no further tick will advance it.
  function resolveTrack(l: Lista, t: number, ms: number, sonando: boolean): Reloj {
    ms = Math.max(0,ms);
    if (l.bucle) ms %= l.pistas.reduce((n,p) => n+p.duracion,0);
    while (ms >= l.pistas[l.indice].duracion) {
      if (!l.bucle && l.indice === l.pistas.length-1) { sonando=false; ms=0; break; }
      ms -= l.pistas[l.indice].duracion;
      l.indice = (l.indice+1)%l.pistas.length;
    }
    const archivo = l.pistas[l.indice].archivo;
    return { id:l.id, desde:t, ms, sonando, archivo };
  }
  if (listas.size) api.onTick(t => {
    for (const l of listas.values()) if (!l.pendiente || t%TICK_HZ === 0) actualizar(l,t);
  });
  return {
    // The command publishes the final clock, never an intermediate UTC anchor.
    antesDeOrden(id: string, tick: number) {
      const l = listas.get(id);
      return l ? actualizar(l, tick, false) : undefined;
    },
    manual(clock: Reloj): Reloj {
      const list = listas.get(clock.id);
      if (!list || !clock.archivo) return clock;
      list.pendiente = false;
      return resolveTrack(list, clock.desde, clock.ms, clock.sonando);
    },
    olvidar(id: string) { listas.delete(id); }, limpiar() { listas.clear(); },
  };
}
