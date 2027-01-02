// J5 · U14: what a name plate over a thing is, and how its canvas is drawn (mark, name, trade).
import type * as THREE from "three/webgpu";
import { ACCION_CSS, ACCION_TINTA_CSS, LETRA2_CSS, LETRA_CSS, PAPEL_CSS } from "../paleta.ts";
import { ajustar, conHalo, letra } from "../letra-escena.ts";

export type Rotulo = { s: THREE.Sprite; firma: string; x: number; y: number; z: number; marca: boolean; /** a flat plate (paper letters on ink) that keeps clear of its figure (`tope`, m) and stacks with its neighbours; `siempre` = shown when near without looking at it */ plano?: boolean; tope?: number; siempre?: boolean; /** t_159e18d2: 0 = its pipeline was never asked for, 1 = linking (compileAsync), 2 = linked: a plate is shown only once linked, so no draw ever links one */ listo: 0 | 1 | 2 };
export type DatosRotulo = { text: string; x: number; y: number; z: number; sub?: string; mark?: "!" | "?" | "✓" | ""; plano?: boolean; tope?: number; siempre?: boolean };

export const ROT_ANCHO = 512, ROT_NOMBRE = 96, ROT_SUB = 48, ROT_MARCA = 110, ROT_M = 2.9 / 512; // px (the name line as before); metres per px

/** The mark: an ink disc (like the main button) with its sign in paper, and a paper rim so it still reads over a dark night. The sign tells the kinds apart, not a colour:
 * «!» something for you now, «?» something to hand in, a tick done. Shapes, so no font needs to have «✓». `h` = the disc's diameter in px. */
function dibujarMarca(g: CanvasRenderingContext2D, mark: "!" | "?" | "✓", cx: number, cy: number, h: number): void {
  g.save(); g.lineJoin = "round"; g.lineCap = "round";
  g.beginPath(); g.arc(cx, cy, h / 2, 0, Math.PI * 2); g.fillStyle = PAPEL_CSS; g.fill();
  g.beginPath(); g.arc(cx, cy, h / 2 - 4, 0, Math.PI * 2); g.fillStyle = ACCION_CSS; g.fill();
  const s = h * 0.56; // the sign's height inside the disc
  g.fillStyle = g.strokeStyle = ACCION_TINTA_CSS;
  if (mark === "!") {
    const top = cy - s / 2, alto = s * 0.64, r = s * 0.12;
    g.beginPath();
    g.moveTo(cx - s * 0.15, top); g.lineTo(cx + s * 0.15, top); g.lineTo(cx + s * 0.09, top + alto); g.lineTo(cx - s * 0.09, top + alto); g.closePath();
    g.moveTo(cx + r, cy + s / 2 - r); g.arc(cx, cy + s / 2 - r, r, 0, Math.PI * 2);
    g.fill();
  } else if (mark === "?") { // J15: something to hand in: a hook over a dot
    const r = s * 0.12, cy2 = cy + s / 2 - r;
    g.beginPath();
    g.arc(cx, cy - s * 0.17, s * 0.2, Math.PI * 1.05, Math.PI * 2.25); g.quadraticCurveTo(cx + s * 0.12, cy + s * 0.08, cx, cy + s * 0.08); g.lineTo(cx, cy + s * 0.1);
    g.lineWidth = s * 0.16; g.stroke();
    g.beginPath(); g.moveTo(cx + r, cy2); g.arc(cx, cy2, r, 0, Math.PI * 2); g.fill();
  } else {
    g.beginPath(); g.moveTo(cx - s * 0.38, cy + s * 0.02); g.lineTo(cx - s * 0.1, cy + s * 0.32); g.lineTo(cx + s * 0.42, cy - s * 0.34);
    g.lineWidth = s * 0.2; g.stroke();
  }
  g.restore();
}

/** A label's canvas, top to bottom: the mark (if any), the name, the trade (if any). No plate behind the two lines: ink letters with a paper halo (a flat plate keeps its own: paper letters on ink). */
export function dibujarRotulo(t: DatosRotulo): HTMLCanvasElement {
  const sub = t.sub ?? "", mark = t.mark || "", arriba = mark ? ROT_MARCA : 0;
  const c = document.createElement("canvas"); c.width = ROT_ANCHO; c.height = arriba + ROT_NOMBRE + (sub ? ROT_SUB : 0);
  const g = c.getContext("2d")!;
  if (t.plano) { g.fillStyle = ACCION_CSS; g.fillRect(0, arriba, ROT_ANCHO, c.height - arriba); g.strokeStyle = PAPEL_CSS; g.lineWidth = 8; g.strokeRect(4, arriba + 4, ROT_ANCHO - 8, c.height - arriba - 8); } // an ink plate with a paper edge (it reads on any ground)
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = letra(600, 44);
  const nombre = ajustar(g, t.text, ROT_ANCHO - 28); // a name too long for the plate ends in «…»
  if (t.plano) { g.fillStyle = ACCION_TINTA_CSS; g.fillText(nombre, ROT_ANCHO / 2, arriba + (sub ? 46 : 50)); } else conHalo(g, nombre, ROT_ANCHO / 2, arriba + (sub ? 46 : 50), LETRA_CSS, PAPEL_CSS, 10);
  if (sub) {
    g.font = letra(500, 34);
    const oficio = ajustar(g, sub, ROT_ANCHO - 28);
    if (t.plano) { g.fillStyle = ACCION_TINTA_CSS; g.fillText(oficio, ROT_ANCHO / 2, arriba + ROT_NOMBRE + 4); } else conHalo(g, oficio, ROT_ANCHO / 2, arriba + ROT_NOMBRE + 4, LETRA2_CSS, PAPEL_CSS, 8);
  }
  if (mark) dibujarMarca(g, mark, ROT_ANCHO / 2, arriba / 2, arriba - 16);
  return c;
}
