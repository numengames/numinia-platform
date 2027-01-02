// The door of the settings window: menu-ajustes-ui.ts waits for the first frame, or for whoever presses the gear first.
// A failed download is shown, asked again on the next press (three requests per page at most), and closing drops the press.
import { tx } from "../../packages/feature/src/idioma.ts";
import { boundedLoad } from "./bounded-load.ts";
import { anunciar } from "./paneles.ts";
import { crearPuerta } from "./puerta.ts";
import { ventanas } from "./ventanas.ts";

/** The one way to Settings from elsewhere (key, book index, bar slot, game menu): the same `#ajustes`, through its gear.
 * Already open, it comes to the front instead of closing, unless `alternar` asks for the gear's own open/close. */
export function abrirAjustes(alternar = false): void {
  const dlg = document.getElementById("ajustes") as HTMLDialogElement | null;
  if (dlg?.open && !alternar) { ventanas.alFrente("ajustes"); document.getElementById("ajustes-titulo")?.focus(); return; }
  document.getElementById("ajustes-abrir")?.click();
}

type Ventana = { abrir(): boolean; cerrar(): void; abierto(): boolean };

export function montarAjustesPuerta(cargar: () => Promise<Ventana>) {
  const trozo = boundedLoad(cargar);
  const ventana = crearPuerta(() => trozo.get(), "ajustes");
  let quiere = false; // asked to open while the chunk was on its way
  return {
    /** True when it opens now or will open when it lands; false once no more requests are left. */
    abrir(): boolean {
      const w = ventana.real(); if (w) return w.abrir();
      const queda = !trozo.exhausted();
      if (quiere) return queda;
      quiere = true;
      void ventana.cargarYa().then((x) => { if (quiere) { quiere = false; x.abrir(); } }, () => {
        if (!quiere) return;
        quiere = false;
        anunciar(trozo.exhausted() ? tx("Settings could not load; reload the page", "Los ajustes no se han podido cargar; recarga la página") : tx("Settings could not load; try again", "Los ajustes no se han podido cargar; vuelve a probar"));
      });
      return queda;
    },
    cerrar(): void { quiere = false; ventana.real()?.cerrar(); },
    get abierto(): boolean { return ventana.real()?.abierto() ?? false; },
  };
}
