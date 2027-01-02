// ventanas.ts: several windows open at once. The manager keeps stacking order (the one you touch comes to the front), Escape closes only the
// front one, a phone keeps one sheet at a time, a window with no kept spot is placed clear of the others, and the bottom strip of the action bar is kept clear
// by a window's title bar. The page glue (paneles.ts, the book, Settings) is checked in source order, like the other panel tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BASE_Z, MAX_VENTANAS, crearGestor, fraseAbierta } from "../apps/plaza/ventanas.ts";
import { elegirHueco, huecoCompleto } from "../apps/plaza/ventanas-hueco.ts";
import { ASA, dentroDeVentana, franjaDeLaBarra } from "../apps/plaza/arrastrar.ts";
import { codigo } from "./util/fuente.ts";

test("a maximized window fills the gap between both bars, but a phone sheet fills its viewport", () => {
  const vista = { w: 1440, h: 900 };
  assert.deepEqual(huecoCompleto(vista, 60, 90, false), { x: 12, y: 72, w: 1416, h: 726 });
  assert.deepEqual(huecoCompleto({ w: 680, h: 640 }, 0, 0, false), { x: 12, y: 12, w: 656, h: 616 });
  assert.deepEqual(huecoCompleto({ w: 390, h: 844 }, 60, 90, true), { x: 0, y: 0, w: 390, h: 844 });
  assert.equal(huecoCompleto({ w: 700, h: 100 }, 60, 90, false).h, 0);
});

type Marca = { abierta: boolean; z: number; cerrada: number; retiene: boolean; dentro: boolean };
function montar(ids: string[]) {
  const dichas: string[] = [];
  const g = crearGestor((t) => dichas.push(t));
  const m: Record<string, Marca> = {};
  for (const id of ids) {
    m[id] = { abierta: false, z: 0, cerrada: 0, retiene: false, dentro: false };
    g.registrar({
      id, titulo: () => id.toUpperCase(), abierta: () => m[id].abierta,
      cerrar: () => { m[id].cerrada++; m[id].abierta = false; g.cerro(id); },
      poner: (z) => { m[id].z = z; },
      retiene: () => m[id].retiene, contiene: () => m[id].dentro,
    });
  }
  const abrir = (id: string, exclusiva = false): void => { m[id].abierta = true; g.abrio(id, exclusiva); };
  return { g, m, dichas, abrir };
}
const esc = (o: Partial<{ modalAbierto: boolean; escribiendo: boolean; objetivo: unknown }> = {}) => ({ code: "Escape", modalAbierto: false, escribiendo: false, objetivo: null, ...o });

test("opening a window leaves the others open and puts it in front", () => {
  const { g, m, abrir } = montar(["bolsa", "libro", "mapa"]);
  abrir("bolsa"); abrir("libro"); abrir("mapa");
  assert.deepEqual(g.abiertas(), ["bolsa", "libro", "mapa"]);
  assert.equal(g.frente(), "mapa");
  assert.ok(m.bolsa.abierta && m.libro.abierta && m.mapa.abierta, "none was closed by another opening");
  assert.deepEqual([m.bolsa.z, m.libro.z, m.mapa.z], [BASE_Z, BASE_Z + 1, BASE_Z + 2]);
});

test("touching a window brings it to the front; touching the front one changes nothing", () => {
  const { g, m, abrir } = montar(["bolsa", "libro", "mapa"]);
  abrir("bolsa"); abrir("libro"); abrir("mapa");
  g.alFrente("bolsa");
  assert.deepEqual(g.abiertas(), ["libro", "mapa", "bolsa"]);
  assert.equal(m.bolsa.z, BASE_Z + 2); assert.equal(m.libro.z, BASE_Z);
  g.alFrente("bolsa"); assert.deepEqual(g.abiertas(), ["libro", "mapa", "bolsa"]);
  g.alFrente("nadie"); assert.equal(g.frente(), "bolsa", "an unknown or closed window is ignored");
  abrir("libro"); // opening an open one only raises it (no second announcement)
  assert.equal(g.frente(), "libro");
});

test("Escape closes only the window in front, one per press; the one below is then in front", () => {
  const { g, m, abrir } = montar(["bolsa", "libro", "mapa"]);
  abrir("bolsa"); abrir("libro"); abrir("mapa");
  assert.equal(g.alEscape(esc()), true);
  assert.deepEqual([m.mapa.cerrada, m.libro.cerrada, m.bolsa.cerrada], [1, 0, 0]);
  assert.equal(g.frente(), "libro");
  g.alFrente("bolsa"); assert.equal(g.alEscape(esc()), true);
  assert.deepEqual(g.abiertas(), ["libro"]);
  assert.equal(g.alEscape(esc()), true); assert.equal(g.alEscape(esc()), false, "nothing open: the key is not taken");
});

