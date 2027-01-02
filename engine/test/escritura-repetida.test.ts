// A quiet page must do no work: the timers that refresh a panel (every 300 ms to 1 s) must not write `hidden`, a text or an
// attribute with the value it already has. In a browser each repeated write is a full style recalculation (F39 measured 12 a
// second, 10 recalculations a second on a still page, and the heat that means on a phone). These checks count the writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ocultar, ponerTexto } from "../apps/plaza/dom.ts";
import { montarVideoMandos } from "../apps/plaza/video-mandos.ts";
import { montarContadores } from "../apps/plaza/contadores.ts";
import type { Contador } from "../features/contadores/client.ts";

/** A bare element that counts what is written to it. `hidden`, `textContent` and attributes are stored, like the page does. */
class Contando {
  tag: string; escrituras: Record<string, number> = {};
  private _hidden = false; private _texto = ""; private attrs = new Map<string, string>();
  children: Contando[] = []; dataset: Record<string, string> = {}; id = ""; className = "";
  classList = { toggle: () => true, add() {}, remove() {}, contains: () => false };
  constructor(tag = "div") { this.tag = tag; }
  private cuenta(k: string) { this.escrituras[k] = (this.escrituras[k] ?? 0) + 1; }
  get hidden() { return this._hidden; }
  set hidden(v: boolean) { this.cuenta("hidden"); this._hidden = v; }
  get textContent() { return this._texto; }
  set textContent(v: string) { this.cuenta("textContent"); this._texto = v; }
  setAttribute(n: string, v: string) { this.cuenta(`attr:${n}`); this.attrs.set(n, String(v)); }
  getAttribute(n: string) { return this.attrs.get(n) ?? null; }
  append(...k: Contando[]) { this.children.push(...k); }
  appendChild(k: Contando) { this.children.push(k); return k; }
  replaceChildren(...k: Contando[]) { this.children = k; }
  addEventListener() {}
  remove() {}
}
const ponerDocumento = (creados: Contando[] = []) => {
  const body = new Contando("body");
  Object.assign(globalThis, { document: { hidden: true, head: { appendChild() {}, append() {} }, body, createElement: (t: string) => { const e = new Contando(t); creados.push(e); return e; } } });
  return body;
};
const veces = (e: Contando, k: string) => e.escrituras[k] ?? 0;

test("ocultar and ponerTexto write only when the value changes", () => {
  const e = new Contando();
  for (let i = 0; i < 5; i++) ocultar(e as unknown as HTMLElement, false); // already shown: nothing to write
  assert.equal(veces(e, "hidden"), 0);
  for (let i = 0; i < 5; i++) ocultar(e as unknown as HTMLElement, true);
  assert.equal(veces(e, "hidden"), 1);
  ocultar(e as unknown as HTMLElement, false);
  assert.equal(veces(e, "hidden"), 2);
  for (let i = 0; i < 5; i++) ponerTexto(e as unknown as HTMLElement, "hola");
  assert.equal(veces(e, "textContent"), 1);
  ponerTexto(e as unknown as HTMLElement, "adiós");
  assert.equal(veces(e, "textContent"), 2);
});

test("video controls: refreshing the panel 20 times writes `hidden` once per element", () => {
  const creados: Contando[] = [];
  ponerDocumento(creados);
  const panel = new Contando("section");
  let hay = true;
  const control = () => (hay ? { playbackBlocked: () => false, pausado: () => false, alternarPausa() {}, silenciado: () => false, volumen: () => 1, parar() {}, fijarVolumen() {}, alternarSilencio() {}, audioAvailable: () => false } : null);
  const bar = montarVideoMandos({ panel: panel as unknown as HTMLElement, lista: () => [{ id: "v", tipo: "video", x: 0, z: 1 }], puedeCambiar: () => false, abrirPantalla() {}, controlVideo: control as never });
  const accion = bar.cerca(0, 0)[0]!;
  for (let i = 0; i < 20; i++) accion.local(); // each call ends in the same refresh the 300 ms timer runs
  assert.ok(veces(panel, "hidden") <= 1, `the panel's hidden was written ${veces(panel, "hidden")} times`);
  const ocultos = creados.filter((e) => e.tag === "button" || e.tag === "input");
  for (const e of ocultos) assert.ok(veces(e, "hidden") <= 1, `<${e.tag}> hidden written ${veces(e, "hidden")} times`);
  assert.equal(ocultos.filter((e) => e.hidden).length, 2, "mute and volume are hidden when the video has no sound");
  hay = false; // far from the video: the panel hides once, then stays quiet
  for (let i = 0; i < 20; i++) accion.local();
  assert.ok(veces(panel, "hidden") <= 2, `the panel's hidden was written ${veces(panel, "hidden")} times`);
});

