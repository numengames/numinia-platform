// The map's strokes: marker shapes, the grid, footprints, the zone's picture and a floor plan's cut.
import { proyectar, matrizImagen, segmentosEnVista } from "../../packages/client/src/mapa.ts";
import type { Vista, Tipo } from "../../packages/client/src/mapa.ts";
import type { ImagenCenital, Huella } from "../../packages/render/src/index.ts";
import { pathsIcono } from "./iconos.ts";
import { PAPEL, TINTA, LINEA, BORDE, ELEV, AVISO, HECHO } from "./mapa-tema.ts";

const CUARTOS = 4;                 // E4: the cut's lines go to the canvas in whole quarter pixels (see corteEnMapa)

const trazos = new Map<string, Path2D[]>();
/** The icon tells kinds apart. Sleeping agents are hollow; «!» marks something for you. */
function insignia(g: CanvasRenderingContext2D, t: Tipo, id: string, x: number, y: number, s: number): boolean {
  if (!t.icono || typeof Path2D === "undefined") return false;
  let ps = trazos.get(t.icono);
  if (!ps) { ps = pathsIcono(t.icono).map((d) => new Path2D(d)); trazos.set(t.icono, ps); }
  if (!ps.length) return false;
  const R = s * 1.2, hueca = id === "agente-dormida", color = id === "hecho" ? HECHO : TINTA;
  g.save(); g.translate(x, y);
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2);
  g.fillStyle = hueca ? PAPEL : color; g.fill();
  g.lineWidth = hueca ? 2 : 1.6; g.strokeStyle = hueca ? color : PAPEL; g.stroke();
  const k = (R * 1.28) / 256;
  g.translate(-R * 0.64, -R * 0.64); g.scale(k, k);
  g.fillStyle = hueca ? color : PAPEL;
  for (const p of ps) g.fill(p);
  g.restore();
  if (id === "para-ti") {
    g.save(); g.translate(x + R, y - R);
    g.beginPath(); g.arc(0, 0, 7, 0, Math.PI * 2); g.fillStyle = AVISO; g.fill(); g.lineWidth = 1.2; g.strokeStyle = PAPEL; g.stroke();
    g.fillStyle = PAPEL; g.font = "700 12px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("!", 0, 0);
    g.restore();
  }
  return true;
}