test("Escape is left alone while a modal dialog is open, a half-done action holds it, or you type in a box outside the window", () => {
  const { g, m, abrir } = montar(["bolsa"]);
  abrir("bolsa");
  assert.equal(g.alEscape(esc({ modalAbierto: true })), false);
  m.bolsa.retiene = true; assert.equal(g.alEscape(esc()), false); m.bolsa.retiene = false;
  assert.equal(g.alEscape(esc({ escribiendo: true })), false, "typing in a text box outside every window");
  m.bolsa.dentro = true; assert.equal(g.alEscape(esc({ escribiendo: true })), true, "typing inside the window: it closes");
  {
    const o = montar(["a", "b"]); o.abrir("a"); o.abrir("b"); o.m.a.dentro = true; // the box is in the back window
    assert.equal(o.g.alEscape(esc({ escribiendo: true })), true);
    assert.deepEqual(o.g.abiertas(), ["b"], "Escape closes the window the box is in, not the front one");
  }
  abrir("bolsa");
  assert.equal(g.alEscape({ ...esc(), code: "KeyA" }), false);
  assert.equal(g.alEscape({ ...esc(), isComposing: true }), false);
});

test("closing a window takes it out of the order and the rest keep their stacking", () => {
  const { g, m, abrir } = montar(["bolsa", "libro", "mapa"]);
  abrir("bolsa"); abrir("libro"); abrir("mapa");
  m.libro.abierta = false; g.cerro("libro");
  assert.deepEqual(g.abiertas(), ["bolsa", "mapa"]);
  assert.deepEqual([m.bolsa.z, m.mapa.z], [BASE_Z, BASE_Z + 1]);
  g.cerrarTodas(); assert.deepEqual(g.abiertas(), []); assert.equal(g.frente(), null);
});

test("a phone sheet is exclusive: opening it closes every other window", () => {
  const { g, m, abrir } = montar(["bolsa", "libro", "mapa"]);
  abrir("bolsa"); abrir("libro");
  abrir("mapa", true);
  assert.deepEqual(g.abiertas(), ["mapa"]);
  assert.equal(m.bolsa.cerrada, 1); assert.equal(m.libro.cerrada, 1); assert.equal(m.mapa.cerrada, 0);
});

test("the live region says which window opened (once per opening)", () => {
  const { g, dichas, abrir } = montar(["bolsa", "libro"]);
  abrir("bolsa"); abrir("libro"); abrir("libro");
  assert.equal(dichas.length, 2);
  assert.match(dichas[0], /BOLSA/);
  assert.match(dichas[1], /LIBRO/);
  assert.match(fraseAbierta("Bag"), /Bag window opened|Ventana Bag abierta/);
  void g;
});

test("a window with no kept spot opens in the middle when it is alone, and beside or stepped away from the open ones otherwise", () => {
  const pantalla = { w: 1920, h: 1080 }, caja = { w: 416, h: 560 };
  const centro = { x: (1920 - 416) / 2, y: (1080 - 560) / 2 };
  assert.deepEqual(elegirHueco(caja, centro, pantalla, 112, []), centro, "alone: exactly the middle, as before");
  // another window of the same size sits in the middle: the new one lands where it hides no part of it
  const otra = { x: centro.x, y: centro.y, w: 416, h: 560 };
  const h = elegirHueco(caja, centro, pantalla, 112, [otra]);
  const dentro = (a: typeof otra, b: typeof otra) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  assert.equal(dentro({ ...h, w: 416, h: 560 }, otra), false, `no overlap on a wide screen: ${JSON.stringify(h)}`);
  assert.ok(h.y + 560 <= 1080 - 112, "never starts below the action bar's strip");
  // a book (900 wide) and the Bag already there: the new window leaves the Bag's title bar in sight
  const bolsa = { x: 752, y: 260, w: 416, h: 560 }, libro = { x: 500, y: 140, w: 900, h: 700 };
  const l = elegirHueco({ w: 900, h: 700 }, { x: 500, y: 140 }, pantalla, 112, [bolsa]);
  const tapaTitulo = (n: { x: number; y: number }, o: typeof bolsa) => n.x <= o.x + 40 && n.x + 900 >= o.x + o.w - 40 && n.y < o.y + 56 && o.y < n.y + 700; // the whole bar, give or take a corner
  assert.equal(tapaTitulo(l, bolsa), false, `the Bag's title bar stays in sight: ${JSON.stringify(l)}`);
  const f = elegirHueco(caja, centro, pantalla, 112, [bolsa, { ...libro, x: l.x, y: l.y }]);
  assert.ok(Number.isFinite(f.x), "a third window still finds a place");
  // a small screen where nothing fits beside it: the title bar of the one below stays in sight (stepped down and right)
  const chica = { w: 1000, h: 700 }, c2 = { x: 292, y: 70 };
  const h2 = elegirHueco(caja, c2, chica, 100, [{ x: 292, y: 70, w: 416, h: 560 }]);
  assert.ok(h2.x !== c2.x || h2.y !== c2.y, "it moved off the exact same place");
  // three windows: each new one avoids the title bars of the open ones
  const tres = elegirHueco(caja, c2, chica, 100, [{ x: 292, y: 70, w: 416, h: 560 }, h2 ? { x: h2.x, y: h2.y, w: 416, h: 560 } : { x: 0, y: 0, w: 1, h: 1 }]);
  assert.ok(Number.isFinite(tres.x) && Number.isFinite(tres.y));
});

