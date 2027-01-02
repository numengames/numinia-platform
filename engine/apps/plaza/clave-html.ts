// clave, the text box of the page (apps/plaza/clave.ts drives it): a real <input> with its <label>, so a screen reader reads the
// question, a phone opens its own keyboard (enterkeyhint=send, no autocapitalise/autocomplete/spellcheck) and a headset's system keyboard has
// something to focus. Enter sends, Esc closes, the server's word on a wrong try is read aloud (aria-live=polite).
import { RANGO } from "./capas.ts";
import { crearVentana } from "./ventana-base.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { pintarCerrar } from "./cerrar.ts";
import type { CajaClave } from "./clave.ts";

export function montarCajaClave(o: { enviar: (texto: string) => { ok: boolean; why?: string }; cerrar: () => void; abierta: () => boolean }): CajaClave {
  const ventana = crearVentana({ id: "clave-respuesta", modal: true, capa: { id: "clave", rango: RANGO.panel + 4, abierta: () => o.abierta() }, cerrar: () => o.cerrar() });
  const capa = ventana.el;
  const caja = document.createElement("form");
  caja.className = "ventana-caja ventana-clave";
  const etiqueta = document.createElement("label");
  etiqueta.htmlFor = "clave-texto"; etiqueta.className = "ventana-clave-etiqueta";
  const campo = document.createElement("input");
  Object.assign(campo, { id: "clave-texto", type: "text", maxLength: 64 });
  campo.setAttribute("enterkeyhint", "send"); campo.setAttribute("autocapitalize", "off"); campo.setAttribute("autocomplete", "off"); campo.setAttribute("spellcheck", "false");
  campo.className = "ventana-campo";
  const aviso = document.createElement("div");
  aviso.setAttribute("role", "status"); aviso.setAttribute("aria-live", "polite");
  aviso.className = "ventana-aviso ventana-clave-aviso";
  const fila = document.createElement("div");
  fila.className = "ventana-clave-fila";
  const enviar = document.createElement("button");
  enviar.type = "submit";
  enviar.className = "ventana-enviar";
  const cerrarBtn = document.createElement("button");
  cerrarBtn.type = "button"; pintarCerrar(cerrarBtn);
  fila.append(cerrarBtn, enviar);
  caja.append(etiqueta, campo, aviso, fila);
  capa.append(caja);
  alCambiarIdioma(() => { enviar.textContent = tx("Send", "Enviar"); });
  ligar(capa, "aria-label", "Written answer", "Respuesta escrita"); ligar(cerrarBtn, "title", "Close without answering", "Cerrar sin responder");

  caja.addEventListener("submit", (e) => {
    e.preventDefault();
    const r = o.enviar(campo.value);
    if (!r.ok) aviso.textContent = r.why ?? "";
    else campo.select();
  });
  cerrarBtn.addEventListener("click", () => o.cerrar());

  return {
    mostrar(pregunta) { etiqueta.textContent = pregunta; campo.value = ""; aviso.textContent = ""; ventana.mostrar(); campo.focus(); },
    ocultar() { ventana.ocultar(); aviso.textContent = ""; campo.blur(); },
    nota(texto) { aviso.textContent = texto; campo.select(); },
    enfocada: () => document.activeElement === campo,
  };
}
