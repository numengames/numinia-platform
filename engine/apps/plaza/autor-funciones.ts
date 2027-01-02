// i18n-ok-file: the descriptions keep both languages as data and are shown through tx().
// The function catalogue of the PC design editor: search, assign, drag. It only edits the draft: it never clicks, runs or copies a
// handler of a real button, and it grants nothing. Drags use pointer events; every one has a button that does the same.
import { tx } from "../../packages/feature/src/idioma.ts";
import { sePuede } from "./autor-catalogo.ts";
import type { Pieza } from "./autor-catalogo.ts";
import { caja } from "./autor-modelo.ts";
import type { Plano } from "./autor-modelo.ts";
import { moveButton } from "./autor-slots.ts";

// What each real button of the base table does; a declaration with its own `descripcion` wins.
const DESCRIPCIONES: Record<string, readonly [string, string]> = {
  "construir": ["Opens the building tools", "Abre las herramientas de construcción"],
  "entorno-abrir": ["Opens the world's environment", "Abre el entorno del mundo"],
  "funcionalidades-abrir": ["Opens the world's features", "Abre las funcionalidades del mundo"],
  "dirigir": ["Opens the direction tools", "Abre las herramientas de dirección"],
  "microfono": ["Turns your microphone on or off", "Activa o apaga tu micrófono"],
  "gente-abrir": ["Shows who is here", "Muestra quién está"],
  "inventario-abrir": ["Opens your bag", "Abre tu bolsa"],
  "vr": ["Enters virtual reality", "Entra en realidad virtual"],
  "ar": ["Enters augmented reality", "Entra en realidad aumentada"],
  "camara-abrir": ["Opens the camera options", "Abre las opciones de cámara"],
  "menu-abrir": ["Opens the menu", "Abre el menú"],
  "avisos-abrir": ["Opens your notices", "Abre tus avisos"],
  "frases-abrir": ["Opens the quick phrases", "Abre las frases rápidas"],
  "foto-abrir": ["Starts photo mode", "Entra en el modo foto"],
  "graboso": ["Records a clip", "Graba un clip"],
  "pantalla-panel-abrir": ["Opens the screen window", "Abre la ventana de pantalla"],
  "compartir-pantalla": ["Shares your screen", "Comparte tu pantalla"],
  "ajustes-abrir": ["Opens the settings", "Abre los ajustes"],
  "pantalla": ["Toggles full screen", "Cambia a pantalla completa"],
  "volver-ciudad": ["Takes you back to the city", "Te devuelve a la ciudad"],
  "teclas-abrir": ["Shows keys and help", "Muestra teclas y ayuda"],
  "menu-juego-abrir": ["Opens the game menu", "Abre el menú del juego"],
  "hud-personaje-abrir": ["Opens your character", "Abre tu personaje"],
  "minimapa-libro": ["Opens the map", "Abre el mapa"],
  "minimapa-norte": ["Puts north up and centres", "Pone el norte arriba y centra"],
  "minimapa-filtro": ["Chooses what the map shows", "Elige qué muestra el mapa"],
  "minimapa-abrir": ["Opens the big map", "Abre el mapa grande"],
  "hud.misiones": ["Adventure tracker button", "Botón del seguimiento de aventuras"],
  "hud.chat.pastilla": ["Opens the chat", "Abre el chat"],
};
export const descripcionDe = (p: Pieza): string => {
  const d = DESCRIPCIONES[p.id];
  return p.descripcion ?? (d ? tx(d[0], d[1]) : tx("Real button of the engine", "Botón real del motor"));
};
/** A copy of the button's own icon, without ids; `undefined` when it has none. */
export function iconoDe(p: Pieza | undefined): SVGElement | undefined {
  const svg = p?.funcion ? p.nodo.querySelector("svg") : null;
  if (!svg) return;
  const copia = svg.cloneNode(true) as SVGElement;
  copia.removeAttribute("id"); copia.querySelectorAll("[id]").forEach((i) => i.removeAttribute("id"));
  copia.setAttribute("aria-hidden", "true");
  return copia;
}

