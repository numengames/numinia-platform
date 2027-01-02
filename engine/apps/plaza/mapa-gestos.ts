// The big map's gestures: pan (drag), zoom (wheel, pinch, buttons, keys), pick (click or tap).
import { desproyectar } from "../../packages/client/src/mapa.ts";
import type { Vista } from "../../packages/client/src/mapa.ts";
import { encuadre } from "../../packages/client/src/mapa-interes.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { marcadorBajo } from "./mapa-logica.ts";
import type { EstadoMapa, Elegido } from "./mapa-contexto.ts";

export function montarGestos(c: {
  est: EstadoMapa; gv: Vista; arrastre: Map<number, { x: number; y: number }>;
  gCanvas: HTMLCanvasElement; gMas: HTMLButtonElement; gMenos: HTMLButtonElement; gCentro: HTMLButtonElement;
  elegir(m: Elegido): void; pedir(): void;
}): void {
  const { est, gv, arrastre, gCanvas, gMas, gMenos, gCentro, elegir, pedir } = c;
  let movido = 0, pinza = 0;
  const punto = (e: PointerEvent | WheelEvent) => { const r = gCanvas.getBoundingClientRect(); return { px: e.clientX - r.left - gCanvas.clientLeft, py: e.clientY - r.top - gCanvas.clientTop }; };
  // Keep the whole space reachable, with at least one outward step from the default view.
  function escalaMinima(): number {
    const { imagen, puntos, yo } = est;
    const caja = imagen && Number.isFinite(imagen.x0) && imagen.x1 > imagen.x0 && imagen.z1 > imagen.z0
      ? [{ x: imagen.x0, z: imagen.z0 }, { x: imagen.x1, z: imagen.z1 }]
      : [...puntos, ...(yo ? [yo] : [])];
    // A lone player has no extent. A tiny picture must not force a zoom *in* on the first minus press.
    const fit = caja.length > 1 ? encuadre(caja, gv.ancho, gv.alto, 24, 0.05, 40) : null;
    const vistaInicial = Math.min(gv.ancho, gv.alto) / 82;
    return Math.min(fit?.escala ?? 0.3, vistaInicial * 0.8, gv.escala);
  }
  function zoomEn(factor: number, px = gv.ancho / 2, py = gv.alto / 2): void {
    const w = desproyectar(gv, px, py);
    gv.escala = Math.min(40, Math.max(escalaMinima(), gv.escala * factor));
    gv.cx = w.x - (px - gv.ancho / 2) / gv.escala; gv.cz = w.z - (py - gv.alto / 2) / gv.escala;
    pedir();
  }
  gCanvas.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    gCanvas.setPointerCapture(e.pointerId);
    arrastre.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (arrastre.size === 1) movido = 0;
    if (arrastre.size === 2) { const [a, b] = [...arrastre.values()]; pinza = Math.hypot(a.x - b.x, a.y - b.y); movido = 99; }
  });
  gCanvas.addEventListener("pointermove", (e) => {
    const antes = arrastre.get(e.pointerId);
    if (!antes) { // MAP2: nothing pressed — the name of the place under the pointer shows, hidden or not
      if (arrastre.size) return;
      const p = punto(e);
      const sitio = marcadorBajo(est.ultimos, gv, p, 14, (m) => m.tipo.startsWith("poi-"));
      const id = sitio?.id ?? "";
      if (id !== est.sobre) { est.sobre = id; gCanvas.title = sitio?.nombre ?? ""; pedir(); }
      return;
    }
    e.stopPropagation();
    if (arrastre.size === 1) {
      const dx = e.clientX - antes.x, dy = e.clientY - antes.y;
      movido += Math.abs(dx) + Math.abs(dy);
      gv.cx -= dx / gv.escala; gv.cz -= dy / gv.escala;
      arrastre.set(e.pointerId, { x: e.clientX, y: e.clientY }); pedir();
    } else if (arrastre.size === 2) {
      arrastre.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...arrastre.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = gCanvas.getBoundingClientRect();
      if (pinza > 0 && d > 0) zoomEn(d / pinza, (a.x + b.x) / 2 - r.left - gCanvas.clientLeft, (a.y + b.y) / 2 - r.top - gCanvas.clientTop);
      pinza = d;
    }
  });
  function escoger(p: { px: number; py: number }): void {
    const paso = est.pasos.find(r => Math.abs(r.px - p.px) <= Math.max(16, r.ancho / 2) && Math.abs(r.py - p.py) <= Math.max(16, r.alto / 2));
    const mejor = paso?.m ?? marcadorBajo(est.ultimos, gv, p, 16, (m) => m.tipo !== "tu");
    if (mejor) elegir({ ...mejor, id: mejor.id === "destino" && est.destino ? est.destino.id : mejor.id });
    else {
      const w = desproyectar(gv, p.px, p.py), x = Math.round(w.x * 10) / 10, z = Math.round(w.z * 10) / 10;
      elegir({ id: `punto:${x},${z}`, nombre: tx("Chosen point", "Punto elegido"), tipo: "lugar", x, z });
    }
  }
  const soltar = (e: PointerEvent) => {
    if (!arrastre.has(e.pointerId)) return;
    arrastre.delete(e.pointerId);
    if (arrastre.size === 0 && movido < 6 && e.type === "pointerup") escoger(punto(e));
    if (arrastre.size < 2) pinza = 0;
  };
  gCanvas.addEventListener("pointerleave", () => { gCanvas.removeAttribute("title"); if (est.sobre) { est.sobre = ""; pedir(); } });
  gCanvas.addEventListener("pointerup", soltar); gCanvas.addEventListener("pointercancel", soltar);
  gCanvas.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); const p = punto(e); zoomEn(Math.exp(-(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * 0.0015), p.px, p.py); }, { passive: false });
  gCanvas.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter" || e.code === "Space") {
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) escoger({ px: gv.ancho / 2, py: gv.alto / 2 });
      return;
    }
    const paso = (e.shiftKey ? 8 : 80) / gv.escala, centrar = () => { if (est.yo) { gv.cx = est.yo.x; gv.cz = est.yo.z; } };
    // arrows by position, + − 0 by the character (a Spanish keyboard has «+» where others have «]»)
    const k: Record<string, () => void> = {
      ArrowLeft: () => { gv.cx -= paso; }, ArrowRight: () => { gv.cx += paso; }, ArrowUp: () => { gv.cz -= paso; }, ArrowDown: () => { gv.cz += paso; },
      "+": () => zoomEn(1.25), "-": () => zoomEn(0.8), "0": centrar, Home: centrar,
    };
    const f = k[e.code] ?? (e.key.length === 1 ? k[e.key] : undefined);
    if (!f) return;
    e.preventDefault(); e.stopPropagation(); f(); pedir(); // the map's keys never walk you nor move the camera
  });
  gMas.addEventListener("click", () => zoomEn(1.25));
  gMenos.addEventListener("click", () => zoomEn(0.8));
  gCentro.addEventListener("click", () => { if (est.yo) { gv.cx = est.yo.x; gv.cz = est.yo.z; pedir(); } });
}
