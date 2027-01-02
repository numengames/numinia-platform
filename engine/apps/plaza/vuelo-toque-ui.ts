// The phone's flight buttons, drawn (MOV1). Loaded with the phone layout (movil.ts), never before the first frame. One column above
// the dash (a row beside «Saltar» when the phone lies down): «Volar» when this person may fly; in the air «Subir» and «Bajar» (hold)
// and «Aterrizar». They fire on pointerdown like «Saltar» (a finger on the stick may never send the click), keep the hold with pointer
// capture, and are touched only when what they show changes (a 300 ms look, no per-frame work). Pure rules: vuelo-toque.ts.
import { ligar } from "../../packages/feature/src/idioma.ts";
import { vistaDeVuelo } from "./vuelo-toque.ts";
import { boton as crearBoton } from "./piezas.ts";
import type { VistaVuelo } from "./vuelo-toque.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden

export type MandosDeVuelo = {
  puede: () => boolean;
  volando: () => boolean;
  volar: (activa: boolean) => void;
  subir: (on: boolean) => void;
  bajar: (on: boolean) => void;
};

/** Build the buttons into `body`; returns a function that takes them off again. */
export function montarVueloToque(body: HTMLElement, m: MandosDeVuelo, vibrar: () => void = () => {}): () => void {
  const caja = document.createElement("div");
  caja.id = "vuelo-toque"; caja.setAttribute("role", "group"); caja.hidden = true;
  ligar(caja, "aria-label", "Flight", "Vuelo");
  const boton = (id: string, en: string, es: string, enTitulo: string, esTitulo: string): HTMLButtonElement => {
    const b = crearBoton("");
    b.id = id; b.className += " tocable"; b.hidden = true;
    ligar(b, "textContent", en, es); ligar(b, "aria-label", en, es); ligar(b, "title", enTitulo, esTitulo);
    b.onkeydown = (e) => { if (e.key === " ") e.stopPropagation(); };
    b.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // not a joystick touch
    return b;
  };
  const volar = boton("vuelo-volar", "Fly", "Volar", "Take off and fly", "Despegar y volar"); // i18n-ok: the (English, Spanish) pairs go to ligar()
  const subir = boton("vuelo-subir", "Up", "Subir", "Hold to climb", "Mantén para subir"); // i18n-ok: the (English, Spanish) pairs go to ligar()
  const bajar = boton("vuelo-bajar", "Down", "Bajar", "Hold to descend", "Mantén para bajar"); // i18n-ok: the (English, Spanish) pairs go to ligar()
  const aterrizar = boton("vuelo-aterrizar", "Land", "Aterrizar", "Land where you are", "Aterrizar donde estás"); // i18n-ok: the (English, Spanish) pairs go to ligar()
  caja.append(subir, bajar, aterrizar, volar); // column-reverse: «Subir» is the one nearest the thumb

  // a tap: fires on pointerdown; the click that follows a touch is ignored; a screen reader or the keyboard sends only the click
  const toque = (b: HTMLButtonElement, hacer: () => void): void => {
    b.addEventListener("pointerdown", () => { vibrar(); hacer(); });
    b.addEventListener("click", (e) => { if (!e.detail) hacer(); });
  };
  // a hold: down starts it, up / cancel / lost capture ends it; the click of a screen reader or key is one short push
  const sostener = (b: HTMLButtonElement, poner: (on: boolean) => void): void => {
    let pulso = 0;
    b.addEventListener("pointerdown", (ev) => { clearTimeout(pulso); vibrar(); try { b.setPointerCapture(ev.pointerId); } catch { /* a synthetic pointer */ } poner(true); });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, () => poner(false));
    b.addEventListener("click", (e) => { if (!e.detail) { clearTimeout(pulso); poner(true); pulso = window.setTimeout(() => poner(false), 400); } });
  };
  toque(volar, () => m.volar(true));
  toque(aterrizar, () => { m.subir(false); m.bajar(false); m.volar(false); });
  sostener(subir, m.subir);
  sostener(bajar, m.bajar);

  let firma = "";
  const pintar = (): void => {
    const v: VistaVuelo = vistaDeVuelo(m.puede(), m.volando());
    const f = `${+v.volar}${+v.subir}${+v.bajar}${+v.aterrizar}`;
    if (f === firma) return;
    firma = f;
    const foco = document.activeElement;
    volar.hidden = !v.volar; subir.hidden = !v.subir; bajar.hidden = !v.bajar; aterrizar.hidden = !v.aterrizar;
    caja.hidden = f === "0000";
    if (foco === volar && v.subir) subir.focus();
    if (v.volar && (foco === subir || foco === bajar || foco === aterrizar)) volar.focus();
    if (!v.subir) { m.subir(false); m.bajar(false); }
  };
  const reloj = cadaVisible(pintar, 300);
  pintar();
  body.appendChild(caja);
  return () => { reloj.parar(); caja.remove(); };
}
