// The book and the separate Combat window read the same live list, including the world's switches.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { crearSeccionDeLista, entradaAhora } from "./libro-acciones.ts";
import { construirConjuros } from "./libro-conjuros-datos.ts";
import { abrirLibroEn, cerrarLibro } from "./libro-contexto.ts";
import { crearDialogo } from "./paneles.ts";
import { boton, ic } from "./piezas.ts";

const conjuros = {
  seleccion: { id: "" },
  id: "conjuros" as const, titulo: () => tx("Spells", "Conjuros"), icono: "sparkle", lista: () => construirConjuros(entradaAhora()),
  vacia: () => tx("There are no spells in this world yet.", "Aún no hay conjuros en este mundo."),
  ayudaVacia: () => tx("Spells appear here when this world enables combat.", "Verás los conjuros cuando este mundo active el combate."),
};
const combate = () => tx("Combat", "Combate");
let puerta: HTMLButtonElement | undefined;

// One trigger and one registered dialog for the lifetime of the page, not one per book visit.
export function abrirCombate(): HTMLButtonElement {
  if (puerta) return puerta;
  const b = boton(combate(), { icono: "sword" }); puerta = b;
  b.addEventListener("click", cerrarLibro);
  let desmontar: (() => void) | undefined;
  const d = crearDialogo({ id: "combate-panel", titulo: combate, tecla: "", accion: "combate", boton: b,
    alAbrir: () => { desmontar = vista.montar(d.cuerpo).desmontar; },
    alCerrar: () => { desmontar?.(); d.cuerpo.replaceChildren(); },
  });
  const vista = crearSeccionDeLista({ ...conjuros, titulo: combate, terminar: d.cerrar });
  const volver = boton("", { alPulsar: () => { d.cerrar(); abrirLibroEn("conjuros"); } });
  volver.classList.add("mc-boton"); volver.replaceChildren(ic("arrow-u-up-left", 20));
  d.dialog.querySelector("header")!.prepend(volver);
  const pie = el("span"), salir = boton("", { alPulsar: d.cerrar }); salir.classList.add("mc-esc");
  d.dialog.append(el("footer", { className: "mc-pie" }, pie, salir));
  alCambiarIdioma(() => {
    b.lastElementChild!.textContent = combate();
    volver.title = tx("Back to spells", "Volver a conjuros"); volver.setAttribute("aria-label", volver.title);
    pie.textContent = tx("Separate window", "Vista independiente"); salir.textContent = tx("Esc · Back", "Esc · Volver");
  });
  return b;
}

export const seccionConjuros = crearSeccionDeLista({ ...conjuros, puerta: abrirCombate });
