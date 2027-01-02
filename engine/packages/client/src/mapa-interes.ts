// mapa-interes (Map v2): the map shows places that matter, not everything that exists. Pure (no DOM): tested in Node.
// A world DECLARES its points of interest in aventura/ficha.json (`mapa.puntos`: name, kind, position; never inferred from
// objects) and which characters are only decoration (`mapa.ocultar.pnj`). The server validates it (schema/src/mapa-lector.ts), serves it in
// /status, and the page draws it. Every marker belongs to a LAYER; the big map's legend switches layers on and off (the
// choice is remembered in the browser), the minimap, the big map and the HTML list all follow the same filter.
import "./mapa-textos.ts"; // the map's words, added to the catalogues when this module loads
import type { Marcador } from "./mapa.ts";
import type { Punto, PuntoTipo } from "../../schema/src/mapa-lector.ts";

export { leerMapa, PUNTO_TIPOS, ESTILOS, PUNTOS_MAX, PUNTO_NOMBRE_MAX, PUNTO_DETALLE_MAX, OCULTAR_MAX, COORD_MAX } from "../../schema/src/mapa-lector.ts";
export type { PuntoTipo, NombresPunto, Punto, MapaMundo, Estilo } from "../../schema/src/mapa-lector.ts";

/** The marker kind that draws a declared point. */
export const tipoDePunto = (t: PuntoTipo): string => `poi-${t}`;

/** Whether a character key is declared decoration by the world («publico-*» = any key starting with «publico-»). */
export const esDecorativo = (patrones: readonly string[] | undefined, clave: string): boolean =>
  !!patrones?.some((p) => (p.endsWith("*") ? clave.startsWith(p.slice(0, -1)) : clave === p));

/** The marker a declared point draws. */
export const marcadorDePunto = (p: Punto, idioma: "en" | "es" = "en"): Marcador => ({ id: p.id, tipo: tipoDePunto(p.tipo), nombre: p.nombres?.[idioma] ?? p.nombre, x: p.x, z: p.z, ...(p.detalle ? { detalle: p.detalle } : {}) });

// ---------- layers: what the filter list switches ----------
export type Capa = { id: string; tipos: readonly string[]; defecto: boolean };
/** The layers = the groups of the filter list («Tracking» of an MMO), in its order: quests, places, portals, screens,
 * information, schedule, people, characters, AI, anything else a world registered, then the quiet ones (off by default:
 * background characters, objects, seats). A marker's own `capa` (seats, decorative characters) wins over its kind's layer.
 * «tu» (you) is never filtered. */
export const CAPAS: readonly Capa[] = [
  { id: "misiones", tipos: ["objetivo", "para-ti", "entrega", "hecho", "destino"], defecto: true },
  { id: "zonas", tipos: [tipoDePunto("zona")], defecto: true },
  { id: "portales", tipos: [tipoDePunto("portal"), "portal"], defecto: true },
  { id: "pantallas", tipos: [tipoDePunto("pantalla")], defecto: true },
  { id: "info", tipos: [tipoDePunto("info")], defecto: true },
  { id: "agenda", tipos: [tipoDePunto("agenda")], defecto: true },
  { id: "gente", tipos: ["persona"], defecto: true },
  { id: "personajes", tipos: ["npc"], defecto: true },
  { id: "agentes", tipos: ["agente", "agente-dormida"], defecto: true },
  { id: "otros", tipos: [], defecto: true },
  { id: "decorativos", tipos: [], defecto: false },
  { id: "objetos", tipos: ["objeto", "otro", "lugar", "elemento"], defecto: false },
  { id: "asientos", tipos: [], defecto: false },
];
const CAPA_DE_TIPO: ReadonlyMap<string, string> = new Map(CAPAS.flatMap((c) => c.tipos.map((t) => [t, c.id] as const)));
/** The layer of a marker; a kind an adventure registered itself (unknown here) rides with «otros» (on): never hidden by surprise. */
export const capaDe = (m: Pick<Marcador, "tipo" | "capa">): string => m.capa ?? CAPA_DE_TIPO.get(m.tipo) ?? "otros";

