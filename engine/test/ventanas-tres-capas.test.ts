// A window's spot in three layers (apps/plaza/arrastrar.ts): kept as fractions, the old px form still read, the world's layer
// (capa-mundo.ts) under the player's, a double click that drops the player's spot, and a world change that moves an open window.
// Runs in Node with a tiny stand-in for the DOM: only what hacerArrastrable touches.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hacerArrastrable, leerGuardado, sitioEnEfecto } from "../apps/plaza/arrastrar.ts";
import { conectarCapaMundo } from "../apps/plaza/capa-mundo.ts";
import { interfazVacia } from "../packages/feature/src/sitios.ts";
import type { InterfazMundo } from "../packages/feature/src/sitios.ts";

// ---- stand-ins ----
const guardados = new Map<string, string>();
const def = (k: string, v: unknown): void => { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
def("localStorage", { getItem: (k: string) => guardados.get(k) ?? null, setItem: (k: string, v: string) => { guardados.set(k, v); }, removeItem: (k: string) => { guardados.delete(k); } });
def("innerWidth", 1280); def("innerHeight", 720);
const deVentana = new Map<string, Array<() => void>>();
def("addEventListener", (t: string, fn: () => void) => { deVentana.set(t, [...(deVentana.get(t) ?? []), fn]); });
const ventanaCambia = (w: number, h: number): void => { def("innerWidth", w); def("innerHeight", h); for (const fn of deVentana.get("resize") ?? []) fn(); };

type Ev = Record<string, unknown>;
function asaFalsa() {
  const oyentes = new Map<string, Array<(e: Ev) => void>>();
  return {
    classList: { add() {}, remove() {} },
    addEventListener: (t: string, fn: (e: Ev) => void) => { oyentes.set(t, [...(oyentes.get(t) ?? []), fn]); },
    setPointerCapture() {},
    dispara: (t: string, e: Ev = {}) => { for (const fn of oyentes.get(t) ?? []) fn({ button: 0, pointerId: 1, target: { closest: () => null }, preventDefault() {}, ...e }); },
  };
}
function cajaFalsa(w = 420, h = 500) {
  const estilo = new Map<string, { v: string; p: string }>();
  const clases = new Set<string>();
  const c = {
    offsetWidth: w, offsetHeight: h, abierta: true,
    style: { setProperty: (k: string, v: string, p = "") => { estilo.set(k, { v, p }); }, removeProperty: (k: string) => { estilo.delete(k); } },
    classList: { add: (k: string) => clases.add(k), remove: (k: string) => clases.delete(k), contains: (k: string) => clases.has(k) },
    getClientRects: () => (c.abierta ? [{}] : []),
    // where the box is: its inline spot, else the middle (what the CSS does)
    getBoundingClientRect: () => {
      const m = /^(\d+)px auto auto (-?\d+)px$/.exec(estilo.get("inset")?.v ?? "");
      const left = m ? Number(m[2]) : Math.round((innerWidth - w) / 2), top = m ? Number(m[1]) : Math.round((innerHeight - h) / 2);
      return { left, top, width: w, height: h };
    },
    estilo, clases,
    donde: () => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top }; },
  };
  return c;
}
type Caja = ReturnType<typeof cajaFalsa>;
const monta = (clave: string, activo = () => true, w = 420, h = 500) => {
  const caja = cajaFalsa(w, h), asa = asaFalsa();
  const m = hacerArrastrable(caja as unknown as HTMLElement, asa as unknown as HTMLElement, clave, activo);
  return { caja, asa, ...m };
};
const arrastra = (asa: ReturnType<typeof asaFalsa>, caja: Caja, aX: number, aY: number): void => {
  const r = caja.getBoundingClientRect();
  asa.dispara("pointerdown", { clientX: r.left + 10, clientY: r.top + 10 });
  asa.dispara("pointermove", { clientX: aX + 10, clientY: aY + 10 });
  asa.dispara("pointerup", {});
};

// the world's layer, as a server would say it
let capaServidor: InterfazMundo = interfazVacia();
const oyentesMundo: Array<() => void> = [];
conectarCapaMundo({ actual: () => capaServidor, puede: () => true, guardar: () => ({ ok: true }), alCambiar: (fn) => { oyentesMundo.push(fn); return () => {}; } });
const mundoDice = (paneles: InterfazMundo["paneles"]): void => { capaServidor = { ...interfazVacia(), paneles }; for (const fn of oyentesMundo) fn(); };
beforeEach(() => { guardados.clear(); mundoDice({}); ventanaCambia(1280, 720); });