const pieza = (plano: Plano, id: string, ref: (id: string) => ReturnType<typeof caja>) => plano.piezas[id] ??= { ...ref(id) };
/** Button `boton` now stands for `funcion`. False when the button is locked. */
export function asignar(plano: Plano, boton: string, funcion: string, ref: (id: string) => ReturnType<typeof caja>): boolean {
  const box = ref(boton);
  if (box.fija || box.barra && ref(box.barra).fija) return false;
  const c = pieza(plano, boton, ref);
  c.funcion = funcion === boton ? "" : funcion;
  if (c.regla === "Oculto") c.regla = "Base";
  return true;
}
/** Puts `funcion` in the next free slot of a bar, moving the button that stands for it (its own one first). */
export function meterEnBarra(plano: Plano, barra: string, funcion: string, botones: Iterable<string>, ref: (id: string) => ReturnType<typeof caja>, slot?: number): boolean {
  const lista = [...botones], muestra = (id: string) => ref(id).regla !== "Oculto" && (ref(id).funcion || id) === funcion;
  const id = muestra(funcion) ? funcion : lista.find(muestra) ?? funcion;
  if (!lista.includes(funcion) || !moveButton(plano,id,barra,lista,ref,slot)) return false;
  return asignar(plano, id, funcion, ref);
}

// Read only known status fields. The real button owns its shortcut and handler; this is a design handle.
export function describeButton(handle: HTMLButtonElement, action: Pieza | undefined, button: string, slot?: number) {
  const node = action?.nodo;
  const available = node instanceof HTMLButtonElement && sePuede(node);
  const camera = action?.id === 'camara-abrir', notices = action?.id === 'avisos-abrir';
  const label = (camera || notices ? node?.title : '') || action?.nombre || button;
  const parts = [label];
  if (action && action.nombre !== button) parts.push(tx('Button: ', 'Botón: ') + button);
  if (slot !== undefined) parts.push(tx('Slot ', 'Hueco ') + (slot + 1));
  const count = notices ? node?.querySelector('.insignia-n:not([hidden])')?.textContent : '';
  const state = camera ? node?.dataset.estado : '';
  let mark = '';
  if (count && /^\d{1,2}$/.test(count)) { mark = count; parts.push(count + tx(' unread', ' sin leer')); }
  if (state === 'grabando' || state === 'compartiendo') mark = state === 'grabando' ? '●' : '↗';
  if (!available) parts.push(tx('Not usable now', 'No utilizable ahora'));
  handle.style.opacity = available ? '' : '.55';
  handle.title = parts.join(' · ');
  handle.setAttribute('aria-label',handle.title);
  if (mark) handle.dataset.indicator = mark; else delete handle.dataset.indicator;
}

export type Destino = { pieza?: string; barra?: string; slot?: number };
export type Contexto = {
  dlg: HTMLElement; funciones: Pieza[]; sel: string; barra: string; filtro: string; signal: AbortSignal;
  nombre(id: string): string;
  filtrar(s: string): void;
  asignar(funcion: string): void;
  anadir(funcion: string): void;
  soltar(funcion: string, destino: Destino): void;
  nuevaBarra(): void;
};

