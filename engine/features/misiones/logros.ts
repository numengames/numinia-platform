import { ACCIONES_JUEGO, ACCIONES_MEDIA, type AccionHace } from "./formato.ts";
export type Logro = { id: string; accion: AccionHace; es: string; en: string; cual?: string };
export function leerLogros(raw: unknown, log: (msg: string) => void): Logro[] {
  if (raw === undefined) return [];
  const error = (path: string) => { log(`logros.json${path}: expected unique id, server action, es and en (docs/extender/logros.md)`); return []; };
  if (!Array.isArray(raw) || raw.length > 64) return error("");
  const ids = new Set<string>();
  for (const [i,v] of raw.entries()) {
    if (!v || typeof v.id !== "string" || !/^[a-z0-9_-]{1,32}$/.test(v.id) || ids.has(v.id) ||
        ![...ACCIONES_JUEGO,...ACCIONES_MEDIA].includes(v.accion) ||
        (v.cual !== undefined && (typeof v.cual !== "string" || !/^[a-z0-9_-]{1,32}$/.test(v.cual))) ||
        ![v.es,v.en].every(s => typeof s === "string" && !!s.trim() && new TextEncoder().encode(s).length <= 80)) return error(`[${i}]`);
    ids.add(v.id);
  }
  return raw;
}
