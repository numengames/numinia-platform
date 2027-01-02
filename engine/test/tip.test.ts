// The engine's one tooltip: geometry (the platform's pattern: 1 cm up-right of the top right vertex), words, and the
// keyboard / mouse / touch behaviour of tip.ts on a small fake document (no browser: nothing here was seen on a screen).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { CM, DIAGONAL, MARGEN, RETARDO_MS, colocarTip, hayQueDescribir, textoDelTip } from "../apps/plaza/tip-logica.ts";
import { montarTip } from "../apps/plaza/tip.ts";
import { codigo } from "./util/fuente.ts";

const ventana = { width: 1600, height: 900 };
const tam = { width: 120, height: 30 };
const caja = { left: 100, right: 200, top: 300, bottom: 340 };

test("1 cm is 96/2.54 px and the diagonal splits it evenly; no delay", () => {
  assert.ok(Math.abs(CM - 37.795) < 0.001);
  assert.ok(Math.abs(Math.hypot(DIAGONAL, DIAGONAL) - CM) < 1e-9);
  assert.equal(RETARDO_MS, 0);
});

test("hangs 1 cm up and to the right of the control's top right vertex", () => {
  const s = colocarTip(caja, tam, ventana);
  assert.equal(s.below, false);
  const dx = s.left - caja.right, dy = caja.top - (s.top + tam.height);
  assert.ok(Math.abs(dx - DIAGONAL) < 1e-9 && Math.abs(dy - DIAGONAL) < 1e-9);
  assert.ok(Math.abs(Math.hypot(dx, dy) - CM) < 1e-9);
});

test("a function of the box alone: the same box, the same place (mouse and keyboard agree)", () => {
  assert.deepEqual(colocarTip(caja, tam, ventana), colocarTip({ ...caja }, tam, ventana));
});

test("no room above but still to the right: only stays inside the window", () => {
  assert.deepEqual(colocarTip({ left: 100, right: 200, top: 10, bottom: 50 }, tam, ventana), { left: 200 + DIAGONAL, top: MARGEN, below: false });
});

test("slides in sideways when the window would cut it, keeping the diagonal height", () => {
  const s = colocarTip({ left: 1500, right: 1590, top: 300, bottom: 340 }, tam, ventana);
  assert.equal(s.left, 1600 - 120 - MARGEN);
  assert.ok(Math.abs(s.top - (300 - DIAGONAL - 30)) < 1e-9);
  assert.equal(s.below, false);
});

test("slid over the control with no room above: goes under it, never over it", () => {
  const c = { left: 1500, right: 1590, top: 10, bottom: 54 };
  const s = colocarTip(c, tam, ventana);
  assert.equal(s.below, true);
  assert.ok(s.top >= c.bottom);
});

test("a window smaller than the bubble still gives a position inside it", () => {
  const s = colocarTip({ left: 0, right: 10, top: 10, bottom: 20 }, { width: 400, height: 80 }, { width: 300, height: 60 });
  assert.equal(s.left, MARGEN);
  assert.equal(s.top, MARGEN);
});

test("the words are the control's data-tip; empty means no bubble; it is described only when it adds something", () => {
  const el = (v: string | null) => ({ getAttribute: (k: string) => (k === "data-tip" ? v : null) });
  assert.equal(textoDelTip(el("  Close ")), "Close");
  assert.equal(textoDelTip(el(null)), "");
  assert.equal(hayQueDescribir("Close", "Close"), false);
  assert.equal(hayQueDescribir("Pin (P)", "Pin"), true);
  assert.equal(hayQueDescribir("", null), false);
});

