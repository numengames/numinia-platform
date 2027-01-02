// Only hide duplicate top-bar buttons. Their keys, slots, handlers and permissions stay with the original controls.
import { teclaDeBoton } from "./interruptor-ui.ts";
import { disponible, ENTRADAS } from "./indice-juego.ts";
import { piezaLibro } from "./libro-contexto.ts";
import { padreDeBoton } from "./flecha-logica.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts";

const puerta = (boton: string): boolean => {
  const x = ENTRADAS.find((e) => (e.destino.tipo === "puerta" ? e.destino.boton === boton : e.id === "frases" && boton === "frases-abrir"));
  return !!x && disponible(x);
};

export function montarMarcoAccesos(o: { senala(): string }): void {
  const barra = document.getElementById("barra-arriba"), libro = document.getElementById("misiones");
  if (!barra || !(libro instanceof HTMLButtonElement)) return;
  // Space and Enter activate the focused door, not jump or chat.
  for (const b of [libro, document.getElementById("inventario-abrir"), document.getElementById("interactuar")]) {
    b?.addEventListener("keydown", (ev) => { if (teclaDeBoton(ev)) ev.stopPropagation(); });
  }
  const ancho = matchMedia("(min-width: 900px)");
  const html = document.documentElement;
  const misiones = piezaLibro("misiones") as { alCambiar(fn: () => void): unknown } | undefined;
  const funciones = piezaLibro("funciones") as { estado: { cambios: number } } | undefined;
  let activo = false, objetivo = "", cambios = 0;
  let reloj: ReturnType<typeof cadaVisible> | undefined;
  const parar = (): void => { reloj?.parar(); reloj = undefined; };

  const pintar = (): void => {
    objetivo = o.senala();
    const guiados = new Set<string>();
    for (let id = objetivo, i = 0; id && i < 6; id = padreDeBoton(id), i++) guiados.add(id);
    const hayLibro = !libro.hidden && !libro.disabled && !libro.hasAttribute("data-oculto");
    for (const b of barra.querySelectorAll<HTMLButtonElement>(":scope > button")) {
      const camara = b.id === "camara-abrir" ? [...barra.querySelectorAll<HTMLButtonElement>("#camara-menu button")].filter((e) => !e.hidden) : null;
      // Leave the opener unmarked until after close() has returned focus (menus collapse before calling focus()).
      const si = hayLibro && !guiados.has(b.id) && b.getAttribute("aria-expanded") !== "true" &&
        (camara ? camara.length > 0 && camara.every((e) => !guiados.has(e.id) && puerta(e.id)) : puerta(b.id));
      b.toggleAttribute("data-en-libro", si);
    }
    cambios = funciones?.estado.cambios ?? 0;
    // Phrases is a feature action, not a DOM door. Its live switch exposes a revision but no subscription.
    if (funciones && hayLibro && barra.querySelector(":scope > #frases-abrir")) {
      reloj ??= cadaVisible(pintar, 500, { activo: () => funciones.estado.cambios !== cambios });
    } else parar();
  };

  // Ignore badge text, icon redraws and repeated writes of the same value. Never observe our own marker.
  const controles = new MutationObserver((records) => {
    if (records.some(({ target, attributeName, oldValue }) => {
      if (!(target instanceof Element)) return false;
      if (!attributeName) return target === barra || target.id === "camara-menu";
      return (target === libro || target instanceof HTMLButtonElement) && target.getAttribute(attributeName) !== oldValue;
    })) pintar();
  });
  const adaptar = (): void => {
    const pc = ancho.matches && !html.dataset.aparato?.startsWith("movil") && !document.hidden;
    if (pc === activo) return;
    activo = pc;
    if (!activo) { controles.disconnect(); parar(); return; }
    controles.observe(barra, { subtree: true, childList: true, attributeOldValue: true, attributeFilter: ["hidden", "disabled", "aria-expanded"] });
    controles.observe(libro, { attributeOldValue: true, attributeFilter: ["hidden", "disabled", "data-oculto"] });
    pintar();
  };
  misiones?.alCambiar(() => { if (activo && o.senala() !== objetivo) pintar(); });
  ancho.addEventListener("change", adaptar);
  new MutationObserver(adaptar).observe(html, { attributeFilter: ["data-aparato"] });
  document.addEventListener("visibilitychange", adaptar);
  adaptar();
}