/** Draw one marker shape centred at (x, y), half-size `s`, turned `ang` (arrows only). `id` = the kind's id (badges need it). */
export function forma(g: CanvasRenderingContext2D, t: Tipo, x: number, y: number, s: number, ang = 0, id = ""): void {
  if (id && insignia(g, t, id, x, y, s)) return;
  g.save(); g.translate(x, y);
  g.fillStyle = TINTA; g.strokeStyle = PAPEL; g.lineWidth = 1.5;
  g.beginPath();
  switch (t.forma) {
    case "flecha": g.rotate(ang); g.moveTo(0, -s); g.lineTo(s * 0.75, s * 0.8); g.lineTo(0, s * 0.35); g.lineTo(-s * 0.75, s * 0.8); g.closePath(); break;
    case "cuadrado": g.rect(-s, -s, 2 * s, 2 * s); break;
    case "rombo": g.moveTo(0, -s * 1.2); g.lineTo(s, 0); g.lineTo(0, s * 1.2); g.lineTo(-s, 0); g.closePath(); break;
    case "rombo-hueco": // A sleeping agent: outline only.
      g.moveTo(0, -s * 1.2); g.lineTo(s, 0); g.lineTo(0, s * 1.2); g.lineTo(-s, 0); g.closePath();
      g.fillStyle = PAPEL; g.fill(); g.strokeStyle = TINTA; g.lineWidth = 2; g.stroke(); g.restore(); return;
    case "hexagono": for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 - Math.PI / 2; if (i) g.lineTo(Math.cos(a) * s * 1.2, Math.sin(a) * s * 1.2); else g.moveTo(Math.cos(a) * s * 1.2, Math.sin(a) * s * 1.2); } g.closePath(); break; // Map v2: a zone
    case "portal": // Map v2: a door to another space — two rings
      g.arc(0, 0, s * 1.1, 0, Math.PI * 2); g.fillStyle = PAPEL; g.fill(); g.lineWidth = 3; g.strokeStyle = TINTA; g.stroke();
      g.beginPath(); g.arc(0, 0, s * 0.55, 0, Math.PI * 2); g.lineWidth = 2.5; g.stroke(); g.fillStyle = TINTA; g.beginPath(); g.arc(0, 0, s * 0.18, 0, Math.PI * 2); g.fill(); g.restore(); return;
    case "pantalla": g.rect(-s * 1.3, -s * 0.85, s * 2.6, s * 1.7); g.fill(); g.stroke(); // Map v2: a screen — a wide rectangle on a stand
      g.beginPath(); g.moveTo(0, s * 0.85); g.lineTo(0, s * 1.3); g.moveTo(-s * 0.6, s * 1.3); g.lineTo(s * 0.6, s * 1.3); g.lineWidth = 2; g.stroke();
      g.fillStyle = PAPEL; g.fillRect(-s * 0.9, -s * 0.5, s * 1.8, s * 1.0); g.restore(); return;
    case "libro": // Map v2: information — an open book
      g.moveTo(0, -s * 0.7); g.lineTo(-s * 1.25, -s * 0.9); g.lineTo(-s * 1.25, s * 0.8); g.lineTo(0, s * 1.0); g.lineTo(s * 1.25, s * 0.8); g.lineTo(s * 1.25, -s * 0.9); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, -s * 0.7); g.lineTo(0, s * 1.0); g.strokeStyle = PAPEL; g.lineWidth = 1.5; g.stroke(); g.restore(); return;
    case "agenda": // Map v2: the schedule — a calendar page
      g.rect(-s, -s, 2 * s, 2 * s); g.fill(); g.stroke(); g.fillStyle = PAPEL; g.fillRect(-s * 0.7, -s * 0.35, s * 1.4, s * 0.25); g.fillRect(-s * 0.7, s * 0.2, s * 1.4, s * 0.25); g.fillRect(-s * 0.7, -s * 0.85, s * 1.4, s * 0.2); g.restore(); return;
    case "triangulo": g.moveTo(0, -s * 1.1); g.lineTo(s, s * 0.8); g.lineTo(-s, s * 0.8); g.closePath(); break;
    case "estrella": for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.5 : s * 1.25, a = (i * Math.PI) / 5 - Math.PI / 2; if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); break;
    case "anillo": g.arc(0, 0, s, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = TINTA; g.stroke(); g.beginPath(); g.arc(0, 0, s * 0.35, 0, Math.PI * 2); g.fill(); g.restore(); return;
    case "exclamacion": // U14 (4): «!» — a warm disc with the mark in ink
      g.arc(0, 0, s, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = PAPEL; g.beginPath(); g.moveTo(-s * 0.2, -s * 0.66); g.lineTo(s * 0.2, -s * 0.66); g.lineTo(s * 0.11, s * 0.16); g.lineTo(-s * 0.11, s * 0.16); g.closePath();
      g.moveTo(s * 0.17, s * 0.45); g.arc(0, s * 0.45, s * 0.17, 0, Math.PI * 2); g.fill(); g.restore(); return;
    case "interrogacion": // J15: «?» — the warm disc with a hook and a dot in ink
      g.arc(0, 0, s, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -s * 0.2, s * 0.34, Math.PI * 1.05, Math.PI * 2.25); g.quadraticCurveTo(s * 0.2, s * 0.2, 0, s * 0.2); g.lineTo(0, s * 0.28);
      g.strokeStyle = PAPEL; g.lineWidth = Math.max(1.5, s * 0.24); g.lineCap = "round"; g.stroke();
      g.fillStyle = PAPEL; g.beginPath(); g.arc(0, s * 0.58, s * 0.14, 0, Math.PI * 2); g.fill(); g.restore(); return;
    case "visto": // U14 (4): «✓» — a green disc with a white tick
      g.arc(0, 0, s, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-s * 0.48, s * 0.02); g.lineTo(-s * 0.12, s * 0.38); g.lineTo(s * 0.5, -s * 0.36);
      g.lineWidth = Math.max(1.5, s * 0.3); g.lineCap = "round"; g.lineJoin = "round"; g.stroke(); g.restore(); return;
    default: g.arc(0, 0, t.forma === "punto" ? s * 0.8 : s, 0, Math.PI * 2); // people: a small dot
  }
  g.fill(); g.stroke(); g.restore();
}