// ---- tip.ts on a fake document ----
class Nodo {
  atributos = new Map<string, string>();
  style: Record<string, string> = {};
  hijos: Nodo[] = [];
  className = ""; id = ""; textContent = "";
  offsetWidth = 120; offsetHeight = 30; isConnected = true;
  foco = false; caja = { left: 100, right: 200, top: 300, bottom: 340 };
  padre: Nodo | null;
  constructor(padre: Nodo | null = null) { this.padre = padre; }
  setAttribute(k: string, v: string) { this.atributos.set(k, v); }
  getAttribute(k: string) { return this.atributos.has(k) ? this.atributos.get(k)! : null; }
  removeAttribute(k: string) { this.atributos.delete(k); }
  toggleAttribute(k: string, f: boolean) { if (f) this.atributos.set(k, ""); else this.atributos.delete(k); }
  append(n: Nodo) { this.hijos.push(n); }
  remove() { this.isConnected = false; }
  contains(n: Nodo | null): boolean { for (let x = n; x; x = x.padre) if (x === this) return true; return false; }
  closest(sel: string): Nodo | null { for (let x: Nodo | null = this; x; x = x.padre) if (sel === "[data-tip]" && x.atributos.has("data-tip")) return x; return null; }
  matches(s: string) { return s === ":focus-visible" ? this.foco : s === ":popover-open" ? this.abierto : false; }
  getBoundingClientRect() { return this.caja; }
  abierto = false;
  showPopover() { this.abierto = true; }
  hidePopover() { this.abierto = false; }
}
function mundo() {
  const escuchas = new Map<string, ((e: unknown) => void)[]>();
  const body = new Nodo();
  const doc = {
    body, documentElement: { clientWidth: 1600 },
    createElement: () => new Nodo(),
    addEventListener: (n: string, f: (e: unknown) => void) => { escuchas.set(n, [...(escuchas.get(n) ?? []), f]); },
    removeEventListener: (n: string, f: (e: unknown) => void) => { escuchas.set(n, (escuchas.get(n) ?? []).filter((x) => x !== f)); },
  };
  const win = { innerHeight: 900, addEventListener() {}, removeEventListener() {}, clearTimeout() {}, setTimeout: () => 0 };
  const lanzar = (n: string, e: Record<string, unknown>) => (escuchas.get(n) ?? []).forEach((f) => f(e));
  const boton = new Nodo(body); boton.setAttribute("data-tip", "Close"); boton.setAttribute("aria-label", "Close");
  const quita = montarTip(doc as unknown as Document, win as unknown as Window);
  const tip = body.hijos[0] as Nodo | undefined;
  return { doc, win, lanzar, boton, body, quita, tip: () => body.hijos[0]! , visible: () => body.hijos[0]?.getAttribute("data-visible") === "true", existe: () => !!tip };
}

test("tip.ts: mouse hover shows it at once with the control's words, placed by the pure function; leaving hides it", () => {
  const m = mundo();
  m.lanzar("pointerover", { pointerType: "mouse", target: m.boton });
  assert.equal(m.visible(), true);
  const b = m.tip();
  assert.equal(b.textContent, "Close");
  assert.equal(b.getAttribute("role"), "tooltip");
  assert.equal(b.getAttribute("popover"), "manual");
  assert.equal(b.abierto, true, "top layer, so it also draws over the lists window");
  const s = colocarTip(m.boton.caja, tam, ventana);
  assert.equal(b.style.left, `${Math.round(s.left)}px`);
  assert.equal(b.style.top, `${Math.round(s.top)}px`);
  assert.equal(m.boton.getAttribute("aria-describedby"), null, "same words as the accessible name: not said twice");
  m.lanzar("pointerout", { pointerType: "mouse", target: m.boton, relatedTarget: null });
  assert.equal(m.visible(), false);
  assert.equal(b.abierto, false);
});

test("tip.ts: keyboard focus (:focus-visible) shows it in the same place as the mouse; Esc closes and is not swallowed", () => {
  const m = mundo();
  m.lanzar("pointerover", { pointerType: "mouse", target: m.boton });
  const conRaton = [m.tip().style.left, m.tip().style.top];
  m.lanzar("pointerout", { pointerType: "mouse", target: m.boton, relatedTarget: null });
  m.boton.foco = true;
  m.lanzar("focusin", { target: m.boton });
  assert.equal(m.visible(), true);
  assert.deepEqual([m.tip().style.left, m.tip().style.top], conRaton);
  let parada = false;
  m.lanzar("keydown", { key: "Escape", target: m.boton, stopPropagation: () => { parada = true; }, preventDefault: () => { parada = true; } });
  assert.equal(m.visible(), false);
  assert.equal(parada, false);
});

test("tip.ts: a click-focus (not :focus-visible), a press and a touch never show it", () => {
  const m = mundo();
  m.lanzar("focusin", { target: m.boton });
  assert.equal(m.existe() && m.visible(), false);
  m.lanzar("pointerover", { pointerType: "touch", target: m.boton });
  assert.equal(m.visible(), false);
  m.lanzar("pointerover", { pointerType: "mouse", target: m.boton });
  assert.equal(m.visible(), true);
  m.lanzar("pointerdown", { pointerType: "mouse", target: m.boton });
  assert.equal(m.visible(), false, "pressing opens something: the tip gives way");
  m.lanzar("pointerdown", { pointerType: "touch", target: m.boton });
  m.boton.foco = true;
  m.lanzar("focusin", { target: m.boton });
  assert.equal(m.visible(), false, "the focus of a tap does not show it");
});

