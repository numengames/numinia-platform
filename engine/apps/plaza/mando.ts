// A08-M1: a gamepad plays the flat page. This chunk is fetched when a pad is connected (main.ts) and acts on it only while there is
// one. The layout and the state machine are packages/client/src/mando.ts; here its orders reach the page: in the world, the very
// key the page already listens to (the key in effect, so a remapped key moves with it); with a panel up, the focus walks it and
// nothing reaches the world; in a text box, the pad only gets out. Sticks, LB/RB (camera.ts), the wheel (rueda.ts) and Back held
// (nombres-ver.ts) read the same sample (dueno-mando.ts).
import * as capas from "./capas.ts";
import { BOTON, DISTRIBUCION, ACCIONES, crearMando, type Accion, type Modo, type Orden } from "../../packages/client/src/mando.ts";
import { esToque } from "../../packages/client/src/rueda.ts";
import { alMuestrear, fijarReparto, type Muestra, type Reparto } from "./dueno-mando.ts";
import { teclas } from "./teclas.ts";
import { ventanas } from "./ventanas.ts";

/** Y and View are shared: held they open the movement wheel (rueda.ts) and the name labels (nombres-ver.ts); tapped they are ours. */
const AL_TOQUE = [BOTON.arriba, BOTON.ver] as const;
const DIST = Object.fromEntries(Object.entries(DISTRIBUCION).filter(([i]) => !(AL_TOQUE as readonly number[]).includes(Number(i))));
/** The action of teclas.ts behind each pad action (the others have a fixed key). */
const DE_TECLAS: Partial<Record<Accion, string>> = { saltar: "saltar", usar: "usar", soltar: "soltar", ficha: "ficha", mapa: "mapa", ajustes: "menu", misiones: "misiones" };
const CONTROLES = 'button, [href], input, select, textarea, summary, [tabindex]';

const visible = (e: Element): boolean => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
const escribe = (e: Element | null): boolean => !!e && ((e as HTMLElement).isContentEditable || e.tagName === "TEXTAREA"
  || e.tagName === "INPUT" && /^(text|search|email|password|number|url|tel)$/.test((e as HTMLInputElement).type));

/** The panel the pad walks, or null: a modal on top, an open menu, the settings, the conversation, or the window the focus is
 *  in. A window left open with the focus back on the world is not walked: the world keeps the pad. */
function panel(): HTMLElement | null {
  const ultimo = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].filter(visible).at(-1);
  const conFoco = () => ventanas.abiertas().map((id) => ventanas.elemento(id)).findLast((e) => !!e && e.contains(document.activeElement) && visible(e)) ?? null;
  return ultimo("dialog:modal") ?? ultimo('[aria-modal="true"]') ?? ultimo('[role="menu"]') ?? ultimo("#ajustes[open]") ?? ultimo("#dialogo") ?? conFoco();
}
const controles = (raiz: HTMLElement): HTMLElement[] => [...raiz.querySelectorAll<HTMLElement>(CONTROLES)]
  .filter((e) => !(e as HTMLButtonElement).disabled && (e.getAttribute("tabindex") !== "-1" || /^(menuitem|tab)/.test(e.getAttribute("role") ?? "")) && visible(e));
const enfocar = (e: HTMLElement | undefined): void => e?.focus({ focusVisible: true } as FocusOptions);

function tecla(code: string, key: string, abajo: boolean, en: Element = document.body): void {
  const ctrl = code.startsWith("Ctrl+");
  en.dispatchEvent(new KeyboardEvent(abajo ? "keydown" : "keyup", { code: ctrl ? code.slice(5) : code, key, ctrlKey: ctrl, bubbles: true, cancelable: true }));
}
const codigoDe = (a: Accion): string => teclas.principal(DE_TECLAS[a] ?? "") || ACCIONES[a].tecla;

/** A step of the d-pad or the stick inside a panel: a slider or a list changes; anything else moves the focus. */
function mover(raiz: HTMLElement, paso: 1 | -1, lateral: boolean): void {
  const lista = controles(raiz), a = document.activeElement as HTMLElement, i = lista.indexOf(a);
  if (lateral && i >= 0 && (a instanceof HTMLInputElement && a.type === "range" || a instanceof HTMLSelectElement)) {
    if (a instanceof HTMLSelectElement) a.selectedIndex = Math.max(0, Math.min(a.options.length - 1, a.selectedIndex + paso));
    else if (paso > 0) a.stepUp(); else a.stepDown();
    for (const t of ["input", "change"]) a.dispatchEvent(new Event(t, { bubbles: true }));
  } else enfocar(lista[i < 0 ? 0 : (i + paso + lista.length) % lista.length]);
}
function cerrar(raiz: HTMLElement): void {
  if (raiz instanceof HTMLDialogElement && raiz.matches(":modal")) { // a synthetic Escape never closes a modal dialog
    const x = raiz.querySelector<HTMLElement>(".cerrar"); if (x) x.click(); else raiz.close();
    return;
  }
  const a = document.activeElement;
  tecla("Escape", "Escape", true, a && raiz.contains(a) ? a : controles(raiz)[0] ?? raiz);
}

