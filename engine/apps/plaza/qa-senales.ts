// Optional signals for interface tests. A world opts in with an id ui<revision>-<signal>.
// A signal reports only what the page can observe, never a pass or a failure. No text matching,
// arbitrary selectors from the world, polling or per-frame work. Only the current signal listens.
import { ANCHO_MIN_MARCOS } from "../../packages/client/src/densidad.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { alCambiarEstadoMicrofono, nombreEstadoMicrofono } from "./microfono-estado.ts";
import { trozos, type PruebaQA } from "./qa-guion.ts";

const paneles: Record<string, [string, () => string]> = {
  ficha: ["#hud-personaje .hp-cab", () => tx("Name on screen", "Nombre en pantalla")],
  hora: ["#reloj-hora", () => tx("Clock on screen", "Hora en pantalla")],
  aventuras: ['#libro-tab-aventuras[aria-selected="true"]', () => tx("Adventures open", "Aventuras abiertas")],
  mapa: ['#libro-tab-mapa[aria-selected="true"]', () => tx("Map open", "Mapa abierto")],
  juez: ["#dialogo:not([hidden])", () => tx("Conversation open", "Conversación abierta")],
  frases: ["#frases[open]", () => tx("Phrases open", "Frases abiertas")],
  gestos: ["#rueda:not([hidden])", () => tx("Gestures open", "Gestos abiertos")],
  gente: ["#gente[open]", () => tx("People open", "Gente abierta")],
  mochila: ["#inventario[open]", () => tx("Bag open", "Mochila abierta")],
};

// Touch paths for the second interface tour only. Keep the world's keys, order and verdicts;
// a test without a touch equivalent stays unanswered unless the tester decides otherwise.
export function phoneStep(p: PruebaQA, width: number): PruebaQA {
  switch (p.clave) {
    case "ui2-mapa": return { ...p, hacer: tx("Tap the QA heading to fold the card, then Map at the foot of the book.", "Toca el título de QA para plegar la tarjeta y luego Mapa al pie del libro."), fijate: tx("Does the book stay in place when you switch to the map? Tap QA to rate it.", "¿Se mantiene el libro en su sitio al cambiar al mapa? Toca QA para valorar.") };
    case "ui2-indice": return { ...p, fijate: tx("Do you see one Settings window with Controls in the list?", "¿Ves una sola ventana de Ajustes con Controles en la lista?") };
    case "ui2-atajo": return { ...p, hacer: tx("Close Settings with ×. Tap the menu at the top, then Settings.", "Cierra Ajustes con la ×. Toca el menú de arriba y luego Ajustes.") };
    case "ui2-tecla": return { ...p, hacer: tx("Close Settings with × and tap Skip.", "Cierra Ajustes con la × y pulsa Saltar."), fijate: tx("Key bindings are only available on a computer.", "Solo puedes cambiar las teclas en un ordenador.") };
    case "ui2-mover": case "ui2-deshacer": return width >= ANCHO_MIN_MARCOS ? p : { ...p, hacer: tx("Tap Skip. The interface editor needs a wider screen.", "Pulsa Saltar. El editor de interfaz necesita una pantalla más ancha."), fijate: "" };
    case "ui2-juez": return { ...p, hacer: tx("Tap Talk at the bottom right.", "Toca Hablar abajo a la derecha.") };
    case "ui2-mochila": return { ...p, fijate: tx("Can you see numbered slots and what you carry, or a message saying your bag is empty?", "¿Ves los huecos numerados y lo que llevas, o un aviso de que la mochila está vacía?") };
    default: return p;
  }
}

const visible = (s: string): HTMLElement | null => {
  const e = document.querySelector<HTMLElement>(s);
  return e?.getClientRects().length && getComputedStyle(e).visibility === "visible" ? e : null;
};
const posicion = () => visible("#hud-personaje")?.getBoundingClientRect().left;

