// THE PIECES OF A PAGE, as functions: what the inside of every window is built with. The look is libro-secciones.css, the box around it
// marco-casa.ts. A window composes pieces; it never paints its own row, button, field or empty state.
//
//   const { raiz, izq, pag } = dosPaginas(cuerpo);                         choose on the left, read on the right
//   izq.append(...cabeza("Tab", tx("People", "Gente")), pestanas({ … }).el, ...people.map((p) => fila({ … })));
//   pag.append(...cabeza("", p.nombre), ilustracion(retrato), datos([[…]]), botonera(boton(…, { tipo: "primario" }), boton(…)));
//
// Words arrive ready (tx) and always go in as text: names of people, things and places are never read as HTML.
import { el } from "./dom.ts";
import { icono } from "./iconos.ts";
import "./libro-iconos.ts"; // the few icons the book adds to the page's set

void import("./marco-casa-estilo.ts").catch(() => null); // the look travels with the frame's; under node there is no CSS

/** A house icon in its own span, hidden from screen readers: the words next to it carry the meaning. */
export function ic(nombre: string, px = 16, clase = ""): HTMLSpanElement {
  const s = el("span", { className: `lb-ic ${clase}`.trim() });
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = icono(nombre, px); // the icon set's own markup, nothing from the world
  return s;
}

// ---------------------------------------------------------------- the page
/** The two pages. `cuerpo` is emptied. With `clase` «x» they also get `x-cuerpo`, `x-izq` and `x-pag`. */
export function dosPaginas(cuerpo: HTMLElement, clase = ""): { raiz: HTMLElement; izq: HTMLElement; pag: HTMLElement } {
  const con = (base: string, parte: string): string => (clase ? `${base} ${clase}-${parte}` : base);
  const raiz = el("div", { className: con("lb-cuerpo", "cuerpo") }), izq = el("aside", { className: con("lb-izq", "izq") }), pag = el("section", { className: con("lb-pag", "pag") });
  raiz.append(izq, pag);
  cuerpo.replaceChildren(raiz);
  return { raiz, izq, pag };
}
/** A narrow screen shows one page at a time: call it when something is chosen; `volverALista` goes back. */
export const leer = (raiz: HTMLElement): void => { raiz.classList.add("lb-leyendo"); };
export function volverALista(raiz: HTMLElement, texto: string): HTMLButtonElement {
  const b = el("button", { className: "lb-volver" }, ic("arrow-u-up-left", 16), el("span", { textContent: texto }));
  b.type = "button";
  b.addEventListener("click", () => raiz.classList.remove("lb-leyendo"));
  return b;
}

// ---------------------------------------------------------------- type
/** The small line in capitals over a title or a block. */
export const etiqueta = (texto: string, cls = ""): HTMLElement => el("span", { className: `lb-etiqueta ${cls}`.trim(), textContent: texto });
export const titulo = (texto: string): HTMLHeadingElement => el("h2", { className: "lb-titulo", textContent: texto });
/** What opens a page: the small line (may be empty) and the title. */
export const cabeza = (rotulo: string, texto: string): HTMLElement[] => (rotulo ? [etiqueta(rotulo), titulo(texto)] : [titulo(texto)]);
export const parrafo = (texto: string): HTMLElement => el("p", { className: "lb-p", textContent: texto });
export const nota = (texto: string): HTMLElement => el("p", { className: "lb-nota", textContent: texto });
/** What opens a block inside a page: its name and a hairline to the edge. */
export const grupo = (texto: string): HTMLElement => el("div", { className: "lb-grupo" }, etiqueta(texto));
export const tecla = (texto: string): HTMLElement => el("kbd", { className: "lb-tecla", textContent: texto });

// ---------------------------------------------------------------- a row of a list
/** Icon · name and a line under it · what goes at the end: a key cap (a string), any element, or «›» with `va`. */
export function fila(o: { icono?: string; nombre: string; sub?: string; marca?: HTMLElement | string; va?: boolean; actual?: boolean; datos?: Record<string, string>; alPulsar?: (e: MouseEvent) => void }): HTMLButtonElement {
  const b = el("button", { className: "lb-fila" });
  b.type = "button";
  if (o.actual !== undefined) b.setAttribute("aria-current", String(o.actual));
  for (const [k, v] of Object.entries(o.datos ?? {})) b.dataset[k] = v;
  const t = el("span", { className: "lb-fila-t" }, el("span", { className: "lb-fila-n", textContent: o.nombre }));
  if (o.sub) t.append(el("small", { textContent: o.sub }));
  if (o.icono) b.append(ic(o.icono, 22));
  b.append(t);
  if (o.marca) b.append(typeof o.marca === "string" ? tecla(o.marca) : o.marca);
  if (o.va) { const v = el("span", { className: "lb-va", textContent: "›" }); v.setAttribute("aria-hidden", "true"); b.append(v); }
  if (o.alPulsar) b.addEventListener("click", o.alPulsar);
  return b;
}
/** Name and value, one under another. */
export const datos = (pares: readonly (readonly [string, string | Node])[]): HTMLElement =>
  el("dl", { className: "lb-datos" }, ...pares.map(([n, v]) => el("div", {}, el("dt", { textContent: n }), el("dd", {}, v))));

