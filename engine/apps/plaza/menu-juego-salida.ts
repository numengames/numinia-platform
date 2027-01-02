// «Leave the world?», as two pages: «Match» on the left, the question on the right. One drawing for the two places that ask it:
// the game menu (menu-juego.ts) and the book's index (indice-juego-seccion.ts).
import { botonera, boton, cabeza, fila } from "./piezas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export function paginasDeSalida(izq: HTMLElement, pag: HTMLElement, o: { idPregunta: string; juego(): void; seguir(): void; salir(): void }): { seguir: HTMLButtonElement; salir: HTMLButtonElement; pregunta: string } {
  const texto = tx("Leave this world? You will have to reload the page to come back.", "¿Salir de este mundo? Tendrás que recargar la página para volver.");
  izq.replaceChildren(...cabeza("", tx("Session", "Partida")),
    fila({ icono: "globe-hemisphere-west", nombre: tx("Game", "Juego"), va: true, datos: { juego: "1" }, alPulsar: o.juego }),
    fila({ icono: "sign-out", nombre: tx("Leave the world", "Salir del mundo"), va: true, actual: true, alPulsar: () => seguir.focus() }));
  const pregunta = document.createElement("p"); pregunta.className = "mj-aviso"; pregunta.id = o.idPregunta;
  pregunta.textContent = tx("You will have to reload the page to come back.", "Para volver tendrás que recargar la página.");
  const seguir = boton(tx("Keep playing", "Seguir jugando"), { tipo: "primario", alPulsar: o.seguir });
  seguir.dataset.stay = "1";
  const salir = boton(tx("Leave", "Salir"), { alPulsar: o.salir });
  seguir.setAttribute("aria-describedby", pregunta.id);
  const dos = botonera(seguir, salir); dos.classList.add("mj-salida");
  pag.replaceChildren(...cabeza("", tx("Leave the world?", "¿Salir del mundo?")), pregunta, dos);
  return { seguir, salir, pregunta: texto };
}