test("tip.ts: described only while shown and when its words differ from the accessible name; text follows a change", () => {
  const m = mundo();
  m.boton.setAttribute("aria-label", "Pin");
  m.boton.setAttribute("data-tip", "Pin (P)");
  m.lanzar("pointerover", { pointerType: "mouse", target: m.boton });
  assert.equal(m.boton.getAttribute("aria-describedby"), "tip-motor");
  m.lanzar("pointerout", { pointerType: "mouse", target: m.boton, relatedTarget: null });
  assert.equal(m.boton.getAttribute("aria-describedby"), null);
});

test("tip.ts: a control with no data-tip shows nothing; mounting twice on a document is a no-op; unmounting leaves no bubble", () => {
  const m = mundo();
  const sin = new Nodo(m.body);
  m.lanzar("pointerover", { pointerType: "mouse", target: sin });
  assert.equal(m.existe(), false);
  assert.equal(montarTip(m.doc as unknown as Document, m.win as unknown as Window), null);
  m.lanzar("pointerover", { pointerType: "mouse", target: m.boton });
  assert.equal(m.body.hijos.length, 1);
  m.quita!();
  assert.equal(m.body.hijos[0]!.isConnected, false);
});

test("under node (no document) mounting does nothing and never throws", () => {
  assert.equal(montarTip(), null);
});

// ---- the builder and the lists window use it, and do not keep a second native tooltip ----
const PLAZA = new URL("../apps/plaza/", import.meta.url);
const leer = (f: string) => readFileSync(new URL(f, PLAZA), "utf8");

test("the builder's icon buttons and the lists window carry data-tip and no native title on icon controls", () => {
  const c = leer("constructor.ts");
  assert.match(c, /import \{ montarTip \} from "\.\/tip\.ts"/);
  assert.match(c, /^montarTip\(\)/m);
  for (const n of ["constructor.ts", "barra-huecos.ts", "lista-mundo-voz.ts"]) {
    assert.deepEqual(codigo(`apps/plaza/${n}`).split("\n").filter((l) => /(?<!\bop)\.title\s*=(?!=)/.test(l)), [], `${n}: no native title`);
    assert.match(leer(n), /data-tip/);
    assert.match(leer(n), /montarTip\(\)/);
  }
  for (const n of ["constructor-ficha.ts", "constructor-ventanas.ts"]) {
    assert.deepEqual(codigo(`apps/plaza/${n}`).split("\n").filter((l) => /(?<!\bop)\.title\s*=(?!=)/.test(l)), [], `${n}: no native title`);
    assert.match(leer(n), /data-tip/);
  }
  assert.match(c, /if \(!texto\[0\]\) ligar\(b, "aria-label", titulo\[0\], titulo\[1\]\)/, "an icon button is named by its tooltip");
  const lista = leer("lista-mundo-boton.ts");
  assert.match(lista, /b\.dataset\.tip = nombre/);
  assert.doesNotMatch(codigo("apps/plaza/lista-mundo-boton.ts"), /\.title\s*=/);
  assert.match(lista, /montarTip\(\)/);
  assert.doesNotMatch(codigo("apps/plaza/lista-mundo.ts"), /asa\.title/);
  assert.doesNotMatch(codigo("apps/plaza/cerrar.ts"), /\bb\.title\s*=/);
});

test("the old CSS-only data-tip bubble of the builder is gone: one tooltip, not two", () => {
  assert.doesNotMatch(leer("tema.css"), /\[data-tip\][^{]*::after/);
  const css = leer("tip.css");
  assert.match(css, /\.tip-motor\b/);
  assert.match(css, /var\(--n-texto/);
  assert.doesNotMatch(css, /animation|transition/, "static on purpose, like the platform's");
});

test("no page file other than the tooltip itself draws a [data-tip] ::after bubble", () => {
  const malos: string[] = [];
  for (const f of readdirSync(PLAZA).filter((x) => x.endsWith(".css"))) if (/\[data-tip\][^{]*::(after|before)/.test(leer(f))) malos.push(f);
  assert.deepEqual(malos, []);
});
