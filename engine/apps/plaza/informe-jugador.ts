// The player's report shown inside the page: the same lines as the downloaded file, written as text nodes (no frame,
// no HTML parsing). A native dialog, so keyboard, touch and screen readers get it as it is.
import type { Informe } from "./informe.ts";
import { secciones, tituloJugador } from "./informe-html.ts";
import { el } from "./dom.ts";
import { boton, botonera, titulo } from "./piezas.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";

let dlg: HTMLDialogElement | null = null;
export function verInforme(leer: () => Informe, descargar: () => void): () => void {
  if (!dlg) {
    dlg = el("dialog", { id: "informe-jugador" });
    dlg.style.cssText = "box-sizing:border-box;width:min(40rem,100vw);max-width:100vw;max-height:94dvh;overflow:auto;padding:var(--n-e4);background:var(--n-sup);color:var(--n-texto);border:1px solid var(--n-contorno);border-radius:var(--n-r-marco);font:calc(15px * var(--escala-texto, 1))/1.5 var(--n-sans);overflow-wrap:anywhere";
    for (const ev of ["pointerdown", "wheel", "keydown"]) dlg.addEventListener(ev, (e) => e.stopPropagation());
    document.body.appendChild(dlg);
  }
  const d = dlg;
  const bajar = boton("", { tipo: "primario", alPulsar: descargar }), cerrar = boton("", { alPulsar: () => d.close() }), cuerpo = el("div", {});
  d.replaceChildren(botonera(bajar, cerrar), cuerpo);
  const pintar = () => cuerpo.replaceChildren(titulo(tituloJugador()),
    ...secciones(leer()).flatMap((s) => [el("h3", { textContent: s.titulo }), el("ul", {}, ...s.lineas.map((t) => el("li", { textContent: t })))]));
  const soltar = alCambiarIdioma(() => {
    d.setAttribute("aria-label", tituloJugador());
    bajar.textContent = tx("Download report", "Descargar informe");
    cerrar.textContent = tx("Close", "Cerrar");
    pintar();
  });
  d.addEventListener("close", soltar, { once: true });
  if (!d.open) d.showModal();
  // The server sends the translated book in pieces. Keep keyboard focus on the same button.
  let pendiente = false;
  return () => {
    if (!d.open || pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; if (d.open && cuerpo.isConnected) pintar(); });
  };
}
