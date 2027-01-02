// The façade of «Edit interface». edicion.ts (the panel, the silhouettes, the owner's block: ~20 kB of code) is not needed to
// draw the first frame, so menu-ajustes.ts mounts THIS: it only puts the frames where the player and the world's layer say,
// before the first frame, as always. The editor lands after that frame, takes over the same <style> and hears from here on
// what the world fixes; `abrir()` before that brings it at once and opens it when it is here.
import { ANCHO_MIN_MARCOS, MARCOS_PLAZA } from "../../packages/client/src/densidad.ts";
import { componerDisposicion, cssDisposicion, leerDisposicion, marcosMovibles } from "../../packages/client/src/disposicion.ts";
import type { Disposicion } from "../../packages/client/src/disposicion.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { alCambiarCapaMundo, capaMundo } from "./capa-mundo.ts";
import { boundedLoad } from "./bounded-load.ts";
import { anunciar } from "./paneles.ts";
import { crearPuerta } from "./puerta.ts";
import { teclaPuerta } from "./tecla-puerta.ts";

type Real = ReturnType<typeof import("./edicion.ts").montarEdicion>;
type SoloEditor = "abrir" | "deshacer" | "bloques" | "empujar" | "mostrar" | "deSerie" | "aplicarPlano" | "descartarPlano";
/** `abrir()` edits on the screen itself; `portada()` opens the book's page «Edit interface» (edicion-libro.ts), which every door uses. */
export type Edicion = Omit<Real, SoloEditor> & { abrir(): boolean; portada(): void };

/** Where this browser keeps the player's own layer. */
export const CLAVE_DISPOSICION = "numinia.ui.disposicion";

let enPagina: Edicion | null = null;
/** The editor this page mounted, for its other doors (the book's index); null in a page without one. */
export const edicionDePagina = (): Edicion | null => enPagina;

export function montarEdicionPuerta(autor?: () => Promise<void>, cargar = () => import("./edicion.ts")): Edicion {
  const ids = marcosMovibles(MARCOS_PLAZA).map((m) => m.id);
  const d: Disposicion = leerDisposicion((() => { try { return localStorage.getItem(CLAVE_DISPOSICION); } catch { return null; } })(), ids, true);
  const estilo = document.createElement("style"); estilo.id = "disposicion"; document.head.appendChild(estilo);
  const compuesto = (): Disposicion => componerDisposicion(d, capaMundo(), ids);
  const aplicar = (): void => { estilo.textContent = cssDisposicion(compuesto(), MARCOS_PLAZA); };
  aplicar();
  const capaInicial = capaMundo(), dejarCapa = alCambiarCapaMundo(aplicar);
  let quiere = false; // asked to open while the chunk was on its way
  const trozo = boundedLoad(cargar); // three requests per page at most
  const puerta = crearPuerta<Real>(async () => {
    const m = await trozo.get();
    dejarCapa(); // the editor listens from now on
    const real = m.montarEdicion(autor, { estilo, capa: capaInicial });
    if (quiere) { quiere = false; real.abrir(); }
    return real;
  }, "edicion");
  const disponible = (): boolean => innerWidth >= ANCHO_MIN_MARCOS;
  teclaPuerta("editar-interfaz", "editar", () => enPagina?.portada(), disponible);
  return enPagina = {
    get disponible(): boolean { return disponible(); },
    get abierto(): boolean { return puerta.real()?.abierto ?? false; },
    layout: () => puerta.real()?.layout() ?? d,
    compuesto: () => puerta.real()?.compuesto() ?? compuesto(),
    /** True when it is open now; before the editor is here it opens as soon as it lands. */
    abrir(): boolean {
      const r = puerta.real(); if (r) return r.abrir();
      if (!disponible()) return false;
      if (quiere) return false;
      quiere = true;
      void puerta.cargarYa().catch(() => {
        if (!quiere) return;
        quiere = false;
        anunciar(trozo.exhausted() ? tx("The editor could not load; reload the page", "El editor no se ha podido cargar; recarga la página") : tx("The editor could not load; try again", "El editor no se ha podido cargar; vuelve a probar"));
      });
      return false;
    },
    portada(): void {
      if (!disponible()) return;
      puerta.real()?.cerrar();
      void Promise.all([import("./edicion-libro.ts"), puerta.cargarYa()]).then(([m]) => m.abrirPortada(puerta.real()!, autor))
        .catch(() => anunciar(tx("The editor could not load; try again", "El editor no se ha podido cargar; vuelve a probar")));
    },
    cerrar(): void { quiere = false; puerta.real()?.cerrar(); },
    restablecer(): void { const r = puerta.real(); if (r) { r.restablecer(); return; } puerta.despues((x) => x.restablecer()); void puerta.cargarYa().catch(() => {}); },
  };
}
