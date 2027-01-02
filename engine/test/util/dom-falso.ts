// A very small DOM for the tests of the plaza's own builders (marco-casa.ts, piezas.ts): the tests run without a browser and without a DOM
// library. It knows elements, classes, attributes, children, listeners and the few selectors those files use; nothing about layout.
type Oyente = (e: { type: string; target: Nodo; detail?: unknown }) => void;

class Clases {
  private s = new Set<string>();
  add(...c: string[]): void { for (const x of c) if (x) this.s.add(x); }
  remove(...c: string[]): void { for (const x of c) this.s.delete(x); }
  contains(c: string): boolean { return this.s.has(c); }
  toggle(c: string, si = !this.s.has(c)): boolean { if (si) this.s.add(c); else this.s.delete(c); return si; }
  set(v: string): void { this.s = new Set(v.split(/\s+/).filter(Boolean)); }
  toString(): string { return [...this.s].join(" "); }
}

export class Nodo {
  tagName: string; id = ""; title = ""; hidden = false; tabIndex = 0; innerHTML = ""; type = ""; value = ""; checked = false; htmlFor = "";
  classList = new Clases(); dataset: Record<string, string> = {}; children: Nodo[] = []; parentNode: Nodo | null = null;
  private texto = ""; private atributos = new Map<string, string>(); private oyentes = new Map<string, Oyente[]>();
  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get className(): string { return this.classList.toString(); }
  set className(v: string) { this.classList.set(v); }
  get textContent(): string { return this.texto + this.children.map((c) => c.textContent).join(""); }
  set textContent(v: string) { this.texto = v; this.children = []; }
  get firstChild(): Nodo | null { return this.children[0] ?? null; }
  setAttribute(n: string, v: string): void { this.atributos.set(n, String(v)); }
  getAttribute(n: string): string | null { return this.atributos.get(n) ?? null; }
  hasAttribute(n: string): boolean { return this.atributos.has(n); }
  removeAttribute(n: string): void { this.atributos.delete(n); }
  private poner(x: Nodo | string): Nodo { const n = typeof x === "string" ? Object.assign(new Nodo("#text"), { textContent: x }) : x; n.remove(); n.parentNode = this; return n; }
  append(...k: (Nodo | string)[]): void { for (const x of k) { const n = this.poner(x); this.children.push(n); } }
  insertBefore(n: Nodo, antes: Nodo | null): void { const p = this.poner(n), i = antes ? this.children.indexOf(antes) : -1; if (i < 0) this.children.push(p); else this.children.splice(i, 0, p); }
  replaceChildren(...k: (Nodo | string)[]): void { for (const c of this.children) c.parentNode = null; this.children = []; this.texto = ""; this.append(...k); }
  remove(): void { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter((x) => x !== this); this.parentNode = null; } }
  addEventListener(t: string, f: Oyente): void { this.oyentes.set(t, [...(this.oyentes.get(t) ?? []), f]); }
  lanzar(t: string): void { for (const f of this.oyentes.get(t) ?? []) f({ type: t, target: this }); }
  click(): void { this.lanzar("click"); }
  focus(): void { /* nothing to see */ }
  /** «tag», «.class», «#id» and lists of them: what the builders ask for. */
  matches(sel: string): boolean { return sel.split(",").map((s) => s.trim()).some((s) => (s[0] === "." ? this.classList.contains(s.slice(1)) : s[0] === "#" ? this.id === s.slice(1) : this.tagName === s.toUpperCase())); }
  querySelectorAll(sel: string): Nodo[] { return this.children.flatMap((c) => [...(c.matches(sel) ? [c] : []), ...c.querySelectorAll(sel)]); }
  querySelector(sel: string): Nodo | null { return this.querySelectorAll(sel)[0] ?? null; }
}

/** An element with its classes, id and children. */
export function nodo(tag: string, o: { clase?: string; id?: string; texto?: string } = {}, ...hijos: Nodo[]): Nodo {
  const n = new Nodo(tag);
  n.className = o.clase ?? ""; n.id = o.id ?? "";
  if (o.texto) n.textContent = o.texto;
  n.append(...hijos);
  return n;
}

/** Puts a `document` in place for the builders. Call it before importing them. */
export function ponerDocumento(...cuerpo: Nodo[]): Nodo {
  const body = nodo("body", {}, ...cuerpo);
  Object.assign(globalThis, { document: { createElement: (t: string) => new Nodo(t), getElementById: (id: string) => body.querySelector(`#${id}`), documentElement: nodo("html"), body, addEventListener() { /* nothing */ } } });
  return body;
}