// ---- pure ----
test("leerGuardado: fractions are clamped to 0..1; the old px form becomes fractions of the room left (and is marked old)", () => {
  const caja = { w: 420, h: 500 }, v = { w: 1280, h: 720 };
  assert.deepEqual(leerGuardado('{"fx":0.25,"fy":0.5}', caja, v), { sitio: { fx: 0.25, fy: 0.5 }, viejo: false });
  assert.deepEqual(leerGuardado('{"fx":-3,"fy":9}', caja, v), { sitio: { fx: 0, fy: 1 }, viejo: false });
  assert.deepEqual(leerGuardado('{"x":430,"y":110}', caja, v), { sitio: { fx: 0.5, fy: 0.5 }, viejo: true });
});

test("leerGuardado: nothing, bad JSON, other shapes and NaN are no spot at all", () => {
  const caja = { w: 420, h: 500 }, v = { w: 1280, h: 720 };
  for (const raw of [null, "", "{", "[]", "7", '"x"', "{}", '{"fx":1}', '{"x":"4","y":1}', '{"fx":null,"fy":0}']) assert.equal(leerGuardado(raw, caja, v), null, String(raw));
});

test("sitioEnEfecto: the player's spot, else the world's, else the engine's own (none: centred)", () => {
  const j = { fx: 0.1, fy: 0.2 }, m = { fx: 0.9, fy: 0.8 };
  assert.deepEqual(sitioEnEfecto(j, m), { capa: "jugador", sitio: j });
  assert.deepEqual(sitioEnEfecto(null, m), { capa: "mundo", sitio: m });
  assert.deepEqual(sitioEnEfecto(undefined, undefined), { capa: "motor", sitio: null });
  assert.deepEqual(sitioEnEfecto({ fx: 0, fy: 0 }, m), { capa: "jugador", sitio: { fx: 0, fy: 0 } }, "a spot at the corner (0, 0) is still a spot");
});

// ---- the window ----
test("a drag is kept as fractions, comes back at the same place, and means the same on a bigger screen", () => {
  const a = monta("numinia.panel.gente");
  a.recolocar();
  arrastra(a.asa, a.caja, 100, 50);
  assert.deepEqual(a.caja.donde(), { x: 100, y: 50 });
  assert.deepEqual(JSON.parse(guardados.get("numinia.panel.gente")!), { fx: 0.116, fy: 0.227 }); // 100/860, 50/220
  const b = monta("numinia.panel.gente");
  b.recolocar();
  assert.deepEqual(b.caja.donde(), { x: 100, y: 50 }, "reopened: the same place");
  ventanaCambia(1920, 1080);
  const c = monta("numinia.panel.gente");
  c.recolocar();
  assert.deepEqual(c.caja.donde(), { x: 174, y: 132 }, "a 1920×1080 screen: the same fractions of the room left");
});

test("a window let go half outside the screen settles inside the room it has, and that is what is kept", () => {
  const a = monta("numinia.panel.gente");
  a.recolocar();
  arrastra(a.asa, a.caja, 1000, 600); // 500 px tall in 720: the room left is 220 px, 420 wide in 1280: 860
  assert.deepEqual(a.caja.donde(), { x: 860, y: 220 });
  assert.deepEqual(JSON.parse(guardados.get("numinia.panel.gente")!), { fx: 1, fy: 1 });
});

test("the spot is placed with !important (the house frame and the book centre themselves with !important rules)", () => {
  const a = monta("numinia.panel.libro", () => true, 1024, 608);
  a.recolocar();
  assert.equal(a.caja.estilo.size, 0, "no spot anywhere: the CSS centre stays");
  arrastra(a.asa, a.caja, 40, 30);
  for (const k of ["inset", "margin", "transform"]) assert.equal(a.caja.estilo.get(k)?.p, "important", k);
  assert.equal(a.caja.estilo.get("transform")?.v, "none");
});

test("a spot saved in px by the older version is read as fractions and rewritten", () => {
  guardados.set("numinia.panel.frases", '{"x":430,"y":110}');
  const a = monta("numinia.panel.frases");
  a.recolocar();
  assert.deepEqual(a.caja.donde(), { x: 430, y: 110 });
  assert.deepEqual(JSON.parse(guardados.get("numinia.panel.frases")!), { fx: 0.5, fy: 0.5 });
});

test("the world's spot places a window nobody has moved; with none, nothing is set and the CSS centre stays", () => {
  const a = monta("numinia.panel.frases");
  a.recolocar();
  assert.equal(a.caja.clases.has("movido"), false);
  mundoDice({ frases: { fx: 1, fy: 0 } });
  a.recolocar();
  assert.deepEqual(a.caja.donde(), { x: 860, y: 0 });
  mundoDice({});
  a.recolocar();
  assert.equal(a.caja.estilo.size, 0);
  assert.equal(a.caja.clases.has("movido"), false);
});