export function observarPaso(p: PruebaQA, alVer: (texto: string) => void): () => void {
  const id = /^ui\d+-([a-z]+)$/.exec(p.clave)?.[1];
  if (!id) return () => {};
  const panel = Object.hasOwn(paneles, id) ? paneles[id] : undefined;
  if (!panel && !["micro", "ciudad", "indice", "atajo", "tecla", "mover", "deshacer"].includes(id)) return () => {};
  const fin = new AbortController(), { signal } = fin;
  const ojo = new MutationObserver(comprobar);
  const parar = () => { ojo.disconnect(); fin.abort(); };
  const avisar = (t: string) => { if (!signal.aborted) { parar(); alVer(t); } };
  const antes = posicion(), objetivo = trozos(p.hacer).filter(t => t.tecla).at(-1)?.texto;
  let desdeIndice = false, fuera = !visible("#ajustes"), deshacer = false, salida = false;
  const retorno = `numinia.qa.vuelta:${location.href.split("?")[0]}:${p.clave}`;
  const volver = () => {
    try {
      if (sessionStorage.getItem(retorno) !== "1") return;
      sessionStorage.removeItem(retorno);
      avisar(tx("Back in the world", "Has vuelto al mundo"));
    } catch { /* a private window: the person can still answer */ }
  };
  function comprobar(): void {
    if (signal.aborted) return;
    if (panel) {
      const e = visible(panel[0]);
      if (e && (id !== "ficha" && id !== "hora" || e.textContent?.trim())) avisar(panel[1]());
      else if (id === "hora" && document.documentElement.dataset.aparato?.startsWith("movil") && visible("#minimapa-abrir")) avisar(tx("Compass on screen", "Brújula en pantalla"));
    } else if (id === "indice" || id === "atajo") {
      if (!visible("#ajustes")) fuera = true;
      else if (fuera && desdeIndice === (id === "indice")) avisar(tx("Settings open", "Ajustes abiertos"));
    } else if (id === "tecla") {
      const b = visible('#ajustes [data-accion="bailar"] .suya-boton');
      if (objetivo && b?.textContent?.trim() === objetivo) avisar(tx(`Key set to ${objetivo}`, `Tecla asignada: ${objetivo}`));
    } else if (id === "mover" || id === "deshacer") {
      const x = posicion();
      if (antes === undefined || x === undefined || !visible("#editar-barra")) return;
      if (id === "mover" && x > antes && visible("#editar-deshacer:enabled")) avisar(tx("Card moved", "Ficha desplazada"));
      if (deshacer && x !== antes) avisar(tx("Move undone", "Movimiento deshecho"));
    }
  }
  if (id === "micro") {
    signal.addEventListener("abort", alCambiarEstadoMicrofono(m => {
      if (m !== "cerrado" && m !== "pidiendo" && m !== "grabando") avisar(nombreEstadoMicrofono(m));
    }));
  } else if (id === "ciudad") {
    document.getElementById("volver-ciudad")?.addEventListener("click", () => { salida = true; }, { signal });
    addEventListener("pagehide", () => { if (salida) try { sessionStorage.setItem(retorno, "1"); } catch { /* no storage */ } }, { signal });
    addEventListener("pageshow", volver, { signal });
    volver();
  } else {
    if (id === "indice" || id === "atajo" || id === "deshacer") document.addEventListener("click", e => {
      if (!(e.target instanceof Element)) return;
      if (e.target.closest('#libro [data-sel="ir-ajustes"]')) desdeIndice = true;
      if (e.target.closest("#editar-deshacer")) deshacer = true;
      queueMicrotask(comprobar);
    }, { capture: true, signal });
    // Some panels are mounted lazily. Listen only for their insertion and for changes inside the relevant root.
    const raiz = id === "aventuras" || id === "mapa" ? "#libro" : id === "hora" ? "#reloj, #minimapa"
      : id === "mover" || id === "deshacer" ? "#hud-personaje, #editar-barra" : panel?.[0].match(/^#[\w-]+/)?.[0] ?? "#ajustes";
    const observar = () => {
      for (const e of document.querySelectorAll(raiz)) ojo.observe(e, { attributes: true, childList: true, subtree: true,
        attributeFilter: ["open", "hidden", "aria-selected", "aria-pressed", "disabled", "style", "title"] });
      comprobar();
    };
    const altas = new MutationObserver(observar);
    altas.observe(document.body, { childList: true });
    signal.addEventListener("abort", () => altas.disconnect());
    observar();
  }
  return parar;
}
