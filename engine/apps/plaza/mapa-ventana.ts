// The elements of the big map: the drawing with its controls, the detail card, the places button, the search and the list.
import type { Marcador } from "../../packages/client/src/mapa.ts";
import { t as tr } from "../../packages/client/src/idioma.ts";
import { ligar, tx } from "../../packages/feature/src/idioma.ts";
import { boundedLoad } from "./bounded-load.ts";
import { conSusHojas } from "./hojas.ts";
import { el } from "./dom.ts";
import { boton, botonera, campo, grupo, nota } from "./piezas.ts";
import type { EstadoMapa } from "./mapa-contexto.ts";

export function armarVentana(c: {
  est: EstadoMapa;
  vivo(): boolean; irAlPunto(m: Marcador): void; marcarDestino(m: Marcador): void; alBuscar(): void; avisar(texto: string): void;
}) {
  const { est } = c;
  const zonaLienzo = document.createElement("div"); zonaLienzo.className = "lienzo";
  const gCanvas = document.createElement("canvas"); gCanvas.tabIndex = 0;
  gCanvas.setAttribute("role", "img");
  ligar(gCanvas, "aria-label", "North up. Arrows: pan. Enter or Space: pick the centre. + and −: zoom. 0: centre on you. Markers are also in the list.", "Norte arriba. Flechas: mover la vista. Intro o espacio: elegir el punto central. + y −: acercar y alejar. 0: centrar en ti. Las marcas también están en la lista.");
  const gMas = boton("+"), gMenos = boton("−"), gCentro = boton("");
  ligar(gCentro, "textContent", "Centre", "Centrar");
  for (const attr of ["aria-label", "title"]) {
    ligar(gMas, attr, "Zoom in", "Acercar la vista"); ligar(gMenos, attr, "Zoom out", "Alejar la vista");
    ligar(gCentro, attr, "Centre on you", "Centrar en ti");
  }
  const gFiltro = boton("", { icono: "magnifying-glass" });
  ligar(gFiltro, "aria-label", "Markers by layer", "Marcas por capa"); ligar(gFiltro, "title", "Markers by layer", "Marcas por capa");
  gFiltro.setAttribute("aria-haspopup", "dialog"); gFiltro.setAttribute("aria-controls", "mapa-filtro");
  const estadoImagen = nota(""); estadoImagen.className += " estado-imagen"; estadoImagen.setAttribute("role", "status");
  zonaLienzo.append(gCanvas, botonera(gMenos, gCentro, gMas), estadoImagen);
  const detalle = document.createElement("section"); detalle.className = "detalle"; detalle.setAttribute("aria-live", "polite"); ligar(detalle, "aria-label", "Details", "Detalle");
  // The book borrows this trigger as well as the live marker list. Load the collection only on demand.
  const sitios = boton(""); sitios.id = "mapa-sitios"; sitios.hidden = !est.puntos.length;
  sitios.setAttribute("aria-haspopup", "dialog");
  ligar(sitios, "textContent", "Map places", "Sitios del mapa");
  let listaSitios: ReturnType<typeof import("./mapa-sitios.ts").listaSitios> | undefined;
  // A failed download is asked for again on the next press, three times in all; the live list below keeps working.
  const trozoSitios = boundedLoad(conSusHojas(() => import("./mapa-sitios.ts")));
  sitios.onclick = async () => {
    let m: typeof import("./mapa-sitios.ts");
    try { m = await trozoSitios.get(); } catch (e) {
      console.warn(`[map places] did not load: ${(e as Error)?.message ?? e}`);
      if (c.vivo()) c.avisar(trozoSitios.exhausted()
        ? tx("Map places did not load. Reload the page to try again.", "Los sitios del mapa no se han cargado. Recarga la página para intentarlo de nuevo.")
        : tx("Map places did not load. Press again to retry.", "Los sitios del mapa no se han cargado. Pulsa otra vez para reintentarlo."));
      return;
    }
    if (!c.vivo()) return;
    listaSitios ??= m.listaSitios(() => est.puntos, () => est.yo, punto => {
      c.irAlPunto(punto);
      if (est.destino?.id !== punto.id) c.marcarDestino(punto);
      detalle.querySelector<HTMLButtonElement>("button:not(.volver)")?.focus();
    });
    listaSitios.abrir();
  };
  // The old search still covers moving markers and hidden layers, never the places above.
  const buscar = campo({ tipo: "search", alEscribir: () => {
    c.alBuscar();
    // Keep both the field and the first result in view even when Tab only exposed the field's edge.
    hLista.scrollIntoView({ block: "start" });
  } }); buscar.id = "mapa-buscar";
  ligar(buscar, "placeholder", "Search markers…", "Buscar marcas…");
  ligar(buscar, "aria-label", "Search markers in all layers", "Buscar marcas en todas las capas");
  const hLista = grupo(tr("mapa.lista")); hLista.id = "mapa-lista-titulo"; hLista.tabIndex = -1;
  const lista = el("ul", { id: "mapa-lista" }); lista.setAttribute("aria-labelledby", hLista.id);
  const busqueda = el("div", { className: "lb-mapa-busqueda" }, buscar, gFiltro);

  return {
    zonaLienzo, gCanvas, gMas, gMenos, gCentro, gFiltro, estadoImagen, detalle, sitios, hLista, busqueda, buscar, lista,
    /** You moved: the open list of places (if any) may need its distances again. */
    moverSitios(yo: { x: number; z: number }): void { listaSitios?.mover?.(yo); },
  };
}
