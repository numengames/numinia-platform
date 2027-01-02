// The build key still has an answer for a visitor. These are descriptions, never a way to enter edit mode.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { crearDialogo } from "./paneles.ts";
import { boton, cabeza, dosPaginas, fila, leer, nota, titulo } from "./piezas.ts";
import { el } from "./dom.ts";

const herramientas = () => [
  { id: "build", icono: "crane-tower", nombre: tx("Build", "Construir"), uso: tx("Change the world and its objects.", "Cambiar el mundo y sus objetos.") },
  { id: "library", icono: "plus", nombre: tx("Library", "Biblioteca"), uso: tx("Place a model in the world.", "Colocar un modelo en el mundo.") },
  { id: "placed", icono: "list", nombre: tx("Placed", "Colocados"), uso: tx("Find and edit an object.", "Buscar y editar un objeto.") },
  { id: "object", icono: "cube", nombre: tx("Object", "Objeto"), uso: tx("Inspect the selected object.", "Inspeccionar el objeto seleccionado.") },
  { id: "elements", icono: "mountains", nombre: tx("Elements", "Elementos"), uso: tx("Place water, fire, smoke or dust from Environment.", "Poner agua, fuego, humo o polvo desde Entorno.") },
  { id: "wire", icono: "lightning", nombre: tx("Wiring", "Cable"), uso: tx("Choose what a button, zone or signal does.", "Elegir qué hace un botón, una zona o una señal.") },
  { id: "precision", icono: "ruler", nombre: tx("Precision", "Precisión"), uso: tx("Move, rotate or resize an object in steps.", "Mover, girar o cambiar el tamaño de un objeto por pasos.") },
];

export function accesoConstruir() {
  let indice = 0;
  // The builder owns this shortcut and checks permission before showing this explanation.
  const panel = crearDialogo({ id: "construir-acceso", tecla: "", accion: "construir", permitido: () => false, boton: el("button"), titulo: () => herramientas()[indice]!.nombre });
  const pintar = () => {
    const lista = herramientas(), h = lista[indice]!;
    panel.dialog.querySelector("header h2")!.textContent = h.nombre;
    const { raiz, izq, pag } = dosPaginas(panel.cuerpo);
    leer(raiz);
    izq.append(...cabeza(tx("World editing", "Edición del mundo"), h.nombre), fila({ nombre: tx("Game", "Juego"), icono: "globe-hemisphere-west", va: true, alPulsar: panel.cerrar }));
    const ver = boton(tx("View tools", "Ver herramientas"), { icono: "eye", alPulsar: () => {
      pag.replaceChildren(titulo(tx("Tools", "Herramientas")), ...lista.map((t, i) => fila({ nombre: t.nombre, sub: t.uso, icono: t.icono, datos: { herramienta: t.id }, va: true, alPulsar: () => {
        indice = i; pintar(); panel.dialog.querySelector<HTMLElement>("header h2")?.focus();
      } })));
      pag.querySelector("button")?.focus();
    } });
    pag.append(titulo(tx("Restricted access", "Acceso condicionado")), nota(tx("You need permission to edit this world. Ask the person who runs it for access.", "Necesitas permiso para editar este mundo. Pídeselo a quien lo administra.")), ver);
  };
  alCambiarIdioma(() => { if (panel.abierto) pintar(); });
  return { cerrar: panel.cerrar, mostrar() { if (panel.abierto) return panel.cerrar(); indice = 0; pintar(); panel.abrir(); } };
}