export type Capas = Readonly<Record<string, boolean>>;
/** Every layer's switch: the saved choice where there is one, the layer's default otherwise. */
export const capasActivas = (guardado?: Record<string, unknown> | null): Capas => Object.fromEntries(CAPAS.map((c) => [c.id, typeof guardado?.[c.id] === "boolean" ? guardado[c.id] as boolean : c.defecto]));
/** What the map shows: you always, the rest by layer. Returns a new array. */
export const filtrar = (ms: readonly Marcador[], capas: Capas): Marcador[] => ms.filter((m) => m.tipo === "tu" || capas[capaDe(m)] !== false);

/** The filter list: every layer that has something, in the list's order, with its switch, its count and its markers (by
 * name, then id: stable). `ms` is everything the sources gave (shown or not). You are not in the list. A layer with nothing in
 * it is left out (no empty headings). */
export type Grupo = { id: string; activa: boolean; total: number; items: Marcador[] };
export function agrupar(ms: readonly Marcador[], capas: Capas): Grupo[] {
  const por = new Map<string, Marcador[]>();
  for (const m of ms) { if (m.tipo === "tu") continue; const id = capaDe(m); const l = por.get(id); if (l) l.push(m); else por.set(id, [m]); }
  const orden = (a: Marcador, b: Marcador): number => a.nombre.localeCompare(b.nombre, "en") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return CAPAS.filter((c) => por.has(c.id)).map((c) => { const items = por.get(c.id)!.slice().sort(orden); return { id: c.id, activa: (capas[c.id] ?? c.defecto) !== false, total: items.length, items }; });
}

/** Where the choice lives in the browser. */
export const CLAVE_CAPAS = "numinia.mapa.capas";
export const leerCapas = (texto: string | null | undefined): Capas => { try { const v = texto ? JSON.parse(texto) : null; return capasActivas(v && typeof v === "object" && !Array.isArray(v) ? v : null); } catch { return capasActivas(null); } };
/** Only what differs from the defaults is saved (a new default later reaches people who never changed it). */
export const textoCapas = (capas: Capas): string => JSON.stringify(Object.fromEntries(CAPAS.filter((c) => (capas[c.id] ?? c.defecto) !== c.defecto).map((c) => [c.id, capas[c.id]])));

// ---------- the big map opens on the places, not on your feet ----------
/** A view (centre in m, px per metre) that holds you and every point in a w × h canvas with `margen` px around; null when
 * there is nothing to fit. `min`/`max`: px per metre limits (the labels stay readable, the zone stays whole). */
export function encuadre(pts: readonly { x: number; z: number }[], ancho: number, alto: number, margen = 40, min = 0.8, max = 6): { cx: number; cz: number; escala: number } | null {
  if (!pts.length || !(ancho > 2 * margen) || !(alto > 2 * margen)) return null;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const e = Math.min((ancho - 2 * margen) / Math.max(1, x1 - x0), (alto - 2 * margen) / Math.max(1, z1 - z0));
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, escala: Math.max(min, Math.min(max, e)) };
}

// ---------- labels that do not overlap (MAP2) ----------
/** A label's box in screen pixels (`x`,`y` = top-left) and how much it matters (higher stays). */
export type CajaEtiqueta = { id: string; x: number; y: number; w: number; h: number; peso: number };
/** Which labels to keep when the map is zoomed out: greedy, the heaviest first (then by id, so the answer is stable); a label
 * that would overlap one already kept (with `hueco` px between) is dropped and its marker stays as a bare dot. `siempre` =
 * ids that are always kept and placed first (the one under the pointer, the one you picked). Pure: one pass per redraw. */
export function etiquetasVisibles(cajas: readonly CajaEtiqueta[], siempre: ReadonlySet<string> = new Set(), hueco = 3): Set<string> {
  const orden = cajas.slice().sort((a, b) => (siempre.has(b.id) ? 1 : 0) - (siempre.has(a.id) ? 1 : 0) || b.peso - a.peso || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ok: CajaEtiqueta[] = [], ids = new Set<string>();
  for (const c of orden) {
    const choca = ok.some((o) => c.x < o.x + o.w + hueco && o.x < c.x + c.w + hueco && c.y < o.y + o.h + hueco && o.y < c.y + c.h + hueco);
    if (choca && !siempre.has(c.id)) continue;
    ok.push(c); ids.add(c.id);
  }
  return ids;
}
