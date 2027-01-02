// barra-cintas, pure part: how a person arranges the bars — rows joined or separated, where each one stands, and extra bars of accesses
// (horizontal or vertical). It is a preference of this browser; the twenty numbered slots stay on the server (features/inventario/barra.ts).
// No DOM, no storage here. Anything odd that was stored reads as the default, never a throw.

/** Place inside the window, 0..1 of the free room (0 = left/top edge, 1 = right/bottom edge). */
export type Sitio = { x: number; y: number };
export type Extra = { titulo: string; vertical: boolean; sitio: Sitio | null; ids: string[] };
export type Cintas = { separadas: boolean; principal: Sitio | null; segunda: Sitio | null; extras: Extra[] };

export const MAX_EXTRAS = 6, MAX_ACCESOS = 12, MAX_TITULO = 25;
export const porDefectoCintas = (): Cintas => ({ separadas: false, principal: null, segunda: null, extras: [] });

const entre01 = (n: number): number => Math.max(0, Math.min(1, n));
const sitio = (s: unknown): Sitio | null => {
  const o = s as Partial<Sitio> | null;
  return o && Number.isFinite(o.x) && Number.isFinite(o.y) ? { x: entre01(o.x!), y: entre01(o.y!) } : null;
};

export function leerCintas(texto: string | null | undefined): Cintas {
  let o: Record<string, unknown>;
  try { o = JSON.parse(texto ?? "") as Record<string, unknown>; } catch { return porDefectoCintas(); }
  if (!o || typeof o !== "object") return porDefectoCintas();
  const extras = (Array.isArray(o.extras) ? o.extras : []).slice(0, MAX_EXTRAS).filter((e): e is Record<string, unknown> => !!e && typeof e === "object").map((e, i) => ({
    titulo: typeof e.titulo === "string" && e.titulo.trim() ? e.titulo.slice(0, MAX_TITULO) : String(i + 1),
    vertical: e.vertical !== false, sitio: sitio(e.sitio),
    ids: [...new Set((Array.isArray(e.ids) ? e.ids : []).filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{1,20}$/.test(x)))].slice(0, MAX_ACCESOS),
  }));
  return { separadas: o.separadas === true, principal: sitio(o.principal), segunda: sitio(o.segunda), extras };
}

/** Bar `n`: 0 the numbered bar, 1 the second row once separated, 2+ the extra bars. */
export function mover(c: Cintas, n: number, a: Sitio | null): Cintas {
  const s = a ? sitio(a) : null;
  if (n === 0) return { ...c, principal: s };
  if (n === 1) return { ...c, segunda: s };
  return cambiarExtra(c, n - 2, (e) => ({ ...e, sitio: s }));
}
const cambiarExtra = (c: Cintas, i: number, f: (e: Extra) => Extra): Cintas => ({ ...c, extras: c.extras.map((e, j) => (j === i ? f(e) : e)) });

export const nuevaCinta = (c: Cintas, titulo: string): Cintas =>
  c.extras.length >= MAX_EXTRAS ? c : { ...c, extras: [...c.extras, { titulo: titulo.slice(0, MAX_TITULO), vertical: true, sitio: { x: 0.9 - c.extras.length * 0.08, y: 0.5 }, ids: [] }] };
export const quitarCinta = (c: Cintas, i: number): Cintas => ({ ...c, extras: c.extras.filter((_, j) => j !== i) });
export const girar = (c: Cintas, i: number): Cintas => cambiarExtra(c, i, (e) => ({ ...e, vertical: !e.vertical }));
export const titular = (c: Cintas, i: number, t: string): Cintas => cambiarExtra(c, i, (e) => ({ ...e, titulo: t.trim().slice(0, MAX_TITULO) || e.titulo }));
export const anclar = (c: Cintas, i: number, id: string): Cintas => cambiarExtra(c, i, (e) => (e.ids.includes(id) || e.ids.length >= MAX_ACCESOS ? e : { ...e, ids: [...e.ids, id] }));
export const desanclar = (c: Cintas, i: number, id: string): Cintas => cambiarExtra(c, i, (e) => ({ ...e, ids: e.ids.filter((x) => x !== id) }));
