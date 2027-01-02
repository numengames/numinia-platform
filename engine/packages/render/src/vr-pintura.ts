// Headset panels: opaque paper keeps the scene behind it from changing contrast. Canvas only, no three.js.
// Icons are the page's own paths (apps/plaza/iconos.ts → pathsIcono), not another set of textures.
import { textoVR } from "./textos-vr/index.ts";
import { ACCION_CSS, ACCION_TINTA_CSS, CONTORNO_CSS, HECHO_CSS, LETRA_CSS, LETRA2_CSS, PAPEL_GAFAS_CSS, PAPEL_SUAVE_CSS, PELIGRO_CSS, RAYA_CSS } from "./paleta.ts";

export const PANEL = {
  fondo: PAPEL_GAFAS_CSS, fila: PAPEL_SUAVE_CSS, linea: RAYA_CSS, borde: CONTORNO_CSS,
  texto: LETRA_CSS, suave: LETRA2_CSS, accion: ACCION_CSS, inversa: ACCION_TINTA_CSS,
  hecho: HECHO_CSS, peligro: PELIGRO_CSS,
} as const;

export const FUENTE = "Geist, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** The Phosphor paths of an icon by name ([] = unknown: nothing is drawn). */
export type PathsIcono = (nombre: string) => readonly string[];

export function rectRedondo(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
  g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
  g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
  g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r); g.closePath();
}

export function fondoGafas(g: CanvasRenderingContext2D, w: number, h: number, radio = 0): void {
  g.clearRect(0, 0, w, h);
  rectRedondo(g, 1, 1, w - 2, h - 2, radio);
  g.fillStyle = PANEL.fondo; g.fill();
  g.lineWidth = 2; g.strokeStyle = PANEL.borde; g.stroke();
}

/** A ray never changes the fill. On dark controls a paper keyline separates the ink outline from the selection. */
export function superficie(g: CanvasRenderingContext2D, r: RectAsa, radio: number, encima: boolean, fondo: string = PANEL.fila, borde: string = PANEL.borde): void {
  rectRedondo(g, r.x, r.y, r.w, r.h, radio);
  g.fillStyle = fondo; g.fill();
  g.lineWidth = encima ? 6 : 2; g.strokeStyle = encima ? PANEL.texto : borde; g.stroke();
  if (encima && fondo !== PANEL.fila && fondo !== PANEL.fondo) {
    rectRedondo(g, r.x + 5, r.y + 5, r.w - 10, r.h - 10, Math.max(0, radio - 5));
    g.lineWidth = 3; g.strokeStyle = PANEL.fondo; g.stroke();
  }
}

const cache = new Map<string, Path2D>();
/** An icon filled in a box of side `s` centred on (cx, cy). */
export function icono(g: CanvasRenderingContext2D, paths: PathsIcono | undefined, nombre: string, cx: number, cy: number, s: number, color: string): boolean {
  const ds = paths?.(nombre) ?? [];
  if (!ds.length || typeof Path2D === "undefined") return false;
  g.save();
  g.translate(cx - s / 2, cy - s / 2); g.scale(s / 256, s / 256);
  g.fillStyle = color;
  for (const d of ds) { let p = cache.get(d); if (!p) cache.set(d, (p = new Path2D(d))); g.fill(p); }
  g.restore();
  return true;
}

/** Wrap text into lines that fit `ancho` px at the current font (a word is only cut when alone it is wider). */
export function envolverPx(g: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const out: string[] = []; let l = "";
  for (const w of texto.split(/\s+/).filter(Boolean)) {
    const prueba = l ? l + " " + w : w;
    if (g.measureText(prueba).width <= ancho || !l) l = prueba; else { out.push(l); l = w; }
  }
  if (l) out.push(l);
  return out;
}
/** One line cut with «…» to fit `ancho` px. */
export function recortar(g: CanvasRenderingContext2D, texto: string, ancho: number): string {
  if (g.measureText(texto).width <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && g.measureText(t + "…").width > ancho) t = t.slice(0, -1);
  return t + "…";
}

export type EstiloBoton = "accion" | "normal" | "desactivado";
/** A rounded button; selected and primary controls use reverse type. */
export function boton(g: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, texto: string, o: { estilo?: EstiloBoton; encima?: boolean; icono?: string; paths?: PathsIcono; tam?: number } = {}): void {
  const estilo = o.estilo ?? "normal", encima = !!o.encima && estilo !== "desactivado";
  const off = estilo === "desactivado", prim = estilo === "accion";
  superficie(g, r, 12, encima, prim ? PANEL.accion : off ? PANEL.fondo : PANEL.fila, off ? PANEL.linea : PANEL.borde);
  const color = prim ? PANEL.inversa : off ? PANEL.suave : PANEL.texto, tam = o.tam ?? 34;
  g.font = `600 ${tam}px ${FUENTE}`; g.textBaseline = "middle";
  const ic = o.icono ? tam * 1.15 : 0, hueco = o.icono && texto ? 14 : 0;
  if (texto) texto = recortar(g, texto, r.w - 24 - ic - hueco);
  const ancho = ic + hueco + (texto ? g.measureText(texto).width : 0);
  let x = r.x + (r.w - ancho) / 2;
  if (o.icono) { icono(g, o.paths, o.icono, x + ic / 2, r.y + r.h / 2, ic, color); x += ic + hueco; }
  if (texto) { g.fillStyle = color; g.textAlign = "left"; g.fillText(texto, x, r.y + r.h / 2 + 1); }
}