// ---------------------------------------------------------------- buttons
/** One `primario` per page at most: what the person came for. */
export function boton(texto: string, o: { icono?: string; tipo?: "primario" | "silencioso" | "destructivo"; titulo?: string; alPulsar?: (e: MouseEvent) => void } = {}): HTMLButtonElement {
  const b = el("button", { className: `lb-btn ${o.tipo ? `lb-${o.tipo}` : ""}`.trim(), title: o.titulo });
  b.type = "button";
  if (o.icono) b.append(ic(o.icono, 18));
  b.append(el("span", { textContent: texto }));
  if (o.alPulsar) b.addEventListener("click", o.alPulsar);
  return b;
}
/** Buttons side by side, sharing the width; they fold when they do not fit. */
export const botonera = (...botones: HTMLElement[]): HTMLElement => el("div", { className: "lb-botonera" }, ...botones);

/** A few choices side by side, one chosen («Near · Friends · Blocked»). `marcar` changes it from outside, without calling back. */
export function pestanas<T extends string>(o: { rotulo: string; opciones: readonly { id: T; texto: string; cuenta?: number }[]; elegida: T; alElegir(id: T): void }): { el: HTMLElement; marcar(id: T): void } {
  const caja = el("div", { className: "lb-pestanas" });
  caja.setAttribute("role", "group"); caja.setAttribute("aria-label", o.rotulo);
  const marcar = (id: T): void => { for (const b of Array.from(caja.children) as HTMLElement[]) b.setAttribute("aria-pressed", String(b.dataset.id === id)); };
  for (const x of o.opciones) {
    const b = boton(x.cuenta === undefined ? x.texto : `${x.texto} · ${x.cuenta}`, { alPulsar: () => { marcar(x.id); o.alElegir(x.id); } });
    b.dataset.id = x.id; caja.append(b);
  }
  marcar(o.elegida);
  return { el: caja, marcar };
}

// ---------------------------------------------------------------- settings and fields
let serie = 0;
/** One setting: its name and a line of help on the left, its control on the right. The control gets both as its accessible name and help. */
export function ajuste(o: { nombre: string; ayuda?: string; control: HTMLElement }): HTMLElement {
  const campos = "input, select, textarea, button", c = o.control.matches(campos) ? o.control : o.control.querySelector<HTMLElement>(campos);
  const t = el("label", { className: "lb-ajuste-t", textContent: o.nombre });
  if (c) { c.id ||= `lb-campo-${++serie}`; t.htmlFor = c.id; }
  if (o.ayuda) { const s = el("small", { textContent: o.ayuda }); if (c) { s.id = `${c.id}-ayuda`; c.setAttribute("aria-describedby", s.id); } t.append(s); }
  return el("div", { className: "lb-ajuste" }, t, o.control);
}
export function interruptor(marcado: boolean, alCambiar: (v: boolean) => void): HTMLInputElement {
  const c = el("input", { className: "lb-casilla", type: "checkbox", checked: marcado });
  c.addEventListener("change", () => alCambiar(c.checked));
  return c;
}
export function selector<T extends string>(opciones: readonly { id: T; texto: string }[], valor: T, alCambiar: (v: T) => void): HTMLSelectElement {
  const s = el("select", { className: "lb-campo" }, ...opciones.map((x) => el("option", { value: x.id, textContent: x.texto })));
  s.value = valor;
  s.addEventListener("change", () => alCambiar(s.value as T));
  return s;
}
/** A slider and its value in words (`texto`), which is also what a screen reader says. */
export function deslizador(o: { min: number; max: number; paso: number; valor: number; texto(v: number): string; alCambiar(v: number): void }): HTMLElement {
  const r = el("input", { type: "range", min: String(o.min), max: String(o.max), step: String(o.paso), value: String(o.valor) }), v = el("output", { className: "lb-cuenta" });
  const pintar = (): void => { const t = o.texto(Number(r.value)); v.textContent = t; r.setAttribute("aria-valuetext", t); };
  r.addEventListener("input", () => { pintar(); o.alCambiar(Number(r.value)); });
  pintar();
  return el("span", { className: "lb-rango" }, r, v);
}
/** A text field. Without a visible label of its own (`ajuste`), `rotulo` is its accessible name and its placeholder. */
export function campo(o: { rotulo?: string; valor?: string; tipo?: string; alEscribir?: (v: string) => void } = {}): HTMLInputElement {
  const c = el("input", { className: "lb-campo", type: o.tipo ?? "text", value: o.valor ?? "", placeholder: o.rotulo });
  if (o.rotulo) c.setAttribute("aria-label", o.rotulo);
  if (o.alEscribir) { const f = o.alEscribir; c.addEventListener("input", () => f(c.value)); }
  return c;
}
/** The search of a list: a magnifying glass and a field, the width of the page. */
export function buscador(rotulo: string, alEscribir: (v: string) => void): HTMLElement {
  const c = campo({ rotulo, tipo: "search", alEscribir });
  c.classList.remove("lb-campo");
  return el("label", { className: "lb-buscador" }, ic("magnifying-glass", 18), c);
}

// ---------------------------------------------------------------- pictures and nothing
/** The picture of a page: a portrait, a photo, a drawing. Same height everywhere, whatever it holds. */
export const ilustracion = (...contenido: Node[]): HTMLElement => el("div", { className: "lb-arte" }, ...contenido);
/** Nothing here yet: an icon, one line that says it, and what to do about it. */
export function vacio(nombre: string, mensaje: string, ...mas: (Node | string)[]): HTMLDivElement {
  return el("div", { className: "lb-vacio" }, ic(nombre, 32, "lb-vacio-icono"), el("p", { className: "lb-vacio-t", textContent: mensaje }),
    ...mas.map((x) => (typeof x === "string" ? el("p", { className: "lb-vacio-s", textContent: x }) : x)));
}
