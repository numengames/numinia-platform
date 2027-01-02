// letrero-juego: the one look of every sign a game draws inside the world (darts, fishing, hoop): ink on paper, the same
// values as `--n-*` in apps/plaza/tema.css (they come from paleta.ts, INTERFACE block). A sign is a white sheet with an
// ink edge; what is chosen or pressed is ink with paper letters; a quiet block is the soft paper with a fine rule.
// Colour only where it means something: red = danger or a miss, green = done, and each always with its word or sign
// («✕», «✓»). Whose turn it is is said with the name and a «▶», never with a colour.
// Plain canvas, no three, no DOM: the painters of the games call it and the unit tests run it without a screen.
import { PAPEL_CSS, PAPEL_GAFAS_CSS, PAPEL_SUAVE_CSS, LETRA_CSS, LETRA2_CSS, RAYA_CSS, CONTORNO_CSS, ACCION_CSS, ACCION_TINTA_CSS, PELIGRO_CSS, HECHO_CSS } from "../paleta.ts";

/** Where the sign is seen: the page's world, or inside a headset (pure white glares there, see paleta.ts PAPEL_GAFAS). */
export type Sitio = "plaza" | "gafas";
export const FAMILIA = "system-ui, sans-serif";
export const fondoDe = (s: Sitio): string => (s === "gafas" ? PAPEL_GAFAS_CSS : PAPEL_CSS);

export type Rect = { x: number; y: number; w: number; h: number };
type Ctx = CanvasRenderingContext2D;

/** A rounded rectangle path (a plain rectangle where the canvas has no `roundRect`). */
export function trazado(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}

/** The sheet of a sign: paper with an ink edge of `borde` px drawn inside the rectangle. */
export function hoja(ctx: Ctx, x: number, y: number, w: number, h: number, radio: number, borde: number, sitio: Sitio = "plaza"): void {
  ctx.fillStyle = fondoDe(sitio); trazado(ctx, x, y, w, h, radio); ctx.fill();
  ctx.strokeStyle = CONTORNO_CSS; ctx.lineWidth = borde; trazado(ctx, x + borde / 2, y + borde / 2, w - borde, h - borde, Math.max(0, radio - borde / 2)); ctx.stroke();
}

/** A block on a sign: ink with paper letters when it is the chosen one (`activa`), else the soft paper with a fine rule. Returns the letter colours to use on it. */
export function casilla(ctx: Ctx, r: Rect, radio: number, activa: boolean, borde = 2): { texto: string; texto2: string } {
  if (activa) { ctx.fillStyle = ACCION_CSS; trazado(ctx, r.x, r.y, r.w, r.h, radio); ctx.fill(); return { texto: ACCION_TINTA_CSS, texto2: ACCION_TINTA_CSS }; }
  ctx.fillStyle = PAPEL_SUAVE_CSS; trazado(ctx, r.x, r.y, r.w, r.h, radio); ctx.fill();
  ctx.strokeStyle = RAYA_CSS; ctx.lineWidth = borde; trazado(ctx, r.x + borde / 2, r.y + borde / 2, r.w - borde, r.h - borde, Math.max(0, radio - borde / 2)); ctx.stroke();
  return { texto: LETRA_CSS, texto2: LETRA2_CSS };
}

/** The one main button of a sign: ink with white letters. With the ray or a hand on it (`encima`) it turns into paper with a thick ink edge, so it answers without colour. */
export function boton(ctx: Ctx, r: Rect, texto: string, px: number, radio: number, encima = false, sitio: Sitio = "plaza"): void {
  const borde = Math.max(3, Math.round(px / 8));
  if (encima) {
    ctx.fillStyle = fondoDe(sitio); trazado(ctx, r.x, r.y, r.w, r.h, radio); ctx.fill();
    ctx.strokeStyle = ACCION_CSS; ctx.lineWidth = borde; trazado(ctx, r.x + borde / 2, r.y + borde / 2, r.w - borde, r.h - borde, Math.max(0, radio - borde / 2)); ctx.stroke();
  } else { ctx.fillStyle = ACCION_CSS; trazado(ctx, r.x, r.y, r.w, r.h, radio); ctx.fill(); }
  ctx.fillStyle = encima ? ACCION_CSS : ACCION_TINTA_CSS; ctx.font = `800 ${px}px ${FAMILIA}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(texto, r.x + r.w / 2, r.y + r.h / 2 + 2, r.w - 16);
}

/** A white pill with a fine ink edge and its text (a tag under a sign, a hint). `cx`: centre; `y`: top. */
export function pildora(ctx: Ctx, cx: number, y: number, w: number, h: number, texto: string, px: number, sitio: Sitio = "plaza"): void {
  const x = cx - w / 2;
  ctx.fillStyle = fondoDe(sitio); trazado(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = CONTORNO_CSS; ctx.lineWidth = 2; trazado(ctx, x + 1, y + 1, w - 2, h - 2, h / 2 - 1); ctx.stroke();
  ctx.fillStyle = LETRA_CSS; ctx.font = `700 ${px}px ${FAMILIA}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(texto, cx, y + h / 2 + 1, w - h);
}

/** A fine ink rule across a sign. */
export function raya(ctx: Ctx, x0: number, x1: number, y: number, grosor = 2): void {
  ctx.strokeStyle = RAYA_CSS; ctx.lineWidth = grosor; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
}

/** How a footer line reads: ink normally, red with «✕» for a miss or a loss, green with «✓» only for something done (`hecho`: a win, a catch). */
export function tonoDe(tono: "bien" | "mal" | "neutro", hecho: boolean): { color: string; signo: string } {
  if (tono === "mal") return { color: PELIGRO_CSS, signo: "✕ " };
  if (tono === "bien" && hecho) return { color: HECHO_CSS, signo: "✓ " };
  return { color: LETRA_CSS, signo: "" };
}

/** A gauge: a soft track with a fine rule and a fill of `v` (0-1) in `color` (ink unless it means danger). */
export function medidor(ctx: Ctx, r: Rect, v: number, color: string = ACCION_CSS): void {
  ctx.fillStyle = PAPEL_SUAVE_CSS; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = color; ctx.fillRect(r.x, r.y, r.w * Math.max(0, Math.min(1, v)), r.h);
  ctx.strokeStyle = CONTORNO_CSS; ctx.lineWidth = 2; ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
}

/** A gauge with its name inside: ink letters on the soft track, paper letters over the filled part (readable either way). */
export function medidorRotulado(ctx: Ctx, r: Rect, v: number, nombre: string, px: number, color: string = ACCION_CSS): void {
  medidor(ctx, r, v, color);
  const lleno = r.w * Math.max(0, Math.min(1, v));
  ctx.font = `800 ${px}px ${FAMILIA}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  for (const [dentro, fondo] of [[true, ACCION_TINTA_CSS], [false, LETRA_CSS]] as const) {
    ctx.save(); ctx.beginPath(); if (dentro) ctx.rect(r.x, r.y, lleno, r.h); else ctx.rect(r.x + lleno, r.y, r.w - lleno, r.h); ctx.clip();
    ctx.fillStyle = fondo; ctx.fillText(nombre, r.x + 8, r.y + r.h / 2 + 1); ctx.restore();
  }
}
