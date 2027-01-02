// The big map's drawing: ground, grid, cut, markers, names, the picked ring and the scale bar.
import { proyectar, anguloFlecha } from "../../packages/client/src/mapa.ts";
import type { Vista, Marcador, crearRegistro } from "../../packages/client/src/mapa.ts";
import type { lienzo } from "./mapa-dom.ts";
import { forma, rejilla, huella, corteEnMapa } from "./mapa-formas.ts";
import { PAPEL, TINTA, BORDE, escalaTexto } from "./mapa-tema.ts";
import type { crearImagen } from "./mapa-imagen.ts";
import type { EstadoMapa } from "./mapa-contexto.ts";

export function crearGrande(c: {
  reg: ReturnType<typeof crearRegistro>; est: EstadoMapa; gv: Vista; lg: ReturnType<typeof lienzo>; pintado: boolean;
  img: ReturnType<typeof crearImagen>;
  porOrden(ms: readonly Marcador[]): Marcador[];
  etiquetas(g: CanvasRenderingContext2D): void;
  vivo(): boolean; pedir(): void;
}) {
  const { reg, est, gv, lg, pintado, img, porOrden, etiquetas, vivo, pedir } = c;
  const bufGrande = { a: new Int32Array(0) };
  let capaT = 0;
  function pintarGrande(): void {
    lg.ajustar();
    gv.ancho = lg.ancho; gv.alto = lg.alto;
    const g = lg.g, { imagen, huellas, huellasBajas, corte, ultimos, elegido } = est, prep = img.prep();
    g.fillStyle = pintado ? PAPEL : imagen?.fondo ?? PAPEL; g.fillRect(0, 0, lg.ancho, lg.alto); // the ground goes on beyond the picture
    if (imagen && pintado && prep) { // Map v2.2: the painted window; stale for a moment while you drag or zoom, then repainted sharp
      if (!img.capa()) img.pintarCapa();
      else if (!img.capaVale()) { window.clearTimeout(capaT); capaT = window.setTimeout(() => { capaT = 0; if (vivo()) { img.pintarCapa(); pedir(); } }, 140) as unknown as number; }
      const capa = img.capa();
      if (capa) { const a = proyectar(gv, capa.x0, capa.z0), b = proyectar(gv, capa.x1, capa.z1); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(capa.canvas, a.px, a.py, b.px - a.px, b.py - a.py); }
    } else if (imagen) {
      const a = proyectar(gv, imagen.x0, imagen.z0), b = proyectar(gv, imagen.x1, imagen.z1);
      g.imageSmoothingEnabled = true; g.drawImage(imagen.canvas, a.px, a.py, b.px - a.px, b.py - a.py);
    } else {
      for (const hu of corte > 0 ? huellasBajas : huellas) huella(g, gv, hu, pintado); // U14: no giant box of a building taller than the cut
    }
    const paso = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(m => m * gv.escala >= 19) ?? 500;
    rejilla(g, gv, paso);
    if (imagen && imagen.corte > 0) corteEnMapa(g, gv, imagen, bufGrande); // U14: the floor plan's walls and columns
    const vistos: Record<string, number> = {};
    const letra = `500 ${12 * escalaTexto}px system-ui, sans-serif`;
    const yo = est.yo && proyectar(gv, est.yo.x, est.yo.z);
    est.pasos.length = 0;
    const k = Math.min(1.8, Math.max(1.1, gv.escala / 4));
    for (const m of porOrden(ultimos)) {
      const ti = reg.tipo(m.tipo), p = proyectar(gv, m.x, m.z);
      if (p.px < -20 || p.py < -20 || p.px > gv.ancho + 20 || p.py > gv.alto + 20) continue;
      const paso = m.tipo === "objetivo" ? /^m:.+:(\d+)$/.exec(m.id) : null;
      if (paso) {
        const numero = String(Number(paso[1]) + 1);
        g.save(); g.font = letra;
        const ancho = Math.ceil(g.measureText(numero).width) + 8, alto = 16 + 12 * escalaTexto;
        // A step can be exactly on the player, another step or a destination. Keep the number readable and tappable.
        const dx = Math.max(36, ancho + 8), dy = alto + 8;
        const sitio = [[0, 0], [0, -dy], [0, dy], [-dx, 0], [dx, 0], [-dx, -dy], [dx, -dy], [-dx, dy], [dx, dy]]
          .map(([x, y]) => ({ px: p.px + x, py: p.py + y }))
          .find(({ px, py }) => px > ancho / 2 && px < gv.ancho - ancho / 2 && py > alto / 2 && py < gv.alto - alto / 2 &&
            (!yo || Math.abs(px - yo.px) >= dx || Math.abs(py - yo.py) >= dy) &&
            !est.pasos.some(r => Math.abs(r.px - px) < dx && Math.abs(r.py - py) < dy));
        if (sitio) {
          if (sitio.px !== p.px || sitio.py !== p.py) {
            g.beginPath(); g.moveTo(p.px, p.py); g.lineTo(sitio.px, sitio.py); g.strokeStyle = BORDE; g.lineWidth = 1; g.stroke();
          }
          est.pasos.push({ m, ...sitio, ancho, alto });
        }
        g.restore();
      } else forma(g, ti, p.px, p.py, ti.tam * k, m.tipo === "tu" ? anguloFlecha(0, m.yaw ?? 0) : 0, m.tipo);
      vistos[m.tipo] = (vistos[m.tipo] ?? 0) + 1;
    }
    etiquetas(g);
    if (elegido) {
      const p = proyectar(gv, elegido.x, elegido.z);
      g.beginPath(); g.arc(p.px, p.py, 17, 0, Math.PI * 2);
      g.strokeStyle = PAPEL; g.lineWidth = 5; g.stroke(); g.strokeStyle = TINTA; g.lineWidth = 2; g.stroke();
    }
    // Two grid squares, with a paper outline so the metre scale also reads over photographs.
    const metros = paso * 2, w = metros * gv.escala;
    g.save(); g.lineCap = "butt"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(14, gv.alto - 21); g.lineTo(14, gv.alto - 14); g.lineTo(14 + w, gv.alto - 14); g.lineTo(14 + w, gv.alto - 21);
    g.strokeStyle = PAPEL; g.lineWidth = 5; g.stroke(); g.strokeStyle = TINTA; g.lineWidth = 1.5; g.stroke();
    g.font = letra; g.textAlign = "left"; g.textBaseline = "middle"; g.strokeStyle = PAPEL; g.lineWidth = 4;
    g.strokeText(`${metros} m`, w + 20, gv.alto - 16); g.fillStyle = TINTA; g.fillText(`${metros} m`, w + 20, gv.alto - 16);
    g.textAlign = "center"; g.lineWidth = 1;
    for (const { m, px, py, ancho, alto } of est.pasos) {
      const activo = elegido ? m.id === elegido.id : m === est.pasos[0].m;
      g.beginPath(); g.roundRect(px - ancho / 2, py - alto / 2, ancho, alto, 4);
      g.fillStyle = activo ? TINTA : PAPEL; g.fill(); g.strokeStyle = activo ? TINTA : BORDE; g.stroke();
      g.fillStyle = activo ? PAPEL : TINTA; g.fillText(String(Number(m.id.slice(m.id.lastIndexOf(":") + 1)) + 1), px, py);
    }
    g.restore();
    est.dibujado.grande = vistos;
  }

  return pintarGrande;
}
