// The page's one element factory: the tag, its DOM properties and its children. Text from outside goes in as `textContent`
// or as a string child, both of which the browser never reads as HTML.

/** A property left `undefined` is not written at all: `className: cls || undefined` leaves no empty `class` attribute. */
export type Props<E> = { [P in keyof E]?: E[P] | undefined };

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) if (value !== undefined) Reflect.set(e, name, value);
  if (children.length) e.append(...children);
  return e;
}

/** Show or hide an element, writing `hidden` only when it changes. Writing the value it already has still costs the page a
 * full style recalculation, and the timers that refresh a panel do it several times a second: a quiet page must do no work. */
export function ocultar(e: HTMLElement, oculto: boolean): void {
  if (e.hidden !== oculto) e.hidden = oculto;
}

/** Set an element's text, writing only when it differs (same reason as `ocultar`: a repeated write is a full recalculation). */
export function ponerTexto(e: HTMLElement, texto: string): void {
  if (e.textContent !== texto) e.textContent = texto;
}
