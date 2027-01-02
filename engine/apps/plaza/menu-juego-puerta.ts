// The door of the game menu, the only part of it in the start bundle: the «Game menu» button, what an Escape with nothing open
// does, and the mark of the page's own full-screen exit. The menu itself (menu-juego.ts) is fetched after the first frame, or
// at once if somebody asks for it before that.
import { sinCapas } from "./capas.ts";
import { alPrimerCuadro } from "./primer-cuadro.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import type { MenuJuego, OpcionesMenu } from "./menu-juego.ts";

let salida = -Infinity;
/** Call where the page's own «Full screen» button leaves full screen: that exit must not open the menu. */
export function marcarSalidaPropia(): void { salida = performance.now(); }
export const ultimaSalidaPropia = (): number => salida;

/** Returns the button the bar's «Menú» drop-down carries, so the menu is reachable with a tap or a key, not only by a gesture. */
export function montarPuertaMenu(o: Omit<OpcionesMenu, "boton">, alCargar: (menu: MenuJuego) => void): HTMLButtonElement {
  const b = document.createElement("button"); b.type = "button"; b.id = "menu-juego-abrir";
  b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-controls", "menu-juego"); b.setAttribute("aria-expanded", "false");
  alCambiarIdioma(() => { b.textContent = tx("Game menu", "Menú de juego"); }); // runs now too
  let pedido: Promise<MenuJuego> | null = null;
  const menu = (): Promise<MenuJuego> => pedido ??= import("./menu-juego.ts").then(
    (m) => { const x = m.montarMenu({ ...o, boton: b }); alCargar(x); return x; },
    (e: unknown) => { pedido = null; throw e; }); // a chunk that did not arrive is asked for again next time
  b.addEventListener("click", () => void menu().then((x) => x.alternar()));
  sinCapas(() => void menu().then((x) => x.abrirSiLibre()));
  alPrimerCuadro(() => void menu());
  return b;
}
