// The book and the standalone dialog provide the same three slots. Only one copy of the controls exists.
import { tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { boton, dosPaginas, leer, volverALista } from "./piezas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import "./libro-mapa.css";

export function paginasMapa(cuerpo: HTMLElement) {
  const { raiz, izq, pag } = dosPaginas(cuerpo, "lb-mapa");
  raiz.addEventListener("keydown", e => { if (teclaDeBoton(e)) e.stopPropagation(); });
  const lienzo = el("div", { className: "lb-mapa-plano" }), detalle = el("div"), lista = el("div");
  const volver = volverALista(raiz, tx("Layers and markers", "Capas y marcas"));
  const mostrar = (): void => leer(raiz);
  const ver = boton(tx("View map", "Ver mapa"), { icono: "map-trifold", alPulsar: () => { mostrar(); volver.focus(); } });
  ver.classList.add("lb-volver");
  volver.addEventListener("click", () => ver.focus());
  izq.append(ver, lista);
  pag.append(volver, lienzo, detalle);
  mostrar();
  return { lienzo, detalle, lista, mostrar };
}
