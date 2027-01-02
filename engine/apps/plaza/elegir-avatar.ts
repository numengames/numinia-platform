// Optional first-visit chooser. Enter and Escape confirm the selected card.
import { el } from "./dom.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Tarjeta } from "./avatar-tarjetas.ts";
import { tarjetasAvatar, fotoAvatar } from "./avatar-lista.ts";
import { debeElegir, recordado, recordar, type Almacen } from "./elegir-avatar-clave.ts";
import { boton, cabeza, dosPaginas, ic, ilustracion, nota, parrafo, titulo } from "./piezas.ts";
import { vestirMarco } from "./marco-casa.ts";
import "./avatar.css";
import "./elegir-avatar.css";

export type OpcionesEntrada = {
  avatar: { tarjetas(): Tarjeta[]; llevas(): string | null; elegirClave(clave: string): boolean };
  mundo: string;
  nombre?: string;
  almacen: Almacen | null;
  enVR: () => boolean;
  alCerrar?: () => void;
};

export function montarElegirAvatar(o: OpcionesEntrada): { abrir(): boolean; abierto(): boolean } {
  let dlg: HTMLDialogElement | null = null;
  function abrir(): boolean {
    if (dlg?.open) return false;
    const tarjetas = o.avatar.tarjetas();
    if (!debeElegir({ activa: true, recordado: recordado(o.almacen, o.mundo), tarjetas: tarjetas.length, enVR: o.enVR() })) return false;
    let elegida = o.avatar.llevas() ?? tarjetas[0].clave;
    const d = dlg = el("dialog", { id: "elegir-avatar-panel", className: "panel-j5 elegir-avatar" });
    d.setAttribute("aria-labelledby", "elegir-avatar-titulo"); d.setAttribute("aria-describedby", "elegir-avatar-ayuda");
    const cab = titulo(tx("Choose avatar", "Elegir avatar")); cab.id = "elegir-avatar-titulo";
    const cuerpo = el("div", { className: "cuerpo" }); d.append(el("header", {}, cab), cuerpo);
    vestirMarco(d, { marco: "hoja" });
    const { izq, pag } = dosPaginas(cuerpo, "av");
    const ayuda = parrafo(tx("Choose an avatar and select Enter. You can change it later on your character sheet.", "Elige un avatar y pulsa Entrar. Podrás cambiarlo después desde tu ficha.")); ayuda.id = "elegir-avatar-ayuda";
    izq.append(...cabeza(tx("World", "Mundo"), o.mundo), parrafo(o.nombre?.trim() || tx("Guest", "Invitado")), ayuda);
    const estado = nota(""); estado.setAttribute("role", "status"); estado.setAttribute("aria-live", "polite");
    const arte = ilustracion(), actual = titulo("");
    const marcar = (clave: string) => {
      elegida = clave; lista.marcar(clave);
      const t = tarjetas.find(x => x.clave === clave);
      arte.replaceChildren(t ? fotoAvatar(t, 72) : ic("user", 72));
      actual.textContent = t?.nombre ?? tx("Your uploaded avatar", "Tu avatar subido");
      estado.textContent = t ? [t.licencia, t.credito].filter(Boolean).join(" · ") : "";
    };
    const error = nota(""); error.setAttribute("role", "alert"); error.tabIndex = -1;
    const mantener = boton(tx("Keep my current avatar", "Conservar mi avatar"), { alPulsar: () => d.close() });
    mantener.hidden = true;
    const lista = tarjetasAvatar(tarjetas, t => { error.textContent = ""; mantener.hidden = true; marcar(t.clave); }, true);
    const entrar = boton(tx("Enter", "Entrar"), { icono: "check", tipo: "primario" }); entrar.id = "elegir-avatar-entrar";
    const liberar = (): void => {
      if (dlg !== d) return;
      d.remove(); dlg = null; o.alCerrar?.();
    };
    d.addEventListener("close", liberar, { once: true });
    const terminar = (): void => {
      if (elegida !== o.avatar.llevas() && !o.avatar.elegirClave(elegida)) {
        error.textContent = tx("Could not change your avatar. Try again or keep your current one.", "No se pudo cambiar el avatar. Prueba otra vez o conserva el actual.");
        mantener.hidden = false;
        error.focus();
        return;
      }
      recordar(o.almacen, o.mundo, elegida);
      d.close(); liberar();
    };
    entrar.addEventListener("click", terminar);
    d.addEventListener("cancel", (e) => { if (!error.textContent) { e.preventDefault(); terminar(); } });
    d.addEventListener("keydown", (e) => e.stopPropagation());
    pag.append(arte, actual, entrar, error, mantener, lista.el, estado);
    document.body.appendChild(d); marcar(elegida); d.showModal();
    (lista.el.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? entrar).focus();
    return true;
  }
  return { abrir, abierto: () => !!dlg?.open };
}