/** A chip («Estable», «Confundido»…): a rounded pill with a dot, coloured by its tone. Returns its width. */
export function chip(g: CanvasRenderingContext2D, x: number, y: number, texto: string, tono: "ok" | "aviso" | "mal"): number {
  g.font = `600 28px ${FUENTE}`;
  const w = g.measureText(texto).width + 64, h = 48, c = tono === "mal" ? PANEL.peligro : tono === "aviso" ? PANEL.suave : PANEL.texto;
  superficie(g, { x, y, w, h }, h / 2, false, PANEL.fila, c);
  g.beginPath(); g.arc(x + 26, y + h / 2, 7, 0, Math.PI * 2); g.fillStyle = c; g.fill();
  g.fillStyle = c; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(texto, x + 42, y + h / 2 + 1);
  return w;
}

// ── the shared handle («asa») of every headset panel that can be moved by hand (panel-movible.ts) ──
/** resting; the ray is on it; a hand holds the panel */
export type EstadoAsa = "reposo" | "encima" | "agarrado";
/** The rectangle of the handle in canvas px. The design height is 84 px (70 mm on a 1,2 m panel); a shorter one scales everything down. */
export type RectAsa = { x: number; y: number; w: number; h: number };
const ASA_ALTO_DISENO = 84;
/** The short sentence of the handle in the player's language (<html lang>; Spanish when unknown): «Agarra y mueve» / «Grab and move»; held: «Suelta donde quieras» / «Let go where you like». */
export const textoAsa = (estado: EstadoAsa, idioma?: string | null): string => textoVR(estado === "agarrado" ? "asaSuelta" : "asaAgarra", idioma);
/** An outline while pointing, reverse type while holding. */
export function coloresAsa(estado: EstadoAsa): { relleno: string | null; borde: string | null; grosor: number; pastilla: string; texto: string } {
  if (estado === "agarrado") return { relleno: PANEL.accion, borde: PANEL.accion, grosor: 4, pastilla: PANEL.inversa, texto: PANEL.inversa };
  if (estado === "encima") return { relleno: PANEL.fondo, borde: PANEL.texto, grosor: 6, pastilla: PANEL.texto, texto: PANEL.texto };
  return { relleno: null, borde: null, grosor: 0, pastilla: PANEL.suave, texto: PANEL.suave };
}
/** Draws the handle in `r`: a lit strip when pointed at or held, a grip pill at the middle, and at the right a grip of six dots and the short sentence.
 * Always the same for every panel; the page of a panel only says where the handle is and in what state. Returns the sentence drawn.
 * `opciones.pastilla`: where the grip pill sits — `"centro"` (default) or `"izquierda"` for a handle too short to hold the longest sentence beside a centred pill (the VR menu's header strip), `"ninguna"` for one too short even for that (the menu's header when «Ir a AR/VR» is drawn too): no pill, only the dots and the sentence. */
export function pintarAsa(g: CanvasRenderingContext2D, r: RectAsa, estado: EstadoAsa, idioma?: string | null, opciones: { pastilla?: "centro" | "izquierda" | "ninguna" } = {}): string {
  const k = Math.min(1, r.h / ASA_ALTO_DISENO), c = coloresAsa(estado), etiqueta0 = textoAsa(estado, idioma);
  g.save();
  if (c.relleno && c.borde) {
    const x0 = Math.max(2, r.x - 28 * k), x1 = r.x + r.w + 28 * k; // the lit strip is a little wider than the handle, never off the canvas edge
    // Keep a paper gap above the title without changing the grip or its hit area.
    rectRedondo(g, x0, r.y + 6 * k, x1 - x0, r.h - 20 * k, 20 * k); g.fillStyle = c.relleno; g.fill(); g.lineWidth = c.grosor; g.strokeStyle = c.borde; g.stroke();
  }
  const sinPastilla = opciones.pastilla === "ninguna", anchoPastilla = sinPastilla ? 0 : Math.min(160 * k, r.w * 0.3), izq = opciones.pastilla === "izquierda" || sinPastilla;
  const px0 = izq ? r.x + 24 * k : r.x + r.w / 2 - anchoPastilla / 2;
  if (!sinPastilla) { rectRedondo(g, px0, r.y + 16 * k, anchoPastilla, 14 * k, 7 * k); g.fillStyle = c.pastilla; g.fill(); }
  const xEt = r.x + r.w - 24 * k, libre = xEt - (px0 + anchoPastilla + 16 * k) - 40 * k;
  g.font = `500 ${26 * k}px ${FUENTE}`; g.textAlign = "right"; g.textBaseline = "middle"; g.fillStyle = c.texto;
  const etiqueta = recortar(g, etiqueta0, Math.max(libre, 40 * k));
  g.fillText(etiqueta, xEt, r.y + 46 * k);
  const ancho = g.measureText(etiqueta).width;
  for (let col = 0; col < 2; col++) for (let fila = 0; fila < 3; fila++) { g.beginPath(); g.arc(xEt - ancho - 28 * k + col * 14 * k, r.y + 32 * k + fila * 14 * k, 4 * k, 0, Math.PI * 2); g.fill(); }
  g.restore();
  return etiqueta;
}