export function montarMando(o: {
  /** A headset presents (XR reads its own controllers). */
  visor(): boolean;
  /** The movement wheel is open: it owns the pad and reads it itself. */
  rueda(): boolean;
  /** World actions another reader of the pad owns right now (fishing: A and B). */
  cede(): readonly Accion[];
}): void {
  const m = crearMando(DIST);
  let modo: Modo = "mundo", cede: readonly Accion[] = [], salto = "", carrera = "", antes: readonly boolean[] | null = null;
  const desde: number[] = [];
  let bCierra = false; // this B press went to closing a window: the world never sees it
  const soltarSalto = () => { if (salto) { tecla(salto, " ", false); salto = ""; } };
  const soltarCarrera = () => { if (carrera) { tecla(carrera, "Shift", false); carrera = ""; } };
  /** Let go of everything the pad holds (unplugged, hidden, taken over). */
  const olvidar = () => { m.olvidar(); soltarSalto(); soltarCarrera(); desde.length = 0; antes = null; };

  function ejecutar(x: Orden, raiz: HTMLElement | null): void {
    if (x.tipo === "tecla") {
      if (x.tecla === "ShiftLeft") { if (x.abajo) { carrera = teclas.principal("correr") || x.tecla; tecla(carrera, x.key, true); } else soltarCarrera(); return; }
      const a = (Object.keys(ACCIONES) as Accion[]).find((k) => ACCIONES[k].tecla === x.tecla)!;
      if (cede.includes(a)) return;
      const k = a === "ajustes" ? "atras" : a; // Start does what Escape does: closes what is on top, or opens the game menu
      const code = codigoDe(k), en = modo === "texto" ? document.activeElement ?? document.body : document.body;
      if (a === "saltar") { if (x.abajo) { salto = code; tecla(code, x.key, true); } return; } // held while the button is: a full jump
      tecla(code, k === a ? x.key : ACCIONES[k].key, x.abajo, en);
    } else if (!raiz) return;
    else if (x.tipo === "cerrar") cerrar(raiz);
    else if (x.tipo === "pulsar") { const a = document.activeElement as HTMLElement; if (controles(raiz).includes(a)) a.click(); else enfocar(controles(raiz)[0]); }
    else mover(raiz, x.paso, x.tipo === "lateral");
  }

  /** Who owns the pad, for the sample about to be acted on (dueno-mando.ts asks once per sample). */
  function reparto(): Reparto {
    const rueda = o.rueda(), visor = o.visor(), raiz = rueda || visor ? null : panel();
    const modo: Modo = raiz && (!escribe(document.activeElement) || raiz.contains(document.activeElement)) ? "menu" : escribe(document.activeElement) ? "texto" : "mundo"; // a search box inside a panel does not trap the pad
    return { dueno: visor ? "mundo" : rueda ? "rueda" : modo === "mundo" ? "mundo" : "menu", visor, modo, raiz, cede: o.cede() };
  }

  function leer(x: Muestra): void {
    if (!x.pad || x.dueno === "rueda" || x.visor || document.hidden) { olvidar(); return; }
    const { raiz } = x, ahora = performance.now();
    let botones = x.botones;
    // B in the world with a window open beside it (the focus elsewhere): it closes the window, as Escape does
    const b = BOTON.derecha;
    if (!botones[b]) bCierra = false;
    else if (!bCierra && x.modo === "mundo" && antes && !antes[b] && (capas.arriba()?.rango ?? 0) >= capas.RANGO.panel) { bCierra = true; tecla("Escape", "Escape", true); }
    if (bCierra) botones = botones.map((v, i) => i !== b && v);
    modo = x.modo; cede = x.cede;
    if (modo !== "mundo") soltarSalto();
    // the raw buttons: a spent one has been down since it was spent, so it makes no new press here
    for (const orden of m.leer({ botones, ejes: x.pad.axes }, modo, ahora)) ejecutar(orden, raiz);
    if (!botones[BOTON.abajo]) soltarSalto();
    for (const i of AL_TOQUE) { // a tap starts when the button goes down in the world; a spent press is not one
      if (modo !== "mundo" || x.gastados.has(i)) delete desde[i];
      else if (botones[i]) { if (antes && !antes[i]) desde[i] = ahora; }
      else if (desde[i] !== undefined) {
        const a = DISTRIBUCION[i]!;
        if (esToque(desde[i]!, ahora)) { tecla(codigoDe(a), ACCIONES[a].key, true); tecla(codigoDe(a), ACCIONES[a].key, false); }
        delete desde[i];
      }
    }
    antes = x.botones;
  }

  fijarReparto(reparto);
  alMuestrear(leer);
  addEventListener("blur", olvidar);
}
