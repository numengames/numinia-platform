// The mirror card and the AR chooser on the window shell (ventana-base.ts): one dialog each, laid out by their own CSS,
// closed the same ways as before, and the focus given back.
import { test } from "node:test";
import assert from "node:assert/strict";

class Fake {
  id = ""; className = ""; hidden = false; textContent = ""; innerHTML = ""; title = ""; type = ""; disabled = false; isConnected = false; scrollTop = 0;
  style: Record<string, string> = {}; dataset: Record<string, string> = {}; attrs: Record<string, string> = {}; children: Fake[] = [];
  listeners: Record<string, (e: unknown) => void> = {};
  classList = { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false };
  parent: Fake | null = null;
  append(...c: (Fake | string)[]): void { for (const x of c) if (x instanceof Fake) { x.parent = this; x.isConnected = true; this.children.push(x); } }
  appendChild(c: Fake): Fake { this.append(c); return c; }
  prepend(...c: Fake[]): void { this.append(...c); }
  replaceChildren(...c: Fake[]): void { this.children = []; this.append(...c); }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); this.isConnected = false; }
  setAttribute(n: string, v: string): void { this.attrs[n] = v; }
  getAttribute(n: string): string | null { return this.attrs[n] ?? null; }
  hasAttribute(n: string): boolean { return n in this.attrs; }
  removeAttribute(n: string): void { delete this.attrs[n]; }
  addEventListener(t: string, f: (e: unknown) => void): void { this.listeners[t] = f; }
  contains(x: unknown): boolean { return x === this || this.children.some((c) => c.contains(x)); }
  querySelector(): null { return null; }
  focus(): void { doc.activeElement = this; }
}
const doc = {
  activeElement: null as Fake | null, body: new Fake(), head: new Fake(), documentElement: new Fake(), defaultView: null,
  createElement: (): Fake => new Fake(), createElementNS: (): Fake => new Fake(), createTextNode: (): Fake => new Fake(),
  getElementById: (): null => null, addEventListener: () => {},
};
Object.assign(globalThis, { document: doc, HTMLElement: Fake, addEventListener: () => {} });

const { montarEspejo } = await import("../apps/plaza/espejo.ts");
const { crearElegirAR } = await import("../apps/plaza/ar-elegir.ts");
const { abiertas, cerrarArriba } = await import("../apps/plaza/capas.ts");

const outside = (): Fake => { const b = new Fake(); b.isConnected = true; b.focus(); return b; };
const windows = (id: string): Fake[] => doc.body.children.filter((c) => c.id === id);

test("the mirror card is one dialog laid out by its CSS, takes the focus and gives it back", () => {
  const before = outside();
  let closed = 0;
  const state = { ficha: { objeto: "a" }, pedido: null, resultado: null, funcion: null, rechazo: "" };
  const card = montarEspejo({ espejo: {
    estado: state, cosa: () => ({ titulo: "T", tipo: "cron", estado: "activo", acciones: [] }), cerrarFicha: () => { closed++; },
    alCambiar: () => () => {}, vista: () => null,
  } as never });
  const box = card.caja as unknown as Fake;
  assert.deepEqual([windows("espejo-ficha").length, box.attrs.role, box.attrs["aria-modal"], box.hidden, box.style.display], [1, "dialog", "false", false, ""]);
  assert.ok(box.contains(doc.activeElement));
  assert.deepEqual(abiertas(), ["espejo"]);
  assert.equal(cerrarArriba(), true);
  assert.deepEqual([closed, box.hidden, box.style.display, abiertas()], [1, true, "none", []]);
  assert.equal(doc.activeElement, before);
});

test("the AR chooser is one modal dialog on its veil; a tap on the veil closes it and the focus goes back", async () => {
  const other = new Fake(); doc.body.replaceChildren(other);
  const before = outside();
  const link = { servidor: "wss://example.invalid/ws", diana: "d", nombre: "N" };
  const chooser = crearElegirAR({
    enlace: { vigente: () => ({ enlace: link }), enlace: async () => null }, view: { ar: { state: "off", jugando: false, exit: async () => {} } },
    condiciones: (() => null) as never, alMiniatura: () => {}, falloAR: () => "", movil: () => false, decir: () => {},
  });
  for (let round = 0; round < 2; round++) {
    before.focus();
    await chooser.abrir();
    const root = chooser.raiz() as unknown as Fake;
    assert.equal(windows("ar-elegir").length, 1);
    assert.deepEqual([root.attrs.role, root.attrs["aria-modal"], root.attrs["aria-labelledby"], root.hidden, root.style.display], ["dialog", "true", "ar-elegir-titulo", false, ""]);
    assert.deepEqual([root.hasAttribute("inert"), other.hasAttribute("inert")], [false, true]);
    assert.deepEqual(abiertas(), ["ar-elegir"]);
    root.listeners.click!({ target: new Fake() });
    assert.equal(chooser.abierto(), true);
    doc.activeElement = doc.body; // a tap on the veil leaves the focus on the page
    root.listeners.click!({ target: root });
    assert.deepEqual([chooser.abierto(), windows("ar-elegir").length, other.hasAttribute("inert"), abiertas()], [false, 0, false, []]);
    assert.equal(doc.activeElement, before);
  }
});
