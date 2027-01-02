// disposicion (MMO interface, M6): where each person put the page's frames and which ones they hid. Pure and tested in Node;
// apps/plaza/edicion.ts reads and writes it (localStorage) and applies it with ONE stylesheet made here from the frames table.
// The offset is a CSS `translate` on top of the box the table gives (densidad.ts), so «Restablecer» is just an empty layout.
import type { MarcoDensidad } from "./densidad.ts";
import type { InterfazMundo } from "../../feature/src/sitios.ts";

/** `mov` and `oculto` are the player's layer. `mostrado` (A5, optional, left out when empty): frames the WORLD hides that the player chose to show again. */
export type Disposicion = { mov: Record<string, [number, number]>; oculto: string[]; mostrado?: string[] };
export const PASO_DISPOSICION = 10;      // drags snap to this many px
export const DESPLAZAMIENTO_MAX = 4000;  // a stored offset beyond this is garbage, not a layout

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= DESPLAZAMIENTO_MAX;

/** Read what was stored: anything that is not a known frame id or a sane offset is dropped (never throws). A zero offset is garbage unless
 *  `conservarCeros`: when the world moved a frame, the player's «back to the engine's spot» is stored as [0, 0] and means something. */
export function leerDisposicion(texto: string | null, ids: readonly string[], conservarCeros = false): Disposicion {
  if (!texto) return { mov: {}, oculto: [] };
  let raw: unknown;
  try { raw = JSON.parse(texto); } catch { return { mov: {}, oculto: [] }; }
  const o = (raw && typeof raw === "object" ? raw : {}) as { mov?: unknown; oculto?: unknown; mostrado?: unknown };
  const mov: Record<string, [number, number]> = {};
  if (o.mov && typeof o.mov === "object") for (const [id, v] of Object.entries(o.mov as Record<string, unknown>)) {
    if (ids.includes(id) && Array.isArray(v) && num(v[0]) && num(v[1]) && (conservarCeros || v[0] !== 0 || v[1] !== 0)) mov[id] = [Math.round(v[0]), Math.round(v[1])];
  }
  const oculto = Array.isArray(o.oculto) ? [...new Set(o.oculto.filter((x): x is string => typeof x === "string" && ids.includes(x)))] : [];
  const mostrado = Array.isArray(o.mostrado) ? [...new Set(o.mostrado.filter((x): x is string => typeof x === "string" && ids.includes(x)))] : [];
  return mostrado.length ? { mov, oculto, mostrado } : { mov, oculto };
}

/** The layout in effect for the HUD frames: the player's offset wins over the world's, and a frame the world hides stays hidden unless the player
 *  showed it again (`mostrado`); a frame the player hides is hidden whatever the world says. Only the known frame ids count. Pure. */
export function componerDisposicion(jugador: Disposicion, mundo: Pick<InterfazMundo, "marcos" | "ocultos">, ids: readonly string[]): Disposicion {
  const mov: Record<string, [number, number]> = {}, oculto: string[] = [];
  for (const id of ids) {
    const v = jugador.mov[id] ?? mundo.marcos[id];
    if (v && (v[0] !== 0 || v[1] !== 0)) mov[id] = [v[0], v[1]];
    if (jugador.oculto.includes(id) || (mundo.ocultos.includes(id) && !(jugador.mostrado ?? []).includes(id))) oculto.push(id);
  }
  return { mov, oculto };
}

/** The player shows or hides a frame. A frame the world hides is shown again with `mostrado`; hiding it again just takes that back. Pure. */
export function ponerVisibilidad(d: Disposicion, id: string, visible: boolean, mundoLaOculta: boolean): Disposicion {
  const oculto = d.oculto.filter((x) => x !== id), mostrado = (d.mostrado ?? []).filter((x) => x !== id);
  if (visible) { if (mundoLaOculta) mostrado.push(id); } else if (!mundoLaOculta) oculto.push(id);
  return mostrado.length ? { mov: d.mov, oculto, mostrado } : { mov: d.mov, oculto };
}

/** Frames a person may move or hide: the ones the table gives a box (the rest live inside another frame). */
export const marcosMovibles = (marcos: readonly MarcoDensidad[]): MarcoDensidad[] => marcos.filter((m) => m.caja);

/** Snap an offset to the grid. */
export const ajustarPaso = (n: number, paso = PASO_DISPOSICION): number => Math.round(n / paso) * paso;

/** Keep a dragged rectangle inside the screen: the offset change `d` is clamped so left/top ≥ 0 and right/bottom ≤ viewport. */
export function acotar(d: number, inicio: number, tam: number, vista: number): number {
  const min = -inicio, max = vista - tam - inicio;
  return max < min ? min : Math.min(max, Math.max(min, d));
}

