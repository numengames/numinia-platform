// The rows of Settings that leave for another window: «Controls and keys» and «Edit interface». Each one closes Settings first, so
// nothing is left stacked under what opens; the focus goes back first and the destination then takes it.
import { fila } from "./piezas.ts";

export function acceso(o: { id: string; icono: string; nombre: string; sub?: string; tecla?: string; cerrar(): void; ir(): void }): HTMLButtonElement {
  const b = fila({ icono: o.icono, nombre: o.nombre, ...(o.sub ? { sub: o.sub } : {}), ...(o.tecla ? { marca: o.tecla } : { va: true }), alPulsar: () => {
    o.cerrar();
    const foco = document.activeElement as HTMLElement | null;
    if (foco?.closest?.("#ajustes")) foco.blur(); // never leave the focus inside the window that just closed
    o.ir();
  } });
  b.id = o.id;
  b.setAttribute("data-sale-de-ajustes", ""); // ajustes-foco.ts: a pending return to the menu is dropped
  return b;
}
