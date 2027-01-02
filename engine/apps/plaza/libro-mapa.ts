// M, the compass and the book open this same spread. The map keeps its canvas, picks and live rows between visits.
import { tx } from "../../packages/feature/src/idioma.ts";
import { mapaLibro } from "./libro-contexto.ts";
import type { Seccion } from "./libro-seccion.ts";
import { paginasMapa } from "./mapa-paginas.ts";
import { vacio } from "./piezas.ts";

export const seccionMapa: Seccion = {
  id: "mapa",
  titulo: () => tx("Map", "Mapa"),
  icono: "map-trifold",
  montar(cuerpo) {
    const mapa = mapaLibro();
    if (!mapa) { cuerpo.replaceChildren(vacio("map-trifold", tx("The map is not available here.", "El mapa no está disponible aquí."))); return {}; }
    const { lienzo, detalle, lista, mostrar } = paginasMapa(cuerpo);
    const prestamo = mapa.prestar(lienzo, detalle, lista);
    return { reabrir: mostrar, desmontar: prestamo.soltar };
  },
};
