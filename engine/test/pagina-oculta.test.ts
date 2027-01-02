// A repaint timer of the page does nothing while the tab is hidden (principle 2), shown on mounted pieces.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { montarVueloToque } from "../apps/plaza/vuelo-toque-ui.ts";
import { vigilarCodice } from "../apps/plaza/libro-codice-vigia.ts";
import { montarSolReal } from "../apps/plaza/sol-real.ts";

test("hidden tab: the flight buttons are not looked at; back to visible: once at once; taken off: never again", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const nodo = () => ({ hidden: false, style: {}, dataset: {}, setAttribute() {}, addEventListener() {}, append() {}, appendChild() {}, remove() {} });
  const oyentes = new Set<() => void>();
  const doc = { hidden: false, createElement: nodo, addEventListener: (_t: string, f: () => void) => { oyentes.add(f); }, removeEventListener: (_t: string, f: () => void) => { oyentes.delete(f); } };
  const antes = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true, writable: true });
  t.after(() => { if (antes) Object.defineProperty(globalThis, "document", antes); else delete (globalThis as { document?: unknown }).document; });
  const ocultar = (h: boolean): void => { doc.hidden = h; for (const f of [...oyentes]) f(); };

  let miradas = 0;
  const quitar = montarVueloToque(nodo() as unknown as HTMLElement, { puede: () => { miradas++; return true; }, volando: () => false, volar() {}, subir() {}, bajar() {} });
  assert.equal(miradas, 1);
  t.mock.timers.tick(300); assert.equal(miradas, 2);
  ocultar(true);
  t.mock.timers.tick(60_000); assert.equal(miradas, 2, "a minute hidden: nothing ran");
  ocultar(false); assert.equal(miradas, 3);
  quitar();
  assert.equal(oyentes.size, 0);
  t.mock.timers.tick(3_000); assert.equal(miradas, 3);
});

/** A document whose visibility the test drives, and mocked intervals. */
function paginaFalsa(t: TestContext) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const oyentes = new Set<() => void>();
  const doc = { hidden: false, addEventListener: (_t: string, f: () => void) => { oyentes.add(f); }, removeEventListener: (_t: string, f: () => void) => { oyentes.delete(f); } };
  const antes = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true, writable: true });
  t.after(() => { if (antes) Object.defineProperty(globalThis, "document", antes); else delete (globalThis as { document?: unknown }).document; });
  return { oyentes, ocultar(h: boolean): void { doc.hidden = h; for (const f of [...oyentes]) f(); } };
}

test("hidden tab: the codex does not look around; back to visible: once at once; stopped: never again", (t) => {
  const p = paginaFalsa(t);
  let miradas = 0;
  const parar = vigilarCodice(() => { miradas++; return null; }, 4000);
  t.mock.timers.tick(4000); assert.equal(miradas, 1);
  p.ocultar(true);
  t.mock.timers.tick(60_000); assert.equal(miradas, 1);
  p.ocultar(false); assert.equal(miradas, 2);
  parar();
  assert.equal(p.oyentes.size, 0);
  t.mock.timers.tick(8000); assert.equal(miradas, 2);
});

test("hidden tab: the sun is not moved and the location is not asked for until the page is seen", (t) => {
  const p = paginaFalsa(t);
  let soles = 0, preguntas = 0, ofrece = false;
  const view = { entorno: { get ofreceSolReal() { return ofrece; }, solReal: (s: unknown) => { if (s) soles++; return true; } } };
  const geo = { getCurrentPosition: (si: (x: unknown) => void) => { preguntas++; si({ coords: { latitude: 40.4, longitude: -3.7 } }); } };
  const m = montarSolReal({ view, ajustes: { get: () => true, set: () => true, alCambiar: () => {} }, geo: geo as never, cadaMs: 60_000 });
  p.ocultar(true); ofrece = true;
  t.mock.timers.tick(60_000); assert.equal(preguntas, 0);
  p.ocultar(false); assert.equal(preguntas, 1);
  const vistos = soles; assert.ok(vistos > 0);
  p.ocultar(true);
  t.mock.timers.tick(600_000); assert.equal(soles, vistos);
  p.ocultar(false); assert.ok(soles > vistos);
  m.parar();
  assert.equal(p.oyentes.size, 0);
});
