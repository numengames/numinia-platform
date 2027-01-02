// «Controls and keys» (F1), a section of the book: on the left where else to go, how a key is changed and the way back to the
// defaults; on the right every key of the world, with its search. The rows are the ones of Settings → Controls (controles-ui.ts).
import { buscador, cabeza, dosPaginas, fila, nota, vacio } from "./piezas.ts";
import { tablaControles } from "./controles-ui.ts";
import { filtrarTeclas } from "./ajustes-busqueda.ts";
import { retenerTab } from "./ajustes-foco.ts";
import { ENTRADAS, abrirEntrada, disponible } from "./indice-juego.ts";
import { ponerAcceso } from "./marco-casa.ts";
import { teclas } from "./teclas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

void import("./ajustes-estilo.ts").catch(() => null); // the few rules of the key rows; under node there is no CSS

/** Draws the window into `cuerpo`. `cerrar` closes it: called before going through one of its doors. */
export function pintarVentanaTeclas(cuerpo: HTMLElement, cerrar: () => void): void {
  const ventana = cuerpo.closest("dialog");
  if (ventana) {
    ponerAcceso(ventana, "ir-teclas");
    ventana.onkeydown = (e) => {
      if (retenerTab(ventana, e) || e.key === "Enter" || e.key === " ") e.stopPropagation();
    };
  }
  const { izq, pag } = dosPaginas(cuerpo, "teclas");
  const puertas = ["ir-ajustes", "ir-saber", "ir-editar"].flatMap((id) => ENTRADAS.filter((x) => x.id === id && disponible(x)));
  izq.append(...cabeza(tx("Default and personal keys", "Teclas de serie y personales"), tx("Controls", "Controles")),
    ...puertas.map((x) => fila({ icono: x.icono, nombre: x.nombre(), va: true, alPulsar: () => { cerrar(); abrirEntrada(x); } })),
    nota(tx("Choose a key and press the new one. Esc cancels.", "Selecciona una tecla y pulsa la nueva. Esc cancela.")));
  const lista = tablaControles(teclas, { mandos: izq });
  const nada = vacio("magnifying-glass", tx("No action matches.", "Ninguna acción coincide."), tx("Try another word.", "Prueba con otra palabra.")); nada.hidden = true;
  let busqueda = "";
  const filtrar = (): void => { nada.hidden = filtrarTeclas(lista, busqueda) > 0; };
  // a change of keys draws the rows again: what is typed in the search still applies
  new MutationObserver(() => { if (busqueda.trim() && !lista.querySelector(".escuchando")) filtrar(); }).observe(lista, { childList: true, subtree: true });
  pag.append(...cabeza("", tx("Keyboard", "Teclado")), buscador(tx("Search an action", "Buscar acción"), (v) => { busqueda = v; pag.scrollTop = 0; filtrar(); }), nada, lista);
}