test("the player's spot wins over the world's; a double click drops it and the world's comes back; again with no world's, the middle", () => {
  mundoDice({ gente: { fx: 1, fy: 1 } });
  const a = monta("numinia.panel.gente");
  a.recolocar();
  assert.deepEqual(a.caja.donde(), { x: 860, y: 220 }, "the world's");
  arrastra(a.asa, a.caja, 100, 50);
  assert.deepEqual(a.caja.donde(), { x: 100, y: 50 });
  const b = monta("numinia.panel.gente"); b.recolocar();
  assert.deepEqual(b.caja.donde(), { x: 100, y: 50 }, "the player's, on the next opening");
  a.asa.dispara("dblclick");
  assert.equal(guardados.has("numinia.panel.gente"), false, "the player's layer is gone");
  assert.deepEqual(a.caja.donde(), { x: 860, y: 220 }, "the world's is back");
  mundoDice({});
  a.asa.dispara("dblclick");
  assert.deepEqual(a.caja.donde(), { x: 430, y: 110 }, "no world's: the middle");
  assert.equal(a.caja.estilo.size, 0);
});

test("a button in the bar never starts a drag nor a double-click reset", () => {
  const a = monta("numinia.panel.gente");
  a.recolocar();
  const boton = { closest: () => ({}) };
  a.asa.dispara("pointerdown", { target: boton, clientX: 5, clientY: 5 });
  a.asa.dispara("pointermove", { target: boton, clientX: 300, clientY: 300 });
  a.asa.dispara("pointerup", {});
  assert.equal(guardados.size, 0);
  assert.equal(a.caja.clases.has("movido"), false);
  guardados.set("numinia.panel.gente", '{"fx":0,"fy":0}');
  a.asa.dispara("dblclick", { target: boton });
  assert.equal(guardados.size, 1);
});

test("a world change moves an OPEN window at once, not a closed one, and never one the player has placed", () => {
  const abierta = monta("numinia.panel.frases"), cerrada = monta("numinia.panel.frases"), propia = monta("numinia.panel.gente");
  cerrada.caja.abierta = false;
  guardados.set("numinia.panel.gente", '{"fx":0,"fy":0}');
  abierta.recolocar(); propia.recolocar();
  mundoDice({ frases: { fx: 0, fy: 1 }, gente: { fx: 1, fy: 1 } });
  assert.deepEqual(abierta.caja.donde(), { x: 0, y: 220 });
  assert.equal(cerrada.caja.estilo.size, 0, "a closed window waits for its next opening");
  assert.deepEqual(propia.caja.donde(), { x: 0, y: 0 }, "the player's own spot stays");
});

test("a resize puts a moved window at the same fractions of the new room; a window nobody moved is left to the CSS", () => {
  const a = monta("numinia.panel.gente"), b = monta("numinia.panel.frases");
  a.recolocar(); b.recolocar();
  arrastra(a.asa, a.caja, 430, 110); // the middle, by hand
  ventanaCambia(1920, 1080);
  assert.deepEqual(a.caja.donde(), { x: 750, y: 290 });
  assert.equal(b.caja.estilo.size, 0);
});

test("when the window is not floating (a phone), no spot of any layer applies and the window is centred", () => {
  guardados.set("numinia.panel.gente", '{"fx":0,"fy":0}');
  mundoDice({ gente: { fx: 1, fy: 1 } });
  const a = monta("numinia.panel.gente", () => false);
  a.recolocar();
  assert.equal(a.caja.estilo.size, 0);
  arrastra(a.asa, a.caja, 5, 5);
  assert.equal(a.caja.clases.has("movido"), false, "no drag either");
});

test("a window bigger than the screen sits at 0 and a spot never takes its bar out of reach", () => {
  mundoDice({ libro: { fx: 1, fy: 1 } });
  const a = monta("numinia.panel.libro", () => true, 1400, 900);
  a.recolocar();
  const { x, y } = a.caja.donde();
  assert.ok(x <= 0 && x >= 1280 - 1400, `x ${x}`);
  assert.ok(y <= 720 - 48, `y ${y}`);
});

test("a panel is placed again after `alAbrir` fills it: a spot kept as fractions needs the real height (the first open after a reload sat too low)", () => {
  const fuente = readFileSync(new URL("../apps/plaza/paneles.ts", import.meta.url), "utf8");
  const abrir = fuente.slice(fuente.indexOf("abrir() {"), fuente.indexOf("cerrar() {"));
  const llena = abrir.indexOf("o.alAbrir?.()");
  assert.ok(llena > 0, "abrir() calls alAbrir");
  assert.match(abrir.slice(llena), /mover\.recolocar\((true)?\)/, "recolocar runs again once alAbrir has filled the window");
});