/** Lines every `paso` metres, projected (they turn with the map). */
export function rejilla(g: CanvasRenderingContext2D, v: Vista, paso: number): void {
  const alcance = Math.hypot(v.ancho, v.alto) / 2 / v.escala;
  if (paso * v.escala < 10) return;
  g.save(); g.strokeStyle = LINEA; g.globalAlpha = 0.7; g.lineWidth = 1; g.beginPath();
  // Snap north-up lines to pixel centres so the 1 px grid stays crisp as the view moves.
  for (let k = Math.ceil((v.cx - alcance) / paso); k * paso <= v.cx + alcance; k++) {
    const a = proyectar(v, k * paso, v.cz - alcance), b = proyectar(v, k * paso, v.cz + alcance);
    if (!v.giro) a.px = b.px = Math.floor(a.px) + 0.5;
    g.moveTo(a.px, a.py); g.lineTo(b.px, b.py);
  }
  for (let k = Math.ceil((v.cz - alcance) / paso); k * paso <= v.cz + alcance; k++) {
    const a = proyectar(v, v.cx - alcance, k * paso), b = proyectar(v, v.cx + alcance, k * paso);
    if (!v.giro) a.py = b.py = Math.floor(a.py) + 0.5;
    g.moveTo(a.px, a.py); g.lineTo(b.px, b.py);
  }
  g.stroke(); g.restore();
}

/** A footprint; `pintado` = the painted look (the world's `mapa.estilo` unless «foto»). */
export function huella(g: CanvasRenderingContext2D, v: Vista, h: Huella, pintado: boolean): void {
  const p = [proyectar(v, h.x0, h.z0), proyectar(v, h.x1, h.z0), proyectar(v, h.x1, h.z1), proyectar(v, h.x0, h.z1)];
  g.fillStyle = pintado ? ELEV : h.color; g.beginPath(); g.moveTo(p[0].px, p[0].py);
  for (let i = 1; i < 4; i++) g.lineTo(p[i].px, p[i].py);
  g.closePath(); g.fill();
  if (pintado) { g.strokeStyle = BORDE; g.lineWidth = 1.2; g.lineJoin = "round"; g.stroke(); }
}

/** U14: the zone's picture under a view (turned with the minimap), the ground's colour beyond its edge. */
export function imagenEnMapa(g: CanvasRenderingContext2D, v: Vista, img: ImagenCenital): void {
  g.fillStyle = img.fondo; g.fillRect(0, 0, v.ancho, v.alto);
  g.save(); g.transform(...matrizImagen(v, img)); g.imageSmoothingEnabled = true; g.drawImage(img.canvas, 0, 0); g.restore();
}

/** U14: a floor plan's cut over the picture — walls and columns in ink with a light edge (they read on dark floors and
 * light ones), glass dashed; only the segments in view are drawn. */
export function corteEnMapa(g: CanvasRenderingContext2D, v: Vista, img: ImagenCenital, buf: { a: Int32Array }): void {
  const ancho = Math.max(1.25, Math.min(3, v.escala * 0.2));
  const trazar = (seg: Float32Array | undefined, estilos: [string, number][]) => {
    if (!seg?.length) return;
    if (buf.a.length < seg.length) buf.a = new Int32Array(seg.length);
    // E4: whole quarter pixels under a ×¼ scale (segmentosEnVista): small integers reach the canvas without a new heap
    // number per argument; a quarter of a CSS pixel is below what a line's antialiasing shows
    const n = segmentosEnVista(v, seg, buf.a, 4, CUARTOS), a = buf.a;
    if (!n) return;
    g.save(); g.scale(1 / CUARTOS, 1 / CUARTOS);
    g.beginPath();
    for (let i = 0; i < n * 4; i += 4) { g.moveTo(a[i], a[i + 1]); g.lineTo(a[i + 2], a[i + 3]); }
    for (const [color, w] of estilos) { g.strokeStyle = color; g.lineWidth = w * CUARTOS; g.stroke(); }
    g.restore();
  };
  g.save(); g.lineCap = "round"; g.lineJoin = "round";
  g.setLineDash([4 * CUARTOS, 4 * CUARTOS]);
  trazar(img.cristal, [[BORDE, ancho]]);
  g.setLineDash([]);
  trazar(img.seccion, [[PAPEL, ancho + 2], [TINTA, ancho]]);
  g.restore();
}