test("counters: repainting the panel 20 times writes nothing the second time on", () => {
  const creados: Contando[] = [];
  const body = ponerDocumento(creados);
  const lista: Contador[] = [];
  let avisar: (q: string) => void = () => {};
  montarContadores({
    contadores: { lista: () => lista, arranca: () => ({ ok: true }), para: () => ({ ok: true }), suma: () => ({ ok: true }), reinicia: () => ({ ok: true }), alCambiar: (fn) => { avisar = fn as (q: string) => void; return () => {}; } },
    yo: () => ({ x: 0, z: 0 }),
  });
  const panel = body.children[0]!;
  const toques = () => creados.reduce((s, e) => s + Object.values(e.escrituras).reduce((a, b) => a + b, 0), 0);
  for (let i = 0; i < 20; i++) avisar("lista"); // no counters: the panel is hidden, and stays so
  assert.equal(veces(panel, "hidden"), 1, "one write at birth, none afterwards");
  lista.push({ id: "c", nombre: "Sala", tipo: "cuenta_atras", x: 0, y: 0, z: 0, radio: 5, valor: 12, inicio: 12, tope: 0, marcha: true, donde: "panel", evento: "", manda: "todos", variante: "ninguna" } as unknown as Contador);
  avisar("lista"); // the first paint builds the row
  const antes = toques(), hiddenAntes = veces(panel, "hidden");
  for (let i = 0; i < 20; i++) avisar("lista"); // the same counter, the same value: nothing to write
  assert.equal(toques(), antes, "a repaint with nothing new wrote to the page");
  assert.equal(hiddenAntes, 2, "shown once when the first counter arrived");
});

// The builder's panels are not built in a fake DOM here (they need a whole page): the writes that the refresh path must not repeat
// are checked in the source instead, so a raw `x.hidden = …` or an unguarded text write cannot come back unseen.
const fuente = (f: string) => readFileSync(new URL(`../apps/plaza/${f}`, import.meta.url), "utf8");
const crudas = (f: string, nombres: string[]) => fuente(f).split("\n").map((l, i) => ({ l, n: i + 1 }))
  .filter(({ l }) => new RegExp(`\\b(${nombres.join("|")})\\.hidden\\s*=(?!=)\\s*(?![\\s]|true\\b|false\\b)`).test(l));

test("refresh paths write `hidden` through ocultar(), never with a bare assignment", () => {
  const por: Record<string, string[]> = {
    "misiones.ts": ["linea", "o\\.linea"],
    "video-mandos.ts": ["silencio", "volumen", "o\\.panel"],
    "contadores.ts": ["panel"],
    "constructor-video.ts": ["soltar", "caja", "zonaReglas", "canal"],
    "constructor.ts": ["avisoLib", "lSolido", "lVisible", "lTrepable", "lVolumen", "lAlcance", "lGrupo", "lRadio", "lEnlace"],
    "ficha-mundo.ts": ["raiz"],
  };
  for (const [f, nombres] of Object.entries(por)) {
    const sueltas = crudas(f, nombres).filter(({ l }) => !(f === "misiones.ts" && /o\.panel\.hidden/.test(l)) && !(f === "constructor.ts" && /panel\.hidden = !si/.test(l)));
    assert.deepEqual(sueltas, [], `${f}: a bare hidden write that a timer may repeat — use ocultar() from dom.ts`);
  }
});

test("the form's hint, its limit and the class of the card sheet are written only on a change", () => {
  const ficha = fuente("ficha-mundo.ts");
  assert.ok(ficha.includes("if (pistaAforo.textContent !== pista)"), "ficha-mundo: the hint text is rewritten every second");
  assert.ok(ficha.includes("if (aforo.max !== String(a.capacidad))"), "ficha-mundo: the max attribute is rewritten every second");
  const hoja = fuente("constructor-ficha.ts");
  assert.ok(hoja.includes('classList.toggle("ficha-hoja", ver)'), "constructor-ficha: the sheet class must be set with toggle(name, force)");
  assert.ok(!/classList\.(add|remove)\("ficha-hoja"\)/.test(hoja), "constructor-ficha: add/remove rewrite the class attribute even when nothing changes");
});

test("the Book button keeps its focus after a mouse click, so closing the book gives it back", () => {
  const m = fuente("misiones.ts");
  const linea = m.split("\n").find((l) => l.includes("o.boton.addEventListener(\"click\""))!;
  assert.ok(linea, "the Book button's click handler");
  assert.ok(/e\.detail && tactil\) o\.boton\.blur\(\)/.test(linea), "blur only on a touch screen: on a desktop it drops the place to come back to");
});
