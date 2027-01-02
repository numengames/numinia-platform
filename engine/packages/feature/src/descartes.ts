// The structured channel for data a reader leaves out while a world loads: `npm run check` listens, the server changes nothing.
/** `fichero` as the reader names it ("pesca.json"), or `funcion` when only the piece is known; `ruta` = the place inside it. */
export type Descarte = { fichero?: string; funcion?: string; ruta: string; motivo: string };

let oyente: ((d: Descarte) => void) | null = null;
export const alDescartar = (fn: ((d: Descarte) => void) | null): void => { oyente = fn; };
/** Nothing here may throw: a load must never fail because of what is being reported about it. */
export const descartar = (d: Descarte): void => {
  if (!oyente) return;
  try { oyente({ ...d, ruta: d.ruta.slice(0, 200), motivo: d.motivo.slice(0, 400) }); } catch { /* the report is lost, the world loads */ }
};

/** A left-out entry in short: three levels deep, eight members each, forty characters per text. */
const corto = (x: unknown, hondo = 3): unknown => {
  if (typeof x === "string") return x.slice(0, 40);
  if (!x || typeof x !== "object") return x;
  if (!hondo) return "…";
  if (Array.isArray(x)) return x.slice(0, 8).map((v) => corto(v, hondo - 1));
  return Object.fromEntries(Object.keys(x).slice(0, 8).map((k) => [k.slice(0, 40), corto((x as Record<string, unknown>)[k], hondo - 1)]));
};
const texto = (x: unknown): string => { try { return String(JSON.stringify(corto(x))).slice(0, 160); } catch { return "(unreadable)"; } };

/** `.filter(valido)` that says which entries it left out. */
export function quedan<T>(fichero: string, ruta: string, lista: readonly T[], valido: (x: T) => boolean): T[] {
  return lista.filter((x, i) => {
    if (valido(x)) return true;
    if (oyente) descartar({ fichero, ruta: `${ruta}[${i}]`, motivo: `left out (bad id, place or values): ${texto(x)}` });
    return false;
  });
}
