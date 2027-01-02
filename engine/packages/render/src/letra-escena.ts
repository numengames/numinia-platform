// letra-escena: the few shared pieces every sign drawn inside the world is made of, so no sign paints its own look.
// Ink on paper: letters of ink with a paper halo (names), an ink button with paper letters (the destination and the marks),
// a paper pill with an ink edge (the AI chip), and flat rings / columns whose edge is ink and whose body is paper, so they read
// over a light sky, a light floor and a dark night alike (an additive white would be lost in the light, ink alone in the dark).
import * as THREE from "three/webgpu";
import { ACCION, PAPEL } from "./paleta.ts";

/** The house face; the page adds it after the first frame, so a sign drawn before that falls back to the system face. */
export const FUENTE_ESCENA = "\"Geist\", system-ui, sans-serif";
let pedida = false;
/** A canvas font string. The first call also asks the browser to fetch the face, so the next sign drawn already has it. */
export function letra(peso: number, px: number): string {
  if (!pedida && typeof document !== "undefined" && document.fonts?.load) { pedida = true; void document.fonts.load(`600 20px ${FUENTE_ESCENA}`).catch(() => {}); }
  return `${peso} ${px}px ${FUENTE_ESCENA}`;
}

/** `texto` cut to fit `max` px with the font already set on `g`: a longer one ends in «…» (never cut in silence). */
export function ajustar(g: CanvasRenderingContext2D, texto: string, max: number): string {
  if (g.measureText(texto).width <= max) return texto;
  let n = texto.length;
  while (n > 1 && g.measureText(`${texto.slice(0, n).trimEnd()}…`).width > max) n--;
  return `${texto.slice(0, n).trimEnd()}…`;
}

/** Letters of `tinta` with a paper halo of `grueso` px around them (centred on x, y as `g` is set). */
export function conHalo(g: CanvasRenderingContext2D, texto: string, x: number, y: number, tinta: string, papel: string, grueso: number): void {
  g.save(); g.lineJoin = "round"; g.lineWidth = grueso; g.strokeStyle = papel; g.globalAlpha = 0.92; g.strokeText(texto, x, y); g.restore();
  g.fillStyle = tinta; g.fillText(texto, x, y);
}

export function rectRedondo(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** The robot that says «this is an AI»: a head with an antenna, two eyes and two ears, `h` px tall, centred on (cx, cy). Shapes, no font glyph. */
export function dibujarRobot(g: CanvasRenderingContext2D, cx: number, cy: number, h: number, tinta: string): void {
  const cabezaW = h * 0.84, cabezaH = h * 0.6, y0 = cy - h / 2 + h * 0.32;
  g.save(); g.strokeStyle = tinta; g.fillStyle = tinta; g.lineWidth = Math.max(2, h * 0.1); g.lineJoin = "round"; g.lineCap = "round";
  rectRedondo(g, cx - cabezaW / 2, y0, cabezaW, cabezaH, h * 0.14); g.stroke();
  g.beginPath(); g.moveTo(cx, y0); g.lineTo(cx, cy - h / 2 + h * 0.12); g.stroke();   // antenna
  g.beginPath(); g.arc(cx, cy - h / 2 + h * 0.1, h * 0.09, 0, Math.PI * 2); g.fill();  // its tip
  for (const dx of [-0.2, 0.2]) { g.beginPath(); g.arc(cx + dx * h, y0 + cabezaH * 0.5, h * 0.085, 0, Math.PI * 2); g.fill(); } // eyes
  g.fillRect(cx - cabezaW / 2 - h * 0.13, y0 + cabezaH * 0.3, h * 0.08, cabezaH * 0.4); g.fillRect(cx + cabezaW / 2 + h * 0.05, y0 + cabezaH * 0.3, h * 0.08, cabezaH * 0.4); // ears
  g.restore();
}

/** A crescent (asleep): a disc minus a shifted disc, of `tinta`, centred on (cx, cy). */
export function dibujarLuna(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, tinta: string): void {
  g.save(); g.beginPath(); g.rect(cx - 2 * r, cy - 2 * r, 4 * r, 4 * r); g.moveTo(cx + r * 1.4, cy - r * 0.3); g.arc(cx + r * 0.55, cy - r * 0.3, r * 0.85, 0, Math.PI * 2); g.clip("evenodd");
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = tinta; g.fill(); g.restore();
}

const tinta3 = new THREE.Color(ACCION), papel3 = new THREE.Color(PAPEL);
const pintar = (col: Float32Array, desde: number, cuantos: number, tinta: boolean): void => {
  const c = tinta ? tinta3 : papel3;
  for (let i = 0; i < cuantos; i++) { col[(desde + i) * 3] = c.r; col[(desde + i) * 3 + 1] = c.g; col[(desde + i) * 3 + 2] = c.b; }
};

/** A flat ring whose radial bands are ink (1) or paper (0), e.g. `[1, 0, 0, 1]`: an ink edge on both sides of a paper body. One geometry, vertex colours: no extra draw. */
export function anilloConBorde(rInt: number, rExt: number, segmentos: number, bandas: readonly number[]): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(rInt, rExt, segmentos, bandas.length).toNonIndexed();
  const porBanda = segmentos * 6, col = new Float32Array(geo.getAttribute("position").count * 3);
  bandas.forEach((b, j) => pintar(col, j * porBanda, porBanda, b === 1));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

/** An open column whose sides alternate ink and paper stripes (16 stripes by default): it reads from any side over any ground. */
export function columnaRayada(radio: number, alto: number, rayas = 16): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radio, radio, alto, rayas, 1, true).toNonIndexed();
  const col = new Float32Array(geo.getAttribute("position").count * 3);
  for (let i = 0; i < rayas; i++) pintar(col, i * 6, 6, i % 2 === 0);
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}
