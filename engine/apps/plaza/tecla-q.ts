// Q in the dialogue box (the last option). Apart from dialogo.ts because its capture listener must keep its place among
// the page's listeners even though the box itself lands after the first frame.
import { teclas } from "./teclas.ts";
import { escribiendo, construyendo } from "./interactuar.ts";

type Ctl = { dialogo(): { pnj?: string; opciones: string[] } | null; elegir(n: number): unknown };

/** A judge, by the naming of its id (`qa-juez-…`, `…-juez-…`): its answers are verdicts, so no stray key may give one.
 *  Only digits, a click or a tap, or Tab + Enter answer it. */
export const esJuez = (d: { pnj?: string } | null): boolean => contextoQa && /(^|-)juez(-|$)/.test(d?.pnj ?? "");

// QA context = the server allows QA mode (its /status), whatever the address says. Held until a status says otherwise.
let contextoQa = true;
export const ponerContextoQa = (permitida: boolean): void => { contextoQa = permitida; };

const guardadas = new WeakSet<HTMLElement>();
/** Puts the focus on the box itself: Enter or Space there presses nothing and does not reach the world (Enter opens the chat). */
export function enfocarCaja(caja: HTMLElement): void {
  if (!guardadas.has(caja)) {
    guardadas.add(caja);
    caja.addEventListener("keydown", (e) => { if (e.target === caja && /^(Enter|NumpadEnter|Space)$/.test(e.code)) { e.preventDefault(); e.stopPropagation(); } });
  }
  caja.tabIndex = -1;
  caja.focus({ preventScroll: true });
}

/** `cargando`: the box has not landed yet. A Q said to someone then stays in the conversation and chooses nothing. */
export function montarTeclaQ(c: Ctl, caja: HTMLElement, view: Parameters<typeof construyendo>[0], cargando: () => boolean = () => false): void {
  addEventListener("keydown", (e) => {
    const sinCaja = cargando() && !!c.dialogo();
    if (!teclas.es(e, "soltar") || (caja.hidden && !sinCaja) || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || construyendo(view)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const d = c.dialogo(), n = d?.opciones.length ?? 0;
    if (!sinCaja && !e.repeat && n >= 2 && !esJuez(d)) c.elegir(n);
  }, true);
}
