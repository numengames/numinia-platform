// The shell of the small windows (ventana-base.ts): hidden until shown, the veil closes, and the focus goes back where it was;
// the written answer and the reader use it.
import { test } from "node:test";
import assert from "node:assert/strict";

type Fake = {
  id: string; className: string; hidden: boolean; textContent: string; value: string; style: Record<string, string>; children: Fake[];
  oyentes: Record<string, (e: unknown) => void>; atributos: Record<string, string>;
  append(...c: Fake[]): void; setAttribute(n: string, v: string): void; addEventListener(t: string, f: (e: unknown) => void): void;
  contains(x: unknown): boolean; focus(): void; blur(): void; select(): void; click(): void;
};
const doc = { activeElement: null as Fake | null, createElement: (tag?: string): Fake => fake(tag), body: null as unknown as Fake };
const fake = (tag = "div"): Fake => {
  const clases = (): string[] => el.className.split(" ").filter(Boolean);
  const buscar = (e: Fake, clase: string): Fake | null => {
    for (const h of e.children) { if (h.className?.split(" ").includes(clase)) return h; const d = h.children && buscar(h, clase); if (d) return d; }
    return null;
  };
  const el: Fake = {
    id: "", className: "", hidden: false, textContent: "", value: "", style: {}, children: [], oyentes: {}, atributos: {},
    ...{ tagName: tag.toUpperCase(), dataset: {}, removeAttribute: (n: string) => { delete el.atributos[n]; },
      classList: { add: (...c: string[]) => { el.className = [...new Set([...clases(), ...c])].join(" "); }, contains: (c: string) => clases().includes(c) },
      replaceChildren: (...c: Fake[]) => { el.children = c; }, querySelector: (s: string) => buscar(el, s.slice(1)) },
    append: (...c) => { el.children.push(...c); },
    setAttribute: (n, v) => { el.atributos[n] = v; },
    addEventListener: (t, f) => { el.oyentes[t] = f; },
    contains: (x) => x === el || el.children.some((c) => c.contains?.(x)),
    focus: () => { doc.activeElement = el; },
    blur: () => { if (doc.activeElement === el) doc.activeElement = doc.body; },
    select: () => {},
    click: () => el.oyentes.click?.({ target: el }),
  };
  return el;
};
doc.body = fake();
(globalThis as Record<string, unknown>).document = doc;
(globalThis as Record<string, unknown>).addEventListener = () => {};
const { crearVentana } = await import("../apps/plaza/ventana-base.ts");
const { montarCajaClave } = await import("../apps/plaza/clave-html.ts");
const { montarLectura } = await import("../apps/plaza/lectura.ts");
const { abiertas, cerrarArriba } = await import("../apps/plaza/capas.ts");

const fuera = (): Fake => { const b = fake(); b.focus(); return b; };

test("a modal window starts hidden, says it is a dialog, and a tap on its veil (not on its content) closes it", () => {
  let cierres = 0;
  const v = crearVentana({ id: "una", modal: true, capa: { id: "una", rango: 1 }, cerrar: () => { cierres++; v.ocultar(); } });
  const el = v.el as unknown as Fake;
  assert.deepEqual([el.hidden, el.style.display, el.atributos.role, el.atributos["aria-modal"], el.className], [true, "none", "dialog", "true", "ventana-velo"]);
  assert.equal(v.mostrar(), true);
  assert.equal(v.mostrar(), false, "already open");
  assert.equal(el.style.display, "grid");
  assert.deepEqual(abiertas(), ["una"]);
  el.oyentes.click!({ target: fake() });
  assert.equal(cierres, 0);
  el.oyentes.click!({ target: el });
  assert.deepEqual([cierres, el.style.display, abiertas()], [1, "none", []]);
});

test("the focus goes back where it was on closing, and stays put when it had already left the window", () => {
  const v = crearVentana({ etiqueta: "section", id: "dos", modal: false, capa: { id: "dos", rango: 1 }, cerrar: () => v.ocultar() });
  const el = v.el as unknown as Fake, dentro = fake();
  el.append(dentro);
  assert.equal(el.oyentes.click, undefined, "no veil");
  const antes = fuera();
  v.mostrar(); dentro.focus(); v.mostrar(); v.ocultar();
  assert.equal(doc.activeElement, antes);
  v.mostrar(); const otro = fuera(); v.ocultar();
  assert.equal(doc.activeElement, otro);
});

test("the written answer takes the focus and gives it back", () => {
  const caja = montarCajaClave({ enviar: () => ({ ok: true }), cerrar: () => {}, abierta: () => false });
  const antes = fuera();
  caja.mostrar("?");
  assert.equal(caja.enfocada(), true);
  caja.ocultar();
  assert.equal(doc.activeElement, antes);
});

test("the reader takes the focus on its first page and gives it back when closed", () => {
  let abierta: { id: string; n: number; de: number; maxima: number; leida: boolean; titulo: string; subtitulo: string; texto: string } | null = null;
  const pagina = montarLectura({ lectura: { abierta: () => abierta, anterior: () => ({ ok: true }), siguiente: () => ({ ok: true }), cerrar: () => { abierta = null; return { ok: true }; }, estado: { ultimoRechazo: "" }, alCambiar: () => () => {} } });
  const antes = fuera();
  abierta = { id: "a", n: 1, de: 2, maxima: 1, leida: false, titulo: "T", subtitulo: "", texto: "texto" };
  pagina.pintar();
  assert.equal(doc.activeElement?.textContent, "texto");
  assert.equal(cerrarArriba(), true);
  assert.equal(doc.activeElement, antes);
});
