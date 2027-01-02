// Panels of the page (J5: the big map and the player sheet): a dialog that opens and closes with its key and its
// button, gives focus back where it was, and never takes a key typed in a text box. On a computer several are open at once
// (ventanas.ts keeps them stacked: the one you touch is in front, Escape closes that one); a phone shows one sheet at a time.

/** Typing never moves you (J3's one rule for every key listener of the page). */
import { escribiendo } from "./escribiendo.ts";
import { perfil } from "./perfil-aparato.ts";
import { teclas, teclaLibre } from "./teclas.ts";
import { alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { esMovil } from "../../packages/client/src/movil.ts"; // U24: a phone names no key
import { pintarCerrar } from "./cerrar.ts";
import { hacerArrastrable } from "./arrastrar.ts";
import { marcoDeId, vestirMarco } from "./marco-casa.ts";
import { registrarEnPagina, ventanas } from "./ventanas.ts";
import { teclado, MUNDO } from "./teclado.ts";
export { escribiendo };

/** Say something politely to screen readers (the page's aria-live region, as the features' announcements do). */
const oyentes: Array<(texto: string) => void> = [];
/** Whoever shows notices to eyes (U3: the stack at the top) hears what is said to ears. */
export function alAnunciar(fn: (texto: string) => void): void { oyentes.push(fn); }
export function anunciar(texto: string): void {
  for (const fn of oyentes) try { fn(texto); } catch { /* a sighted twin never breaks the announcement */ }
  decirALectores(texto);
}
/** A server refusal is shown as well as read (true = done). Quests draw their own note, so theirs stays as it was. */
export function anunciarRechazo(a: { feature: string; event: string }, texto: string): boolean {
  if (a.event !== "rechazado" || a.feature === "misiones") return false;
  anunciar(texto);
  return true;
}
/** Only the live region (screen readers): what eyes already see (a window opening) is not repeated as a notice. */
export function decirALectores(texto: string): void {
  const box = document.getElementById("avisos");
  if (!box) return;
  const p = document.createElement("p"); p.textContent = texto; box.appendChild(p);
  while (box.childElementCount > 3) box.firstElementChild!.remove();
}

export type Dialogo = { dialog: HTMLDialogElement; cuerpo: HTMLElement; abrir(): void; cerrar(): void; alternar(): void; readonly abierto: boolean };
ventanas.alDecir(decirALectores); // which window opened, to screen readers only
/** Close every open window (panels, book, Settings). */
export function cerrarDialogos(): void { ventanas.cerrarTodas(); }

/** A phone shows a panel as a sheet over the whole screen (modal); everywhere else a panel floats over the world: the
 * world beneath stays clickable and the panel moves by its title bar (arrastrar.ts). Decided by device class. */
export const flotante = (): boolean => { try { return !esMovil(perfil().clase); } catch { return true; } };
/** A phone sheet is modal (the world behind is locked) unless the action bar is on screen: then it stays a plain sheet that stops above
 * the bar (mapa.css / marco-casa.css) so you can still drag from it onto the bar. Decided by what is shown, never by device name. */
export const barraVisible = (): boolean => { const b = document.getElementById("acciones"); return !!b && b.getClientRects().length > 0; };

/** A dialog with a title and a close button; `tecla` (e.g. "KeyM") and `boton` open and close it. Escape closes it.
 * On a computer opening one leaves the others open; on a phone it closes them (one sheet at a time). */
export function crearDialogo(o: { id: string; titulo: string | (() => string); tecla: string; /** keymap v1: the action of teclas.ts that opens it; the key in effect (Yours or Default) wins over `tecla` */ accion?: string; boton: HTMLButtonElement; alAbrir?: () => void; alCerrar?: () => void; noConstruyendo?: boolean; /** may this person open it now? (a window only some may use: its key does nothing while its button is hidden) */ permitido?: () => boolean }): Dialogo {
  const dialog = document.createElement("dialog");
  dialog.id = o.id; dialog.className = "panel-j5"; dialog.setAttribute("aria-labelledby", `${o.id}-titulo`);
  const cabeza = document.createElement("header");
  const h2 = document.createElement("h2"); h2.id = `${o.id}-titulo`; const titular = (): void => { h2.textContent = typeof o.titulo === "function" ? o.titulo() : o.titulo; }; titular(); if (typeof o.titulo === "function") alCambiarIdioma(titular);
  const cerrarB = document.createElement("button"); cerrarB.type = "button"; cerrarB.className = "cerrar";
  const letraDe = (): string => (o.accion ? teclas.etiqueta(o.accion) : o.tecla.replace(/^Key/, ""));
  const rotular = (): void => {
    const letra = letraDe();
    cerrarB.setAttribute("aria-keyshortcuts", letra ? `${letra} Escape` : "Escape"); // the look and the words: cerrar.ts (only the X, its name «Close» for screen readers and the tooltip)
    o.boton.setAttribute("aria-keyshortcuts", letra);
  };
  pintarCerrar(cerrarB, { tecla: letraDe });
  if (o.accion) teclas.alCambiar(rotular);
  alCambiarIdioma(rotular); rotular();
  cabeza.append(h2, cerrarB);
  const cuerpo = document.createElement("div"); cuerpo.className = "cuerpo";
  dialog.append(cabeza, cuerpo);
  vestirMarco(dialog, marcoDeId(o.id)); // the house frame (marco-casa.ts): every dialog of the page wears it
  document.body.appendChild(dialog);
  o.boton.setAttribute("aria-haspopup", "dialog"); o.boton.setAttribute("aria-controls", o.id);
  o.boton.setAttribute("aria-expanded", "false"); rotular();
  let volver: Element | null = null, pendiente = false;
  const mover = hacerArrastrable(dialog, cabeza, `numinia.panel.${o.id}`, flotante);
  function devolverFoco(): void {
    const origen = volver;
    volver = null;
    if (origen instanceof HTMLElement && origen.isConnected) origen.focus({ preventScroll: true });
  }
  const d: Dialogo = {
    dialog, cuerpo,
    get abierto() { return dialog.open; },
    abrir() {
      if (dialog.open) { ventanas.alFrente(o.id); return; }
      ventanas.turno(o.id); // a section of the book takes the place of the one that was open
      volver = !flotante() && document.activeElement === o.boton && !porTeclado ? null : document.activeElement;
      // The book folds before it presses its hidden door. Capture the visible launcher before aria-expanded reveals that door.
      if (flotante() && volver === document.body && o.boton.hasAttribute("data-en-libro")) volver = document.getElementById("misiones");
      pendiente = true;
      if (flotante()) { dialog.show(); ventanas.abrio(o.id); mover.recolocar(true); } // the spot is read once it is shown: it needs the real size
      else if (barraVisible()) { ventanas.abrio(o.id, true); mover.centrar(); dialog.show(); } // a sheet that leaves the action bar reachable (see barraVisible)
      else { ventanas.abrio(o.id, true); mover.centrar(); dialog.showModal(); }
      o.boton.setAttribute("aria-expanded", "true");
      o.alAbrir?.();
      if (flotante()) mover.recolocar(true); // `alAbrir` fills the window (Phrases, People, Bag…): its height changed, and a spot kept as fractions of the room left must be measured with the real size
    },
    cerrar() {
      if (!dialog.open) return;
      const delante = ventanas.frente() === o.id;
      dialog.close(); ventanas.cerro(o.id);
      o.boton.setAttribute("aria-expanded", "false");
      if (delante) devolverFoco(); else volver = null;
    },
    alternar() { if (dialog.open) d.cerrar(); else d.abrir(); },
  };
  let porTeclado = true;
  registrarEnPagina({ id: o.id, el: dialog, familia: marcoDeId(o.id).marco === "libro" ? "libro" : undefined, titulo: () => h2.textContent ?? o.id, abierta: () => dialog.open, cerrar: () => d.cerrar(), retiene: () => !!dialog.querySelector("[data-esc-propio]") });
  dialog.addEventListener("close", () => {
    if (dialog.open || !pendiente) return; // Ignore queued closes across a reopen, even open-close-open-close.
    pendiente = false;
    if (ventanas.sello(o.id)) { // native close, not d.cerrar()
      ventanas.cerro(o.id);
      o.boton.setAttribute("aria-expanded", "false");
      const f = document.activeElement;
      if (!f || f === document.body || dialog.contains(f)) devolverFoco();
    }
    volver = null;
    o.alCerrar?.();
  });
  // touches, drags and wheels inside a panel belong to it: never the walking joystick nor the camera
  for (const t of ["pointerdown", "wheel"]) dialog.addEventListener(t, (e) => e.stopPropagation());
  cerrarB.addEventListener("click", () => d.cerrar());
  // Escape: ventanas.ts closes the window in front (a floating panel is not modal, so the browser would not)
  o.boton.addEventListener("click", (e) => { porTeclado = e.detail === 0; d.alternar(); porTeclado = true; });
  teclado.escuchar({ id: `panel:${o.id}`, capa: MUNDO, propio: true, enCampo: true, pulsar: (e) => {
    if (e.repeat || e.isComposing || e.defaultPrevented || e.altKey || escribiendo(e) || (o.permitido && !o.permitido()) || !(o.accion ? teclas.es(e, o.accion) && teclaLibre(e) : !e.ctrlKey && !e.metaKey && e.code === o.tecla) || (o.noConstruyendo && document.body.classList.contains("construyendo"))) return; // noConstruyendo: the builder owns that letter while building
    e.preventDefault();
    d.alternar();
  } });
  return d;
}