/** The stylesheet of a layout. `html body SEL` is lower than the table's own rules, but `translate` is not in them, so it composes
 *  with whatever transform a frame has. Hidden frames disappear — except while editing, where they show faded so they can come back. */
export function cssDisposicion(d: Disposicion, marcos: readonly MarcoDensidad[]): string {
  const out: string[] = [];
  for (const m of marcosMovibles(marcos)) {
    const v = d.mov[m.id];
    if (v) out.push(`html body ${m.selector}{translate:${v[0]}px ${v[1]}px !important}`);
    if (d.oculto.includes(m.id)) out.push(`html:not(.editando-ui) body ${m.selector}{display:none !important}`, `html.editando-ui body ${m.selector}{opacity:.35 !important}`);
  }
  return out.join("\n");
}

export const disposicionVacia = (d: Disposicion): boolean => !Object.keys(d.mov).length && !d.oculto.length && !(d.mostrado?.length);

// ---- «Windows» block of Edit interface (A4): the floating windows a player may place, their spots and the silhouette that moves ----
// The ids are the ones apps/plaza/arrastrar.ts keeps in localStorage (`numinia.panel.<id>`) and the world's layer uses in `paneles`.

export type VentanaEditable = { id: string; en: string; es: string; ancho: number; alto: number };
/** The windows, in the order Edit interface lists them. `ancho`×`alto` (px) is only the size of the silhouette when the window is not built
 *  yet (Phrases is built when first needed); a built window is measured. */
export const VENTANAS: readonly VentanaEditable[] = [
  { id: "frases", en: "Phrases", es: "Frases", ancho: 360, alto: 320 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "gente", en: "People", es: "Gente", ancho: 384, alto: 560 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "ficha", en: "You", es: "Tú", ancho: 448, alto: 592 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "inventario", en: "Bag", es: "Mochila", ancho: 416, alto: 560 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "avisos-centro", en: "Notices", es: "Avisos", ancho: 360, alto: 320 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "mapa-grande", en: "Big map", es: "Mapa grande", ancho: 1000, alto: 640 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "teclas", en: "Keys and help", es: "Teclas y ayuda", ancho: 520, alto: 520 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "libro", en: "Book", es: "Libro", ancho: 1024, alto: 608 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "ajustes", en: "Settings", es: "Ajustes", ancho: 704, alto: 560 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  { id: "dialogo", en: "Conversation", es: "Conversación", ancho: 360, alto: 300 }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
];

/** Where a window's spot comes from, as the list says it. */
export const ORIGEN_SITIO: Record<"jugador" | "mundo" | "motor", { en: string; es: string }> = {
  motor: { en: "the engine's", es: "el del motor" }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  mundo: { en: "the world's", es: "el del mundo" }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
  jugador: { en: "yours", es: "el tuyo" }, // i18n-ok: both languages kept as data; edicion.ts shows them through tx()
};

/** The silhouette's size: what the window measures (when it can be measured), else the table's size; never bigger than the screen. */
export function tamanoSilueta(medido: { w: number; h: number } | null | undefined, previsto: { w: number; h: number }, vista: { w: number; h: number }): { w: number; h: number } {
  const bueno = !!medido && medido.w > 0 && medido.h > 0 && Number.isFinite(medido.w) && Number.isFinite(medido.h);
  const t = bueno ? medido : previsto;
  return { w: Math.round(Math.min(t.w, vista.w)), h: Math.round(Math.min(t.h, vista.h)) };
}

/** Keeps a box (top-left x, y) whole inside the screen. */
export const dentroDePantalla = (x: number, y: number, caja: { w: number; h: number }, vista: { w: number; h: number }): { x: number; y: number } =>
  ({ x: Math.round(Math.min(Math.max(x, 0), Math.max(0, vista.w - caja.w))), y: Math.round(Math.min(Math.max(y, 0), Math.max(0, vista.h - caja.h))) });

/** An arrow key moves the silhouette by PASO_DISPOSICION px (Shift: 5×), kept inside the screen; any other key is `null` (not ours). */
export function pasoSilueta(pos: { x: number; y: number }, tecla: string, mayus: boolean, caja: { w: number; h: number }, vista: { w: number; h: number }): { x: number; y: number } | null {
  const p = mayus ? 5 * PASO_DISPOSICION : PASO_DISPOSICION;
  const v: Record<string, [number, number]> = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] };
  const d = v[tecla]; if (!d) return null;
  return dentroDePantalla(pos.x + d[0], pos.y + d[1], caja, vista);
}