/** Fills `d` with the searchable catalogue. Rebuilt on every repaint, like the rest of the panel. */
export function pintarFunciones(d: HTMLElement, c: Contexto): void {
  function el<K extends keyof HTMLElementTagNameMap>(p: HTMLElement, k: K, t = "", cl = "") {
    const n = document.createElement(k); n.textContent = t; n.className = cl; p.append(n); return n;
  }
  const buscar = el(d, "input", "", "ancho");
  buscar.type = "search"; buscar.value = c.filtro; buscar.placeholder = tx("Search function", "Buscar función");
  buscar.setAttribute("aria-label", buscar.placeholder);
  const crear = el(d, "button", tx("New bar", "Nueva barra")); crear.type = "button"; crear.onclick = c.nuevaBarra;
  el(d, "span", tx("Drag to a button or a free slot, or use the buttons. Availability is what this session shows; the server decides permissions.",
    "Arrastra la función a un botón o a un hueco libre, o usa los botones. Solo puedes usar las funciones que permite el mundo."), "ancho nota");
  const lista = el(d, "div", "", "ancho funciones");
  const vacio = el(d, "span", tx("No function matches.", "Ninguna función coincide."), "ancho nota");
  const fichas: { n: HTMLElement; texto: string }[] = [];
  const plano = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const esBoton = c.funciones.some((p) => p.id === c.sel);
  for (const p of c.funciones) {
    const descripcion = descripcionDe(p), puede = p.nodo instanceof HTMLButtonElement && sePuede(p.nodo);
    const n = el(lista, "div", "", "ficha-funcion"); n.dataset.funcion = p.id;
    const asa = el(n, "div", "", "asa");
    const icono = el(asa, "span", "", "icono"), svg = iconoDe(p);
    if (svg) icono.append(svg); else { icono.textContent = p.nombre.slice(0, 1).toUpperCase(); icono.setAttribute("aria-hidden", "true"); }
    const texto = el(asa, "span");
    el(texto, "strong", p.nombre); el(texto, "span", descripcion);
    el(texto, "em", puede ? tx("Usable now", "Utilizable ahora") : tx("Not usable now", "No utilizable ahora"));
    const accion = (k: string, t: string, activo: boolean, fn: () => void, etiqueta: string) => {
      const b = el(n, "button", t); b.type = "button"; b.disabled = !activo; b.onclick = fn; b.dataset.foco = k + p.id; b.setAttribute("aria-label", etiqueta);
    };
    accion("a:", tx("Assign to selected", "Asignar al elegido"), esBoton, () => c.asignar(p.id),
      tx("Assign ", "Asignar ") + p.nombre + (esBoton ? tx(" to ", " a ") + c.nombre(c.sel) : ""));
    accion("b:", tx("Add to bar", "Añadir a barra"), !!c.barra, () => c.anadir(p.id),
      tx("Add ", "Añadir ") + p.nombre + (c.barra ? tx(" to ", " a ") + c.nombre(c.barra) : ""));
    arrastrable(asa, p, c);
    fichas.push({ n, texto: plano(`${p.nombre} ${descripcion} ${p.grupo}`) });
  }
  const filtrar = () => {
    const q = plano(buscar.value.trim());
    for (const f of fichas) f.n.hidden = !f.texto.includes(q);
    vacio.hidden = fichas.some((f) => !f.n.hidden);
  };
  buscar.oninput = () => { c.filtrar(buscar.value); filtrar(); };
  filtrar();
}

function arrastrable(asa: HTMLElement, p: Pieza, c: Contexto): void {
  asa.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const fin = new AbortController(), signal = AbortSignal.any([fin.signal, c.signal]);
    let fantasma: HTMLElement | undefined, marcado: Element | undefined;
    const bajo = (ev: PointerEvent) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("#autor-pc .zona [data-pieza], #autor-pc .zona [data-hueco-barra]") ?? undefined;
    const acabar = () => { fin.abort(); fantasma?.remove(); marcado?.classList.remove("destino"); };
    c.signal.addEventListener("abort", acabar, { signal: fin.signal });
    asa.setPointerCapture(e.pointerId);
    asa.addEventListener("pointermove", (ev) => {
      if (!fantasma && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
      if (!fantasma) { fantasma = document.createElement("div"); fantasma.className = "autor-fantasma"; fantasma.textContent = p.nombre; c.dlg.append(fantasma); }
      fantasma.style.left = ev.clientX + 12 + "px"; fantasma.style.top = ev.clientY + 12 + "px";
      marcado?.classList.remove("destino"); marcado = bajo(ev); marcado?.classList.add("destino");
    }, { signal });
    asa.addEventListener("pointerup", (ev) => {
      const movido = !!fantasma, n = bajo(ev);
      acabar();
      if (movido) c.soltar(p.id, { pieza: n?.dataset.pieza, barra: n?.dataset.huecoBarra, slot: n?.dataset.slot === undefined ? undefined : Number(n.dataset.slot) });
    }, { signal });
    asa.addEventListener("pointercancel", acabar, { signal });
    asa.addEventListener("lostpointercapture", acabar, { signal });
    // The editor's key handler sends this on Esc while a drag is on: the drag ends, the editor stays.
    c.dlg.addEventListener("autor-cancelar", acabar, { signal });
  };
}
