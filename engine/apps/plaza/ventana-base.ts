// The shell of a small hand-built window: role=dialog, its layer (capas.ts), show and hide, and the focus given back.
// The look is in tema.css (`.ventana-*`). A panel with a title bar that opens from a key and a button is `crearDialogo` (paneles.ts).
import { capa as registrarCapa } from "./capas.ts";

export type Ventana = {
  el: HTMLElement;
  /** Shows it. True when it was closed: the caller then moves the focus inside. */
  mostrar(): boolean;
  /** Hides it; a focus that was inside goes back to where it was when the window opened. */
  ocultar(): void;
};

export type OpcionesVentana = {
  /** Default `div`. */
  etiqueta?: "div" | "section";
  id: string;
  /** Modal: a veil over the page with the content centred; a tap on the veil closes. */
  modal: boolean;
  /** Its layer for Escape and «back» (capas.ts). */
  capa: { id: string; rango: number; abierta?: () => boolean };
  /** What Escape and the veil do; the close button is the caller's. */
  cerrar: () => void;
};

export function crearVentana(o: OpcionesVentana): Ventana {
  const el = document.createElement(o.etiqueta ?? "div");
  el.id = o.id;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", String(o.modal));
  if (o.modal) {
    el.className = "ventana-velo";
    el.addEventListener("click", (e) => { if (e.target === el) o.cerrar(); });
  }
  el.hidden = true; el.style.display = "none"; // an inline display beats the [hidden] attribute, so show/hide drives display too
  document.body.append(el);
  registrarCapa({ id: o.capa.id, rango: o.capa.rango, abierta: o.capa.abierta ?? (() => !el.hidden), cerrar: o.cerrar, el: () => el });
  let volver: HTMLElement | null = null;
  return {
    el,
    mostrar() {
      const nueva = !!el.hidden;
      if (nueva) volver = document.activeElement as HTMLElement | null;
      el.hidden = false; el.style.display = o.modal ? "grid" : "block";
      return nueva;
    },
    ocultar() {
      const dentro = !!el.contains?.(document.activeElement);
      el.hidden = true; el.style.display = "none";
      if (dentro) volver?.focus?.({ preventScroll: true });
      volver = null;
    },
  };
}
