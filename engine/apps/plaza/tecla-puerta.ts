// Listen before the lazy dialog exists. crearDialogo replaces this listener by id on first construction.
import { MUNDO, teclado } from "./teclado.ts";
import { teclaLibre } from "./teclas.ts";

export function teclaPuerta(id: string, accion: string, abrir: () => void, disponible: () => boolean = () => true): void {
  teclado.escuchar({ id: `panel:${id}`, accion, capa: MUNDO, pulsar: (e) => {
    if (e.repeat || e.isComposing || e.defaultPrevented || e.altKey || !teclaLibre(e) || !disponible()) return;
    e.preventDefault(); abrir();
    return true;
  } });
}
