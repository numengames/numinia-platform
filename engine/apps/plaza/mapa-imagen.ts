// The zone's picture: asking the view for it, painting it as an old map (Map v2.2) and the big map's sharp window.
import { preparar, pintarVentana, ventanaDeVista, leerFondo } from "../../packages/client/src/mapa-pintado.ts";
import type { Preparado, PALETAS } from "../../packages/client/src/mapa-pintado.ts";
import type { Vista, crearLimitador } from "../../packages/client/src/mapa.ts";
import type { ImagenCenital } from "../../packages/render/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { ventanaVisible, capaCubre } from "./mapa-logica.ts";
import type { HostMapa, EstadoMapa } from "./mapa-contexto.ts";

const IMAGEN_MS = 5000;            // the zone's picture is regenerated at most every 5 s, only while the big map is open (U14: or, in a world cut with mapa.corte, when its minimap's zone changed)

export function crearImagen(c: {
  h: HostMapa; est: EstadoMapa; gv: Vista; pintado: boolean; paleta: (typeof PALETAS)["pintado"]; papelCss: string;
  estadoImagen: HTMLElement; limMini: ReturnType<typeof crearLimitador>; limGrande: ReturnType<typeof crearLimitador>;
  /** Somebody can see the big map. */
  vivo(): boolean; pedir(): void;
}) {
  const { h, est, gv, pintado, paleta, papelCss, estadoImagen, limMini, limGrande, vivo, pedir } = c;
  let generando = false;
  // ---------- Map v2.2: the painted zone. The render (`imagen`) is only the input; `prep` = its soft masks (once per picture);
  // `capaMini` = the whole picture painted once (the minimap's background); `capa` = the window the big map is looking at,
  // painted at the screen's own resolution and repainted (debounced) when the view moves away from it: never a stretched bitmap.
  let prep: Preparado | null = null, prepDe: ImagenCenital | null = null;
  let capa: { canvas: HTMLCanvasElement; x0: number; z0: number; x1: number; z1: number; escala: number } | null = null, capaPintadas = 0;
  const mobil = h.view.power.mobile;
  const lienzoNuevo = (w: number, hh: number): HTMLCanvasElement => { const c = document.createElement("canvas"); c.width = w; c.height = hh; return c; };
  const aCanvas = (px: Uint8ClampedArray, w: number, hh: number, c?: HTMLCanvasElement): HTMLCanvasElement => { const cv = c && c.width === w && c.height === hh ? c : lienzoNuevo(w, hh); cv.getContext("2d")!.putImageData(new ImageData(px as Uint8ClampedArray<ArrayBuffer>, w, hh), 0, 0); return cv; };
  function prepararPintado(): void {
    const { imagen } = est;
    if (!pintado || !imagen || prepDe === imagen) return;
    prep = preparar(imagen.rgba, imagen.px, leerFondo(imagen.fondo)); prepDe = imagen; capa = null;
    const S = mobil ? 640 : 1024; // the minimap's bitmap: it is shown small, one whole-zone painting is plenty
    est.capaMini = { ...imagen, fondo: papelCss, px: S, canvas: aCanvas(pintarVentana(prep, { u0: 0, v0: 0, u1: imagen.px, v1: imagen.px }, S, S, paleta, 1.1), S, S) };
    limMini.forzar(); limGrande.forzar();
  }
  /** Paint the window the big map sees (plus an eighth around it) at the screen's resolution. */
  function pintarCapa(): void {
    const { imagen } = est;
    if (!prep || !imagen) return;
    const dpr = Math.min(2, devicePixelRatio || 1), vis = ventanaVisible(gv);
    const w = ventanaDeVista(imagen, vis, gv.escala, dpr, mobil ? 900 : 1600);
    const salida = w.w / (w.mundo.x1 - w.mundo.x0); // output px per metre
    const px = pintarVentana(prep, w.ventana, w.w, w.h, paleta, 1.1 * Math.min(1.5, Math.max(0.8, dpr)));
    capa = { canvas: aCanvas(px, w.w, w.h, capa?.canvas), ...w.mundo, escala: salida / dpr }; capaPintadas++;
  }
  const capaVale = (): boolean => !!capa && capaCubre(capa, gv);
  async function generarImagen(alAbrir: boolean): Promise<void> {
    const v = h.view.cenitalVersion?.() ?? 0, ahora = performance.now();
    if (!h.view.cenital || generando || (est.imagen && v === est.imagenV) || (!alAbrir && ahora - est.imagenT < IMAGEN_MS)) return;
    generando = true; est.imagenT = ahora;
    estadoImagen.textContent = tx("Drawing the area from above…", "Dibujando la zona desde arriba…");
    try {
      const img = await h.view.cenital({ px: h.view.power.mobile ? 256 : 512, incluir: est.yo ?? undefined });
      est.imagen = img; est.imagenV = v; est.imagenes++;
      estadoImagen.textContent = "";
      prepararPintado();
      limMini.forzar(); limGrande.forzar();
      if (vivo()) pedir(); // a picture made for the minimap (U14) does not redraw a closed big map
    } catch { estadoImagen.textContent = tx("The background could not be drawn. You can still use the markers.", "No se pudo dibujar el fondo. Puedes seguir usando las marcas."); }
    finally { generando = false; }
  }

  return { generar: generarImagen, pintarCapa, capaVale, prep: () => prep, capa: () => capa };
}