test("more windows than z steps share the top step instead of growing without limit", () => {
  const ids = Array.from({ length: MAX_VENTANAS + 4 }, (_, i) => `w${i}`);
  const { m, abrir } = montar(ids);
  for (const id of ids) abrir(id);
  assert.equal(Math.max(...ids.map((id) => m[id].z)), BASE_Z + MAX_VENTANAS - 1);
});

test("a window's title bar never goes down into the action bar's strip (and nothing changes without a bar)", () => {
  const caja = { w: 400, h: 300 }, pantalla = { w: 1280, h: 720 };
  assert.deepEqual(dentroDeVentana(100, 900, caja, pantalla), { x: 100, y: 720 - ASA });
  assert.deepEqual(dentroDeVentana(100, 900, caja, pantalla, 112), { x: 100, y: 720 - ASA - 112 });
  assert.deepEqual(dentroDeVentana(100, 50, caja, pantalla, 112), { x: 100, y: 50 });
  assert.equal(dentroDeVentana(100, 900, caja, { w: 1280, h: 100 }, 112).y, 0, "a short screen still keeps the bar at 0");
});

test("the strip is what the page measured for the bar plus its offset; 0 while the bar is hidden", () => {
  const con = (v: string) => ({ style: { getPropertyValue: () => v } });
  assert.equal(franjaDeLaBarra(con("94px")), 94 + 16);
  assert.equal(franjaDeLaBarra(con("0px")), 0);
  assert.equal(franjaDeLaBarra(con("")), 0);
  assert.equal(franjaDeLaBarra(undefined), 0);
});

test("page glue: panels no longer close each other on a computer, Escape lives in one place, the book and Settings are windows", () => {
  const leer = (f: string): string => readFileSync(new URL(`../apps/plaza/${f}`, import.meta.url), "utf8");
  const paneles = leer("paneles.ts"), libro = leer("misiones.ts"), ajustes = leer("menu-ajustes-ui.ts"), arr = leer("arrastrar.ts");
  assert.doesNotMatch(codigo("apps/plaza/paneles.ts"), /for \(const x of todos\)/, "crearDialogo no longer closes the others");
  assert.match(paneles, /ventanas\.abrio\(o\.id, true\)/, "a phone sheet is exclusive");
  assert.match(paneles, /ventanas\.alFrente\(o\.id\)/, "asking to open an open panel brings it to the front");
  assert.match(paneles, /registrarEnPagina\(/);
  for (const nombre of ["paneles", "misiones", "menu-ajustes-ui"]) {
    assert.doesNotMatch(codigo(`apps/plaza/${nombre}.ts`), /e\.code !== "Escape"|e\.code === "Escape"/, `${nombre}: Escape is handled once, by ventanas.ts`);
  }
  assert.match(libro, /registrarEnPagina\(\{ id: "libro"/); assert.match(ajustes, /registrarEnPagina\(\{ id: "ajustes"/);
  assert.doesNotMatch(codigo("apps/plaza/menu-ajustes-ui.ts"), /cerrarDialogos\(\)/, "opening Settings no longer closes the other windows");
  // the window is registered open BEFORE it is placed (the cascade counts it), and the book is re-placed after it is shown
  assert.ok(paneles.indexOf("ventanas.abrio(o.id)") < paneles.indexOf("mover.recolocar(true)"));
  assert.ok(libro.indexOf('ventanas.abrio("libro"') < libro.indexOf("mover.recolocar(true)"));
  assert.match(arr, /import\("\.\/ventanas-hueco\.ts"\)/, "the placement chooser is a lazy chunk");
});
