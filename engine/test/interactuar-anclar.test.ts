// The frame loop of the «E · …» prompt (apps/plaza/interactuar-anclar.ts), against a fake page: what it reads and writes per frame.
// The budget (AGENTS.md, principle 2): a still person and a still camera cost one projection per frame and no page measuring or writing.
import test from "node:test";
import assert from "node:assert/strict";
import { crearAnclaje } from "../apps/plaza/interactuar-anclar.ts";

type Lecturas = { rects: number; estilos: number; cajas: number; escrituras: number };
type Falso = HTMLElement & { _escrito: Map<string, string>; _clase: Set<string> };

function montar() {
  const lec: Lecturas = { rects: 0, estilos: 0, cajas: 0, escrituras: 0 };
  let dibujado = true;
  const boton = {
    hidden: false, offsetWidth: 128, offsetHeight: 36, dataset: {}, _escrito: new Map<string, string>(), _clase: new Set<string>(),
    getClientRects() { lec.rects++; return dibujado ? [{}] : []; },
    contains: () => false,
    classList: { add(c: string) { boton._clase.add(c); }, remove(c: string) { boton._clase.delete(c); } },
    style: { setProperty(k: string, v: string) { lec.escrituras++; boton._escrito.set(k, v); }, removeProperty(k: string) { boton._escrito.delete(k); } },
  } as unknown as Falso;
  // one panel in the way; `caja` is what it measures
  const caja = { left: 0, top: 0, width: 0, height: 0 };
  const panel = {
    hidden: false, contains: () => false, getClientRects: () => [{}],
    getBoundingClientRect() { lec.cajas++; return caja; },
  } as unknown as HTMLElement;
  const g = globalThis as Record<string, unknown>;
  const cola: FrameRequestCallback[] = [];
  Object.assign(g, {
    document: { hidden: false, querySelectorAll: () => [panel] },
    getComputedStyle: () => { lec.estilos++; return { visibility: "visible" }; },
    requestAnimationFrame: (f: FrameRequestCallback) => { cola.push(f); return cola.length; },
    innerWidth: 1440, innerHeight: 816,
  });
  let reloj = 0, proyecciones = 0, donde = { x: 700, y: 400 };
  const a = crearAnclaje({ view: { puntoEnPantalla: () => { proyecciones++; return donde; } }, boton, ahora: () => reloj });
  /** One drawn frame, `ms` after the last one. */
  const cuadro = (ms = 16): void => { reloj += ms; const f = cola.shift(); if (f) f(reloj); };
  return { a, boton, lec, cuadro, caja, cola, proyecciones: () => proyecciones, mover: (p: { x: number; y: number }) => { donde = p; }, ocultar: () => { dibujado = false; } };
}

test("a still prompt costs one projection per frame and no measuring or writing", () => {
  const m = montar();
  m.a.poner({ x: 1, y: 2, z: 3 });
  for (let i = 0; i < 4; i++) m.cuadro(); // settles: first measure, first scan, first write
  const antes = { ...m.lec }, proy = m.proyecciones();
  for (let i = 0; i < 10; i++) m.cuadro(16); // 160 ms after a 64 ms start: inside one quarter of a second
  assert.equal(m.proyecciones() - proy, 10, "the camera may move: project every frame");
  assert.deepEqual(m.lec, antes, "no page reads and no writes while nothing changed");
});

test("while still, the page is measured at most four times a second", () => {
  const m = montar();
  m.a.poner({ x: 1, y: 2, z: 3 });
  for (let i = 0; i < 3; i++) m.cuadro();
  const antes = { ...m.lec };
  for (let i = 0; i < 60; i++) m.cuadro(16); // about one second
  assert.ok(m.lec.estilos - antes.estilos <= 5 && m.lec.cajas - antes.cajas <= 5, `scans: ${m.lec.cajas - antes.cajas}`);
  assert.ok(m.lec.rects - antes.rects <= 2 * 5 + 5, `is it drawn? reads: ${m.lec.rects - antes.rects}`);
  assert.equal(m.lec.escrituras, antes.escrituras, "still no writes");
});

test("a moved point writes its two variables once; the same pixel again writes nothing", () => {
  const m = montar();
  m.a.poner({ x: 1, y: 2, z: 3 });
  for (let i = 0; i < 3; i++) m.cuadro();
  const n = m.lec.escrituras;
  m.mover({ x: 900, y: 300 });
  m.cuadro(); m.cuadro();
  assert.equal(m.lec.escrituras - n, 2, "--aviso-x and --aviso-y, once");
  assert.equal(m.boton._escrito.get("--aviso-x"), `${900 - 64}px`);
});

test("a piece that appears in the way moves the prompt within a quarter of a second", () => {
  const m = montar();
  m.a.poner({ x: 1, y: 2, z: 3 });
  for (let i = 0; i < 3; i++) m.cuadro();
  const libre = m.boton._escrito.get("--aviso-y");
  Object.assign(m.caja, { left: 600, top: 300, width: 300, height: 120 }); // a panel over the prompt
  for (let i = 0; i < 20; i++) m.cuadro(16);
  assert.notEqual(m.boton._escrito.get("--aviso-y"), libre, "the prompt left the panel");
});

test("it appears on the first frame after the page shows it, and the loop ends when it is not drawn", () => {
  const m = montar();
  m.a.poner({ x: 1, y: 2, z: 3 });
  m.cuadro();
  assert.ok(m.boton._clase.has("sobre-cosa"));
  m.ocultar(); // the interface is hidden: nothing is drawn
  for (let i = 0; i < 30 && m.cola.length; i++) m.cuadro(16);
  assert.equal(m.cola.length, 0, "no frame is asked for while nothing is on screen");
  assert.ok(!m.boton._clase.has("sobre-cosa"), "the prompt goes back to its place above the bar");
});
