// The corner minimap: its frame and buttons, zoom and turning, its drawing and its text twin.
import { anguloFlecha, anguloBorde, enPalabras, contar, cercanos, puntoNorte } from "../../packages/client/src/mapa.ts";
import type { Vista, Marcador, crearLimitador, crearRegistro } from "../../packages/client/src/mapa.ts";
import { esMovil } from "../../packages/client/src/movil.ts"; // U24
import { tituloDe } from "../../packages/render/src/menu-secciones.ts"; // v2 paridad: the map's name is the one list's
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { perfil, esTactil } from "./perfil-aparato.ts";
import { icono } from "./iconos.ts";
import { teclas } from "./teclas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { lienzo } from "./mapa-dom.ts";
import type { EstadoMapa } from "./mapa-contexto.ts";

const RADIOS = [15, 30, 60, 120];  // minimap zoom: metres from the centre to the edge
const ZOOM_INICIAL = 1;            // the radius the minimap starts with, and the one the north button brings back

export function montarMini(c: {
  reg: ReturnType<typeof crearRegistro>; est: EstadoMapa; limMini: ReturnType<typeof crearLimitador>; pintado: boolean;
  /** The minimap's own button: it is the trigger of the big map. */
  bMapa: HTMLButtonElement;
  porOrden(ms: readonly Marcador[]): Marcador[];
  anunciar(texto: string): void;
  alternar(): void; abrirFiltro(desde: Element): void;
}) {
  const { reg, est, limMini, bMapa, porOrden, anunciar } = c;

  const mini = document.createElement("section");
  mini.id = "minimapa"; ligar(mini, "aria-label", "Minimap", "Minimapa");
  const miniCanvas = document.createElement("canvas"); miniCanvas.setAttribute("aria-hidden", "true");
  const miniTexto = document.createElement("p"); miniTexto.className = "solo-lector"; miniTexto.id = "minimapa-texto";
  // ux2-barra: the minimap IS the button of the big map (M): no «−», «+», «Mapa», «Ficha» under it (MIS-257: and the N is a button on its rim). The wheel over it
  // zooms; turning with the camera is a setting (Ajustes › Interfaz, interfaz.minimapaGira); the sheet is your card (I).
  alCambiarIdioma(() => { bMapa.title = tx(`${tituloDe("mapa")} · wheel: zoom in and out`, `${tituloDe("mapa")} · rueda: acercar y alejar`); bMapa.setAttribute("aria-label", tituloDe("mapa")); }); // v2 paridad: the name is the list's
  bMapa.append(miniCanvas);
  // MIS-257: the north is a button, not a letter painted on the canvas: it rides just inside the rim where north is (up, or swinging
  // round when the minimap turns with the camera) and pressing it puts the minimap back: centred on you, north up,
  // the usual radius. A bold «N» on an amber disc (it must read on the beige map and on a phone, where it stays: movil.css just makes it smaller).
  const caja = document.createElement("div"); caja.className = "caja";
  const bNorte = document.createElement("button"); bNorte.type = "button"; bNorte.className = "norte"; bNorte.id = "minimapa-norte";
  bNorte.innerHTML = icono("compass", 20); ligar(bNorte, "aria-label", "North up: centre the minimap on you", "Norte arriba: centrar el minimapa en ti"); ligar(bNorte, "title", "North up · centre the minimap on you", "Norte arriba · centrar el minimapa en ti");
  // Map v2.2: the filter is a panel apart, opened by a small magnifying glass on the minimap's lower-left rim (and one on the big map)
  const bFiltroMini = document.createElement("button"); bFiltroMini.type = "button"; bFiltroMini.className = "filtro-boton"; bFiltroMini.id = "minimapa-filtro";
  bFiltroMini.innerHTML = icono("magnifying-glass", 20); ligar(bFiltroMini, "aria-label", "Filter the map: what to show", "Filtrar el mapa: qué mostrar"); ligar(bFiltroMini, "title", "Filter the map: what to show", "Filtrar el mapa: qué mostrar");
  bFiltroMini.setAttribute("aria-haspopup", "dialog"); bFiltroMini.setAttribute("aria-controls", "mapa-filtro");
  // 07-12: «el mapa de la derecha no casa con el resto». The house frame (marco-casa: glass, brass hairline, stepped corners) and
  // three 44 px buttons in a column beside the disc (open the map · north up · filter), all Phosphor, in the house states (mapa.css).
  const bAbrir = document.createElement("button"); bAbrir.type = "button"; bAbrir.className = "mm-abrir"; bAbrir.id = "minimapa-libro";
  bAbrir.innerHTML = icono("map-trifold", 20); bAbrir.setAttribute("aria-haspopup", "dialog"); bAbrir.setAttribute("aria-controls", "libro");
  alCambiarIdioma(() => { const t = tituloDe("mapa"); bAbrir.title = t; bAbrir.setAttribute("aria-label", t); });
  const botonera = document.createElement("div"); botonera.className = "mm-botonera"; botonera.append(bAbrir, bNorte, bFiltroMini);
  caja.append(botonera, bMapa);
  mini.append(caja, miniTexto);
  document.body.appendChild(mini);
  // a touch here is not the walking joystick; a mouse click leaves no focus behind (Space must jump, not open the map)
  mini.addEventListener("pointerdown", (e) => e.stopPropagation());
  mini.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  bMapa.addEventListener("click", (e) => { if (e.detail > 0) bMapa.blur(); });
  const lm = lienzo(miniCanvas);
  let zoom = ZOOM_INICIAL, gira = false, recentrados = 0;
  const ponerZoom = (i: number) => { const z = Math.max(0, Math.min(RADIOS.length - 1, i)); if (z !== zoom) { zoom = z; limMini.forzar(); est.textoT = -Infinity; } };
  // the wheel over the minimap: away = farther (a bigger radius), toward you = closer; one notch, one step; never the camera's zoom
  let ruedaT = 0;
  mini.addEventListener("wheel", (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!e.deltaY || e.timeStamp - ruedaT < 120) return; // a trackpad sends dozens of tiny events: one step per gesture beat
    ruedaT = e.timeStamp;
    ponerZoom(zoom + (e.deltaY > 0 ? 1 : -1));
  }, { passive: false });
  const ponerGiro = (si: boolean) => { if (si === gira) return; gira = si; limMini.forzar(); est.textoT = -Infinity; };
  /** The north button: centred on you, north up, the usual radius. Says so for screen readers, and redraws at once. */
  let norteGrados = NaN, radioAnterior = NaN;
  function recentrarMini(): void {
    ponerZoom(ZOOM_INICIAL); ponerGiro(false); recentrados++; limMini.forzar(); est.textoT = -Infinity;
    anunciar(tx("Minimap centred on you, north up.", "Minimapa centrado en ti, norte arriba."));
  }
  bAbrir.addEventListener("click", (e) => { c.alternar(); if (e.detail > 0) bAbrir.blur(); });
  bNorte.addEventListener("click", (e) => { recentrarMini(); if (e.detail > 0) bNorte.blur(); });
  bFiltroMini.addEventListener("click", (e) => { c.abrirFiltro(bFiltroMini); if (e.detail > 0) bFiltroMini.blur(); });
  // on touch screens the features' buttons live in the bottom-right corner: sit to their left
  const acciones = document.getElementById("acciones");
  const sitio = () => { if (!esTactil()) return; /* U3: on a mouse screen the frame table places the map */ mini.style.right = acciones && acciones.childElementCount ? `${acciones.offsetWidth + 20}px` : ""; };
  if (acciones && typeof ResizeObserver === "function") new ResizeObserver(sitio).observe(acciones);
  sitio();

  const vistaMini = (): Vista => {
    const t = lm.ancho, { yo, yawYo } = est;
    return { cx: yo!.x, cz: yo!.z, escala: (t / 2 - 8) / RADIOS[zoom], giro: gira ? yawYo : 0, ancho: t, alto: t };
  };
  /** The face is a compass: ring, eight spokes, N, you in the middle. Of the map it keeps what points somewhere (destination,
   * objective: a wedge, pinned to the ring when far) and who or what is near (a small dot); the terrain is the big map's. */
  function pintarMini(v: Vista, ms: Marcador[]): void {
    const g = lm.g, t = lm.ancho, c = t / 2, r = c - 1;
    if (t < 8) return; // U20: hidden by the density dial (Mínimo) it has no size: draw nothing (and no negative radius)
    const estilo = getComputedStyle(miniCanvas), tinta = estilo.color;
    const radioN = Math.ceil(parseFloat(estilo.fontSize) / 2);
    const n = puntoNorte(v.giro, c, Math.max(0, r - radioN - 3));
    const norte = Math.atan2(n.x - c, c - n.y); // 0 = north up; the spokes and the N turn with it
    g.clearRect(0, 0, t, t);
    g.save();
    g.strokeStyle = g.fillStyle = tinta;
    g.globalAlpha = 0.22; g.lineWidth = 4; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = norte + (i * Math.PI) / 4, x = Math.sin(a), y = -Math.cos(a); g.moveTo(c + x * 3, c + y * 3); g.lineTo(c + x * (r - 5), c + y * (r - 5)); }
    g.stroke();
    g.globalAlpha = 1; g.lineWidth = 2; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke();
    const vistos: Record<string, number> = {}, cg = Math.cos(v.giro), sg = Math.sin(v.giro);
    let yaw = 0;
    for (const m of porOrden(ms)) {
      const ti = reg.tipo(m.tipo);
      vistos[m.tipo] = (vistos[m.tipo] ?? 0) + 1;
      if (m.tipo === "tu") { yaw = m.yaw ?? 0; continue; } // drawn last, over everything
      const dx = m.x - v.cx, dz = m.z - v.cz;
      const ex = (dx * cg - dz * sg) * v.escala, ey = (dx * sg + dz * cg) * v.escala, d = Math.hypot(ex, ey), rb = r - 7, fuera = d > rb;
      if (fuera && !ti.alBorde) { vistos[m.tipo]--; continue; }
      const k = fuera ? rb / d : 1, px = c + ex * k, py = c + ey * k;
      g.globalAlpha = ti.alBorde ? 1 : 0.55;
      if (ti.alBorde) triangulo(g, px, py, fuera ? anguloBorde(px, py, c, c) : 0, 4);
      else { g.beginPath(); g.arc(px, py, 2, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
    }
    g.fillStyle = tinta;
    triangulo(g, c, c, anguloFlecha(v.giro, yaw), 9);
    if (!esMovil(perfil().clase)) { // on a phone the letter rides the rim in CSS
      g.font = `${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = estilo.backgroundColor; g.beginPath(); g.arc(n.x, n.y, radioN, 0, Math.PI * 2); g.fill();
      g.fillStyle = tinta; g.fillText("N", n.x, n.y);
    }
    g.restore();
    const grados = Math.round((norte * 180) / Math.PI);
    if (grados !== norteGrados || radioAnterior !== r - radioN) {
      norteGrados = grados; radioAnterior = r - radioN;
      bNorte.style.setProperty("--norte", `${grados}deg`);
      bNorte.style.setProperty("--norte-x", `${n.x.toFixed(1)}px`);
      bNorte.style.setProperty("--norte-y", `${n.y.toFixed(1)}px`);
    }
    est.dibujado.mini = vistos;
  }

  /** The arrow head of the compass: tip at `ang` (0 = up), `s` px from the middle to the tip. */
  function triangulo(g: CanvasRenderingContext2D, x: number, y: number, ang: number, s: number): void {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.8); g.lineTo(0, s * 0.4); g.lineTo(-s * 0.72, s * 0.8); g.closePath(); g.fill();
    g.restore();
  }

  // the minimap's text twin (read in browse mode; not a live region: it never interrupts)
  let textoAntes = "";
  function textoMini(ms: Marcador[]): void {
    const { yo, destino } = est;
    if (!yo) return;
    const n = contar(ms), partes: string[] = [], tecla = teclas.etiqueta("mapa");
    for (const [id, ti] of reg.tipos()) if (n[id] && ti.enLista) partes.push(`${n[id]} ${ti.nombre.toLowerCase()}`);
    const cerca = cercanos(ms, yo, reg, 3).map((e) => `${e.nombre} (${reg.tipo(e.tipo).nombre.toLowerCase()}), ${e.texto}`);
    const t = tx(`Minimap, ${gira ? "turns with the camera" : "north up"}, ${RADIOS[zoom]} m around: ${partes.join(", ") || "nothing near"}.`, `Minimapa, ${gira ? "gira con la cámara" : "norte arriba"}, ${RADIOS[zoom]} m alrededor: ${partes.join(", ") || "nada cerca"}.`) +
      (cerca.length ? tx(` Nearest: ${cerca.join("; ")}.`, ` Lo más cerca: ${cerca.join("; ")}.`) : "") + (destino ? tx(` Destination: ${destino.nombre}, ${enPalabras(destino.x - yo.x, destino.z - yo.z)}.`, ` Destino: ${destino.nombre}, ${enPalabras(destino.x - yo.x, destino.z - yo.z)}.`) : "") +
      (!tecla || esMovil(perfil().clase) ? tx(" Tap the minimap to see where you are and the list.", " Toca el minimapa para ver dónde estás y la lista.") : tx(` Press ${tecla} to see where you are and the list.`, ` Pulsa ${tecla} para ver dónde estás y la lista.`));
    if (t !== textoAntes) { miniTexto.textContent = t; textoAntes = t; }
  }

  return {
    mini, bAbrir, vista: vistaMini, pintar: pintarMini, texto: textoMini, ponerZoom, ponerGiro, recentrar: recentrarMini,
    /** Match the canvas to its CSS size; true = it changed. */
    ajustar: (): boolean => lm.ajustar(),
    estado: () => ({ zoom, gira, radio: RADIOS[zoom], recentrados }),
  };
}
