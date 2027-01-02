// The names of the places on the big map.
import { proyectar } from "../../packages/client/src/mapa.ts";
import type { Vista, Marcador, crearRegistro } from "../../packages/client/src/mapa.ts";
import { tipoDePunto, etiquetasVisibles, type CajaEtiqueta } from "../../packages/client/src/mapa-interes.ts";
import { BYN, TINTA, PAPEL, escalaTexto } from "./mapa-tema.ts";
import type { EstadoMapa } from "./mapa-contexto.ts";

export function crearEtiquetas(c: { reg: ReturnType<typeof crearRegistro>; est: EstadoMapa; gv: Vista; pintado: boolean }) {
  const { reg, est, gv, pintado } = c;

  /** Map v2: a zone's name large over its marker, the other places' names small under theirs.
   * MAP2: when two names would overlap only the more important one is written (a zone first, then the nearer to you); the other
   * stays as its marker (a dot) and its name appears under the pointer, on keyboard focus in the list, or once picked. One
   * measuring pass per redraw (never per frame while nothing changes). */
  function etiquetasInteres(g: CanvasRenderingContext2D): void {
    const { yo, ultimos, sobre, elegido } = est;
    g.textAlign = "center"; g.lineJoin = "round";
    const k = Math.min(1.8, Math.max(1.1, gv.escala / 4));
    const zonaT = tipoDePunto("zona"), tipo = pintado && !BYN; // lettered like an old map: a zone in large spaced serif capitals, the rest in small italic; paper halo
    const ls = g as CanvasRenderingContext2D & { letterSpacing: string };
    type Et = { m: Marcador; zona: boolean; nombre: string; font: string; px: number; py: number; y: number; w: number; alto: number };
    const ets: Et[] = [], cajas: CajaEtiqueta[] = [];
    const ref = yo ?? { x: gv.cx, z: gv.cz };
    for (const m of ultimos) {
      if (!m.tipo.startsWith("poi-")) continue;
      const p = proyectar(gv, m.x, m.z);
      if (p.px < -80 || p.py < -20 || p.px > gv.ancho + 80 || p.py > gv.alto + 20) continue;
      const zona = m.tipo === zonaT, r = reg.tipo(m.tipo).tam * k;
      if (!zona && gv.escala < 1.2 && m.id !== sobre && m.id !== elegido?.id) continue;
      const nombre = tipo && zona ? m.nombre.toUpperCase() : m.nombre;
      const base = !zona ? 12 : tipo ? Math.max(16, Math.min(34, 10 + gv.escala * 3.2)) : Math.max(14, Math.min(22, 9 + gv.escala * 2));
      const tam = Math.round(base * escalaTexto), alto = tam * 1.2;
      const font = tipo ? `${zona ? "" : "italic "}600 ${tam}px Georgia, serif` : `${zona ? 700 : 600} ${tam}px system-ui, sans-serif`;
      g.font = font; ls.letterSpacing = tipo && zona ? "0.16em" : "0px";
      const w = g.measureText(nombre).width, y = zona ? p.py - r - 3 : p.py + r + 3;
      // A label that cannot fit stays in the list and the detail, never half a word at the canvas edge.
      if (w + 8 > gv.ancho || p.px < 0 || p.px > gv.ancho || p.py < 0 || p.py > gv.alto || (zona ? y - alto < 2 : y + alto > gv.alto - 2)) continue;
      const px = Math.max(w / 2 + 4, Math.min(gv.ancho - w / 2 - 4, p.px));
      const centro = zona ? y - alto / 2 : y + alto / 2;
      if (est.pasos.some(r => Math.abs(r.px - px) < (r.ancho + w) / 2 + 4 && Math.abs(r.py - centro) < (r.alto + alto) / 2 + 4)) continue;
      ets.push({ m, zona, nombre, font, px, py: p.py, y, w, alto });
      cajas.push({ id: m.id, x: px - w / 2, y: zona ? y - alto : y, w, h: alto, peso: (zona ? 1e6 : 0) - Math.hypot(m.x - ref.x, m.z - ref.z) });
    }
    const siempre = new Set([sobre, elegido?.id ?? ""].filter(Boolean)), visibles = etiquetasVisibles(cajas, siempre);
    for (const e of [...ets.filter((x) => !x.zona), ...ets.filter((x) => x.zona)]) { // zone names last: they sit on top
      if (!visibles.has(e.m.id)) continue;
      g.font = e.font; ls.letterSpacing = tipo && e.zona ? "0.16em" : "0px"; g.textBaseline = e.zona ? "bottom" : "top";
      g.lineWidth = e.zona ? 6 : 4; g.strokeStyle = PAPEL; g.strokeText(e.nombre, e.px, e.y);
      g.fillStyle = TINTA; g.fillText(e.nombre, e.px, e.y);
    }
    ls.letterSpacing = "0px";
  }

  return etiquetasInteres;
}
