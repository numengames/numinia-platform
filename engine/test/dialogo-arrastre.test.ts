// A3: the conversation box (#dialogo: the greeting and the quest card) is grabbed by its head (the person's name and the quest's
// «New adventure» zone; never a button or the text), stays where the player drops it (`numinia.panel.dialogo`, fractions) and
// never follows the speaker; a double click on the head brings it back to the side (or to the world's spot).
// The real montarDialogo, anclar and hacerArrastrable run on a stand-in DOM (only what they touch).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { montarDialogo } from "../apps/plaza/dialogo.ts";
import { hacerArrastrable } from "../apps/plaza/arrastrar.ts";
import { anclar } from "../apps/plaza/anclar.ts";
import { conectarCapaMundo } from "../apps/plaza/capa-mundo.ts";
import { interfazVacia } from "../packages/feature/src/sitios.ts";
import type { InterfazMundo } from "../packages/feature/src/sitios.ts";

// ---- stand-ins ----
const def = (k: string, v: unknown): void => { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
const guardados = new Map<string, string>();
def("localStorage", { getItem: (k: string) => guardados.get(k) ?? null, setItem: (k: string, v: string) => { guardados.set(k, v); }, removeItem: (k: string) => { guardados.delete(k); } });
def("innerWidth", 1280); def("innerHeight", 720);
def("matchMedia", () => ({ matches: false }));
def("MutationObserver", class { observe(): void {} });
let cola: Array<() => void> = [];
def("requestAnimationFrame", (f: () => void) => { cola.push(f); return 1; });
/** One animation frame: runs what was asked for since the last one. */
const cuadro = (n = 1): void => { for (let i = 0; i < n; i++) { const hoy = cola; cola = []; for (const f of hoy) f(); } };
const deVentana = new Map<string, Array<(e?: unknown) => void>>();
def("addEventListener", (t: string, f: () => void) => { deVentana.set(t, [...(deVentana.get(t) ?? []), f]); });

type Ev = Record<string, unknown>;
interface Fake {
  tag: string; hidden: boolean; className: string; children: Fake[]; estilo: Map<string, { v: string; p: string }>; clases: Set<string>;
  dispara(t: string, ev?: Ev): void; getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  [k: string]: unknown;
}
const hechos: Fake[] = [];
function elem(tag = "div", ancho = 360, alto = 400): Fake {
  const oyentes = new Map<string, Array<(e: Ev) => void>>();
  const estilo = new Map<string, { v: string; p: string }>();
  const clases = new Set<string>();
  const e = {
    tag, hidden: false, textContent: "", className: "", id: "", type: "", innerHTML: "", title: "", dataset: {} as Record<string, string>,
    style: { cssText: "", setProperty: (k: string, v: string, p = "") => { estilo.set(k, { v, p }); }, removeProperty: (k: string) => { estilo.delete(k); } },
    children: [] as unknown as Fake[], firstElementChild: null as Fake | null, offsetWidth: ancho, offsetHeight: alto,
    classList: { add: (...k: string[]) => { for (const x of k) clases.add(x); }, remove: (...k: string[]) => { for (const x of k) clases.delete(x); }, contains: (k: string) => clases.has(k), toggle: (k: string, on?: boolean) => { if (on ?? !clases.has(k)) clases.add(k); else clases.delete(k); } },
    append(...c: Fake[]) { this.children.push(...c); }, replaceChildren(...c: Fake[]) { this.children = c; this.firstElementChild = c[0] ?? null; },
    setAttribute() {}, contains: () => false, focus() {}, blur() {}, getClientRects: () => [{}], estilo, clases,
    addEventListener(t: string, f: (e: Ev) => void) { oyentes.set(t, [...(oyentes.get(t) ?? []), f]); },
    setPointerCapture() {},
    dispara(t: string, ev: Ev = {}) { for (const f of oyentes.get(t) ?? []) f({ button: 0, pointerId: 1, target: { closest: () => null }, preventDefault() {}, ...ev }); },
    // where the box is: its inline spot, else the spot anclar.ts gave it, else the middle (what the CSS does)
    getBoundingClientRect() {
      const m = /^(-?\d+)px auto auto (-?\d+)px$/.exec(estilo.get("inset")?.v ?? "");
      if (m) return { left: Number(m[2]), top: Number(m[1]), width: ancho, height: alto };
      const x = estilo.get("--dlg-x")?.v, y = estilo.get("--dlg-y")?.v;
      if (x && y && clases.has("anclado")) return { left: parseInt(x), top: parseInt(y), width: ancho, height: alto };
      return { left: Math.round((innerWidth - ancho) / 2), top: Math.round((innerHeight - alto) / 2), width: ancho, height: alto };
    },
  };
  return e as unknown as Fake;
}
def("document", { createElement: (tag: string) => { const e = elem(tag, 100, 20); hechos.push(e); return e; }, querySelectorAll: () => [], getElementById: () => null, activeElement: null });

// the world's layer, as a server would say it
let capaServidor: InterfazMundo = interfazVacia();
const oyentesMundo: Array<() => void> = [];
conectarCapaMundo({ actual: () => capaServidor, puede: () => true, guardar: () => ({ ok: true }), alCambiar: (fn) => { oyentesMundo.push(fn); return () => {}; } });
const mundoDice = (paneles: InterfazMundo["paneles"]): void => { capaServidor = { ...interfazVacia(), paneles }; for (const fn of oyentesMundo) fn(); };

type D = { pnj: string; nombre: string; texto: string; opciones: string[]; oferta?: { mision: string; titulo: string; resumen: string; objetivos: string[]; premios: string } };
const OFERTA = { mision: "m1", titulo: "El faro", resumen: "", objetivos: ["Sube al faro"], premios: "" };

/** The page's wiring on the stand-in DOM: a conversation box given the person's head, opened with `abrir()`. */
function pagina() {
  hechos.length = 0; cola = [];
  const caja = elem("div", 360, 400); caja.hidden = true;
  let actual: D | null = null; const oyentes: Array<(q: "libro" | "dialogo" | "nota") => void> = [];
  const cabeza = { x: 300, y: 300 };
  const ctl = { dialogo: () => actual, elegir: () => ({ ok: true as const }), adios: () => { actual = null; for (const f of oyentes) f("dialogo"); return { ok: true as const }; }, estado: { ultimoRechazo: "" }, alCambiar: (f: (q: "libro" | "dialogo" | "nota") => void) => { oyentes.push(f); } };
  montarDialogo(ctl as never, caja as never, { renderer: { domElement: caja as never } }, { donde: () => ({ ...cabeza }) });
  const abrir = (d: Partial<D> = {}): void => { actual = { pnj: "alma", nombre: "Alma", texto: "Hola", opciones: ["Vale"], ...d }; for (const f of oyentes) f("dialogo"); cuadro(2); };
  const cerrar = (): void => { actual = null; for (const f of oyentes) f("dialogo"); cuadro(); };
  const por = (f: (e: Fake) => boolean): Fake => hechos.find(f)!;
  return { caja, cabeza, abrir, cerrar, nombre: por((e) => e.tag === "h2"), mision: por((e) => e.className === "dlg-mision"), adios: por((e) => e.className === "adios"), texto: por((e) => e.className === "texto"), opciones: por((e) => e.className === "opciones") };
}
type P = ReturnType<typeof pagina>;
/** The pointer takes `asa` and lets go with the box's top-left at (x, y). */
const arrastra = (P: P, asa: Fake, x: number, y: number): void => {
  const r = P.caja.getBoundingClientRect();
  asa.dispara("pointerdown", { clientX: r.left + 10, clientY: r.top + 10 });
  asa.dispara("pointermove", { clientX: x + 10, clientY: y + 10 });
  asa.dispara("pointerup", {});
};
const donde = (P: P): { x: number; y: number } => { const r = P.caja.getBoundingClientRect(); return { x: r.left, y: r.top }; };
const guardado = (): { fx: number; fy: number } | null => JSON.parse(guardados.get("numinia.panel.dialogo") ?? "null");
beforeEach(() => { guardados.clear(); mundoDice({}); def("innerWidth", 1280); def("innerHeight", 720); });

test("by default the box stays at the side, not beside the person, and the head (name and quest zone) is the handle, not the text or the buttons", () => {
  const P = pagina();
  P.abrir({ oferta: OFERTA });
  assert.equal(P.caja.hidden, false);
  for (const h of [P.nombre, P.mision]) assert.ok(h.clases.has("asa-arrastre"), `${h.tag}.${h.className} is a handle`);
  for (const n of [P.texto, P.opciones, P.adios]) assert.equal(n.clases.has("asa-arrastre"), false, `${n.className} is not a handle`);
  P.cabeza.x = 900; cuadro(2);
  assert.equal(P.caja.clases.has("anclado"), false, "it does not follow the speaker");
  assert.equal(P.caja.estilo.has("inset"), false, "the stylesheet places it at the side");
  assert.equal(P.caja.estilo.has("--dlg-x"), false, "no anchor spot");
  assert.equal(guardado(), null, "nothing kept");
});

test("dragging by the name moves the box, keeps fractions in numinia.panel.dialogo and it stays there", () => {
  const P = pagina();
  P.abrir();
  arrastra(P, P.nombre, 200, 100);
  assert.deepEqual(donde(P), { x: 200, y: 100 });
  const g = guardado()!;
  assert.ok(Math.abs(g.fx - 200 / (1280 - 360)) < 0.001 && Math.abs(g.fy - 100 / (720 - 400)) < 0.001, JSON.stringify(g));
  cuadro();
  assert.equal(P.caja.clases.has("anclado"), false, "no longer anchored");
  P.cabeza.x = 1000; P.cabeza.y = 500; cuadro(3);
  assert.deepEqual(donde(P), { x: 200, y: 100 }, "the person walked off: the box stays where it was dropped");
  assert.equal(P.caja.estilo.has("--dlg-x"), false, "no anchor work on it");
  assert.equal(P.caja.estilo.get("inset")?.p, "important", "the spot wins over the stylesheet's !important rules");
});

test("the quest's head («New adventure» zone) drags it too", () => {
  const P = pagina();
  P.abrir({ oferta: OFERTA });
  arrastra(P, P.mision, 600, 250);
  assert.deepEqual(donde(P), { x: 600, y: 250 });
  assert.ok(guardado());
});

test("a press on a button inside the head never starts a drag, and a plain click keeps nothing", () => {
  const P = pagina();
  P.abrir();
  P.nombre.dispara("pointerdown", { clientX: 5, clientY: 5, target: { closest: () => ({}) } });
  P.nombre.dispara("pointermove", { clientX: 400, clientY: 400 });
  P.nombre.dispara("pointerup", {});
  assert.equal(P.caja.clases.has("movido"), false);
  assert.equal(guardado(), null);
  const r = P.caja.getBoundingClientRect();
  P.nombre.dispara("pointerdown", { clientX: r.left + 3, clientY: r.top + 3 }); P.nombre.dispara("pointerup", {}); // click without moving
  assert.equal(guardado(), null, "a click on the head is not a move");
  assert.equal(P.caja.clases.has("movido"), false);
});

test("closed and opened again (another line, another conversation) it comes back to the player's spot, not beside the person", () => {
  const P = pagina();
  P.abrir(); arrastra(P, P.nombre, 700, 80);
  P.cerrar();
  assert.equal(P.caja.hidden, true);
  P.cabeza.x = 500; P.cabeza.y = 200;
  P.abrir({ texto: "Otra cosa", oferta: OFERTA });
  assert.deepEqual(donde(P), { x: 700, y: 80 }, "the same spot, with the quest card's own size");
  assert.equal(P.caja.clases.has("anclado"), false);
  assert.equal(P.caja.clases.has("corta"), false, "no leftover short form");
  assert.ok(guardado());
});

test("a double click on the head brings it back to the side and forgets the player's spot", () => {
  const P = pagina();
  P.abrir(); arrastra(P, P.nombre, 200, 100);
  P.cabeza.x = 900; P.cabeza.y = 300;
  P.nombre.dispara("dblclick", {});
  assert.equal(guardado(), null);
  assert.equal(P.caja.clases.has("movido"), false);
  assert.equal(P.caja.estilo.has("inset"), false, "the inline spot is gone");
  cuadro(2);
  assert.equal(P.caja.clases.has("anclado"), false, "back at the side, not following");
  // the same from the quest's head
  P.abrir({ oferta: OFERTA }); arrastra(P, P.mision, 300, 120); P.mision.dispara("dblclick", {});
  assert.equal(guardado(), null);
});

test("a double click on a button inside the head does nothing", () => {
  const P = pagina();
  P.abrir(); arrastra(P, P.nombre, 200, 100);
  P.nombre.dispara("dblclick", { target: { closest: () => ({}) } });
  assert.ok(guardado(), "the spot is still the player's");
});

test("the world's spot: a double click goes to it, the box does not follow the person, and when the world drops it, it goes back to the side", () => {
  const P = pagina();
  P.abrir(); arrastra(P, P.nombre, 200, 100);
  mundoDice({ dialogo: { fx: 1, fy: 0 } });
  assert.deepEqual(donde(P), { x: 200, y: 100 }, "the player's spot still wins over the world's");
  P.nombre.dispara("dblclick", {});
  assert.deepEqual(donde(P), { x: 1280 - 360, y: 0 }, "the world's spot");
  P.cabeza.x = 100; cuadro(3);
  assert.deepEqual(donde(P), { x: 920, y: 0 }, "it does not move with the person");
  assert.equal(guardado(), null, "the world's spot is not the player's");
  mundoDice({}); // the owner took it away: it goes back to the side
  cuadro(2);
  assert.equal(P.caja.clases.has("movido"), false);
  assert.equal(P.caja.estilo.has("inset"), false);
  assert.equal(P.caja.clases.has("anclado"), false);
});

test("a world's spot that arrives while the box is open moves it at once", () => {
  const P = pagina();
  P.abrir();
  mundoDice({ dialogo: { fx: 0, fy: 1 } });
  cuadro(2);
  assert.deepEqual(donde(P), { x: 0, y: 720 - 400 });
});

test("hacerArrastrable: several handles share one drag; with `activo` false (a phone) none of them starts one", () => {
  const caja = elem("div", 360, 400), a = elem("h2"), b = elem("div");
  let on = true, vueltas = 0;
  const m = hacerArrastrable(caja as never, [a as never, b as never], "numinia.panel.prueba", () => on, () => { vueltas++; });
  arrastra({ caja } as P, b, 50, 60);
  assert.ok(guardados.has("numinia.panel.prueba"));
  m.recolocar(); assert.equal(vueltas, 1, "the callback runs after every recolocar");
  on = false; guardados.clear(); caja.estilo.delete("inset"); caja.clases.delete("movido");
  arrastra({ caja } as P, a, 50, 60);
  assert.equal(guardados.has("numinia.panel.prueba"), false);
  assert.equal(caja.clases.has("movido"), false);
});

test("anclar: `quieto()` stops the loop and a later seguir() resumes it", () => {
  cola = []; // frames the other tests left behind
  const caja = elem("div", 360, 400);
  let quieto = false, p = { x: 300, y: 300 };
  const a = anclar(caja as never, () => p, () => true, () => quieto);
  a.seguir(); cuadro();
  assert.ok(caja.estilo.get("--dlg-x"));
  quieto = true; cuadro();
  assert.equal(cola.length, 0, "no frame is asked for any more: no work while it stays still");
  assert.equal(caja.clases.has("anclado"), false);
  quieto = false; p = { x: 900, y: 300 }; a.seguir(); cuadro();
  assert.equal(caja.clases.has("anclado"), true);
});
