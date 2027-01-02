// The wardrobe list, the person card and the video panel sit on the window shell (ventana-base.ts): each shows, hides and gives the focus back.
import { test } from "node:test";
import assert from "node:assert/strict";

type Fake = {
  id: string; hidden: boolean; textContent: string; innerHTML: string; style: Record<string, string>; dataset: Record<string, string>;
  atributos: Record<string, string>; children: Fake[]; oyentes: Record<string, (e: unknown) => void>; readonly firstElementChild: Fake | null;
  append(...c: unknown[]): void; appendChild(c: unknown): void; replaceChildren(...c: unknown[]): void; setAttribute(n: string, v: string): void;
  classList: { add(): void }; addEventListener(t: string, f: (e: unknown) => void): void; contains(x: unknown): boolean; querySelector(s: string): Fake | null; focus(): void; remove(): void;
};
const doc = { activeElement: null as Fake | null, createElement: (): Fake => fake(), createElementNS: (): Fake => fake(), body: null as unknown as Fake };
const fake = (): Fake => {
  const el: Fake = {
    id: "", hidden: false, textContent: "", innerHTML: "", style: {}, dataset: {}, atributos: {}, children: [], oyentes: {},
    get firstElementChild() { return el.children[0] ?? null; },
    append: (...c) => { el.children.push(...(c.filter((x) => typeof x === "object") as Fake[])); },
    appendChild: (c) => el.append(c),
    replaceChildren: (...c) => { el.children = []; el.append(...c); },
    setAttribute: (n, v) => { el.atributos[n] = v; },
    addEventListener: (t, f) => { el.oyentes[t] = f; },
    contains: (x) => x === el || el.children.some((c) => c.contains(x)),
    querySelector: (s) => { for (const c of el.children) { if (s.split(", ").includes(`#${c.id}`)) return c; const n = c.querySelector(s); if (n) return n; } return null; },
    focus: () => { doc.activeElement = el; },
    remove: () => {}, classList: { add: () => {} },
  };
  return el;
};
doc.body = fake();
const g = globalThis as Record<string, unknown>;
g.document = doc; g.addEventListener = () => {}; g.requestAnimationFrame = () => 0; g.cancelAnimationFrame = () => {};
g.innerWidth = 800; g.innerHeight = 600;
const { montarMenu } = await import("../apps/plaza/aspecto-menu.ts");
const { montarTarjeta } = await import("../apps/plaza/gente-tarjeta.ts");
const { montarVideoPantalla } = await import("../apps/plaza/video-pantalla.ts");
const { abiertas, cerrarArriba } = await import("../apps/plaza/capas.ts");

const fuera = (): Fake => { const b = fake(); b.focus(); return b; };
const caja = (id: string): Fake => doc.body.children.find((c) => c.id === id)!;
const estado = (e: Fake) => [e.style.display, e.atributos.role, e.atributos["aria-modal"]];

test("the wardrobe list takes the focus on its first look and gives it back", () => {
  const menu = montarMenu({ cambiar: () => ({ ok: true }) });
  assert.equal(caja("aspecto-menu"), undefined, "nothing built before opening");
  const antes = fuera();
  menu.abrir({ cosa: "a", nombre: "Wardrobe", opciones: "x=Uno" });
  assert.deepEqual(estado(caja("aspecto-menu")), ["block", "dialog", "false"]);
  assert.equal(doc.activeElement?.dataset.aspecto, "x");
  assert.equal(cerrarArriba(), true);
  assert.deepEqual([caja("aspecto-menu").style.display, abiertas()], ["none", []]);
  assert.equal(doc.activeElement, antes);
});

test("the person card takes the focus, Escape closes it and the focus goes back", () => {
  const acciones = new Proxy({}, { get: () => () => false }) as never;
  const tarjeta = montarTarjeta({ acciones, base: "", porQuien: () => ({ nombre: "Ada", avatar: "" }) as never, pedir: () => {}, vista: { personaEnPantalla: () => ({ x: 400, y: 300, m: 1 }) } });
  const antes = fuera();
  assert.equal(tarjeta.abrir(1), true);
  assert.deepEqual(estado(caja("gente-tarjeta")), ["block", "dialog", "false"]);
  assert.equal(doc.activeElement?.id, "gente-tarjeta-saludar");
  assert.equal(cerrarArriba(), true);
  assert.deepEqual([tarjeta.abierta(), caja("gente-tarjeta").style.display, abiertas()], [null, "none", []]);
  assert.equal(doc.activeElement, antes);
});

test("the video panel gives the focus back when the server closes it", () => {
  const panel = montarVideoPantalla({ video: { abierto: () => null, uno: () => null, cerrar: () => {}, alCambiar: () => {} }, vr: () => false, nivelBajo: () => false, yo: () => null });
  assert.equal(caja("video-pantalla").style.display, "none");
  const antes = fuera();
  panel.mostrar({ id: "v", titulo: "t", proveedor: "enlace", modo: "panel", url: "https://example.org/v", pagina: "https://example.org/v", padre: false } as never);
  assert.deepEqual([panel.abierta(), ...estado(caja("video-pantalla"))], [true, "block", "dialog", "false"]);
  assert.notEqual(doc.activeElement, antes);
  panel.ocultar();
  assert.deepEqual([panel.abierta(), abiertas()], [false, []]);
  assert.equal(doc.activeElement, antes);
});
