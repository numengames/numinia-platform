// U22 on the page: «show everybody's name» while held. Alt on a keyboard, a «Nombres» button on a touch screen (hold it),
// the Back/Select button (8) of a gamepad. Without it a name only shows over whoever you look at and whoever speaks
// (packages/render/src/carteles.ts). Releasing, losing focus or hiding the page drops it, so it never stays on.
import { alMuestrear, mandos } from "./dueno-mando.ts";
import { esTactil, perfil } from "./perfil-aparato.ts";
import { MUNDO, teclado } from "./teclado.ts";
import { esMovil } from "../../packages/client/src/movil.ts";
import { ligar } from "../../packages/feature/src/idioma.ts";
import { boton as crearBoton } from "./piezas.ts";
type Vista = { verNombres(todos: boolean): void };
const UN_RATO_MS = 6000;

// On a phone layout (U24) the floating button would be a seventh control on top of the joystick: there it is an entry of «…»
// (tap = every name for 6 s, `unRato`). Any other touch screen (a tablet) keeps the held button.
export function montarVerNombres(view: Vista): { sostenido(): boolean; unRato(ms?: number): void } {
  let conAlt = false, boton = false, mando = false, rato = false, tRato = 0;
  const aplicar = () => view.verNombres(conAlt || boton || mando || rato);
  const unRato = (ms = UN_RATO_MS) => { rato = true; aplicar(); clearTimeout(tRato); tRato = window.setTimeout(() => { rato = false; aplicar(); }, ms); };

  teclado.escuchar({ id: "nombres-ver", capa: MUNDO, enCampo: true, pulsar: (e) => {
    if (e.key !== "Alt" || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); // Alt alone would focus the browser's menu bar on Windows/Linux
    if (!conAlt) { conAlt = true; aplicar(); }
  }, soltar: (e) => { if (e.key === "Alt") { e.preventDefault(); conAlt = false; aplicar(); } } });
  const soltar = () => { conAlt = boton = mando = rato = false; clearTimeout(tRato); aplicar(); };
  addEventListener("blur", soltar);
  addEventListener("visibilitychange", () => { if (document.hidden) soltar(); });

  if (esTactil() && !esMovil(perfil().clase)) { // U25: the profile decides touch (a forced one too), not the media query
    const b = crearBoton("");
    b.id = "nombres-ver"; ligar(b, "textContent", "Names", "Nombres"); ligar(b, "aria-label", "Hold to see everyone's names", "Mantén pulsado para ver los nombres de todos");
    b.onkeydown = (e) => { if (e.key === " ") e.stopPropagation(); };
    b.addEventListener("click", (e) => { if (!e.detail) unRato(); });
    b.addEventListener("pointerdown", (e) => { e.stopPropagation(); b.setPointerCapture(e.pointerId); boton = true; aplicar(); });
    const fuera = () => { boton = false; aplicar(); };
    b.addEventListener("pointerup", fuera); b.addEventListener("pointercancel", fuera); b.addEventListener("lostpointercapture", fuera);
    document.body.appendChild(b);
  }

  alMuestrear(() => {
    let p = false;
    for (const g of mandos()) if (g?.connected && g.buttons[8]?.pressed) p = true;
    if (p !== mando) { mando = p; aplicar(); }
  });
  return { sostenido: () => conAlt || boton || mando || rato, unRato };
}
