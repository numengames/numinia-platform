// A08-M8: the voice subtitles show what an AI says (its written line), once for the screen reader, as text; people's voices
// stay «speaking · no captions», and the setting says so. The real façade and column on a tiny fake DOM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import { AJUSTES_MOTOR } from "../packages/client/src/ajustes-motor.ts";

class El {
  id = ""; className = ""; hidden = false; html = ""; txt = ""; hijos: El[] = []; padre: El | null = null; attrs = new Map<string, string>(); visible = true;
  style = { setProperty() {}, getPropertyValue: () => "", display: "", transform: "" };
  classList = {
    contains: (c: string) => this.className.split(" ").includes(c),
    add: (c: string) => { if (!this.classList.contains(c)) this.className += ` ${c}`; },
    remove: (c: string) => { this.className = this.className.split(" ").filter((x) => x !== c).join(" "); },
    toggle: (c: string, si: boolean) => { if (si) this.classList.add(c); else this.classList.remove(c); },
  };
  set textContent(t: string) { this.txt = t; this.hijos = []; }
  get textContent(): string { return this.txt; }
  set innerHTML(h: string) { this.html = h; }
  get firstChild() { return null; }
  get firstElementChild() { return this.hijos[0] ?? null; }
  get childElementCount() { return this.hijos.length; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  appendChild(h: El) { h.remove(); h.padre = this; this.hijos.push(h); return h; }
  append(...h: El[]) { for (const x of h) this.appendChild(x); }
  remove() { if (this.padre) this.padre.hijos = this.padre.hijos.filter((x) => x !== this); this.padre = null; }
  getClientRects() { return this.visible ? [1] : []; }
  getBoundingClientRect() { return { left: 0, right: 0, top: 0, width: 0, height: 0 }; }
  todos(): El[] { return [this, ...this.hijos.flatMap((h) => h.todos())]; }
}
const body = new El(), head = new El(), chat = new El();
chat.visible = false;
const g = globalThis as unknown as Record<string, unknown>;
g.document = { head, body, hidden: false, createElement: () => new El(), getElementById: (id: string) => (id === "chat-lista" ? chat : body.todos().find((e) => e.id === id) ?? null) };
g.matchMedia = () => ({ matches: false });
let tic = () => {};
g.setInterval = (f: () => void) => { tic = f; return 0; };
const { montarSubtitulosPuerta, VIDA_FRASE_MS } = await import("../apps/plaza/subtitulos-puerta.ts");
const { montarVozIA } = await import("../apps/plaza/voz-ia.ts");

const cargado = () => new Promise((r) => setTimeout(r, 50));
const sub = montarSubtitulosPuerta({ activo: () => true, nombre: (q) => (q === 7 ? "Guía" : "Ana"), relativa: () => null, campoH: () => 90 });
const lector = () => body.todos().find((e) => e.id === "subtitulos-lector")!.hijos;
const cajas = () => (tic(), body).todos().filter((e) => e.classList.contains("sub-texto"));

test("an AI's spoken line reaches the reader with name and text, once; a person's voice only says who speaks", async () => {
  fijarIdioma("es");
  sub.linea(7, "<img src=x> hola");
  sub.sintetizada(7); // the page's own voice: a single call, before the module is there
  await cargado();
  sub.hablando(7, false); sub.hablando(7, false); // voice frames
  assert.deepEqual(lector().map((p) => p.textContent), ["Guía: <img src=x> hola"]);
  assert.equal(lector()[0].getAttribute("aria-hidden"), null);
  assert.equal(cajas()[0].textContent, "<img src=x> hola", "painted as text");
  assert.ok(body.todos().every((e) => !e.html.includes("<img")), "never as markup");
  sub.olvidar(7); sub.hablando(7, false); // the box comes back without the forgotten line
  assert.deepEqual(lector().slice(1).map((p) => p.textContent), ["Guía: habla."]);
  sub.hablando(8, false);
  assert.equal(lector()[2].textContent, "Ana: habla.");
  assert.match(cajas()[1].textContent, /sin subtítulos/);
});

test("when the chat log is on screen it has read the line: the reader entry is there but silent", () => {
  chat.visible = true;
  sub.linea(7, "segunda frase");
  sub.hablando(7, false); sub.hablando(7, false);
  const p = lector().filter((x) => x.textContent === "Guía: segunda frase");
  assert.equal(p.length, 1);
  assert.equal(p[0].getAttribute("aria-hidden"), "true");
});

test("the setting says people's voices are not transcribed, in both languages", () => {
  const a = AJUSTES_MOTOR.find((x) => x.id === "subtitulosVoz" && x.grupo === "accesibilidad")!;
  const d = a.describe as unknown as { en: string; es: string };
  assert.match(d.es, /voces de personas no se transcriben/);
  assert.match(d.en, /People's voices are not transcribed/);
});

const textos = () => cajas().map((e) => e.textContent);

test("a forgotten speaker's line is gone: whoever gets the same number shows and reads none of it", () => {
  sub.olvidar(7); sub.olvidar(8);
  sub.linea(3, "frase de antes"); sub.hablando(3, false); sub.hablando(3, false);
  assert.deepEqual(textos(), ["frase de antes"]);
  sub.olvidar(3);
  assert.deepEqual(textos(), []);
  const antes = lector().length;
  sub.hablando(3, false); sub.hablando(3, false); // the next one with that number
  assert.deepEqual(lector().slice(antes).map((p) => p.textContent), ["Ana: habla."]);
  assert.match(textos()[0], /sin subtítulos/);
  sub.olvidar(3);
});

test("a line forgotten before anybody heard it is gone too", () => {
  sub.linea(4, "nunca oída"); sub.olvidar(4); sub.hablando(4, false);
  assert.match(textos()[0], /sin subtítulos/);
  sub.olvidar(4);
});

test("an announced line expires", (t) => {
  let ahora = performance.now();
  t.mock.method(performance, "now", () => ahora);
  sub.linea(5, "caduca"); sub.hablando(5, false);
  assert.deepEqual(textos(), ["caduca"]);
  ahora += VIDA_FRASE_MS + 1; tic(); // the box leaves on its own; the voice comes back
  sub.hablando(5, false);
  assert.match(textos()[0], /sin subtítulos/);
  sub.olvidar(5);
});

test("leaving the world reaches the captions: the page forgets an AI whose public card goes", () => {
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.match(main, /iaPagina\.alCambiar\(\(q, ficha\) => \{ if \(!ficha\) subtitulos\.olvidar\(q\); \}\)/);
});

test("the page's voice does not speak the line of an AI that left while it waited", () => {
  let esIA = true, llega: (l: { tipo: "cerca"; quien: number; nombre: string; texto: string; tuyo: boolean }) => void = () => {}; const pendientes: (() => void)[] = [];
  const voz = montarVozIA({ chat: { alLlegar: (f) => { llega = f; } }, esIA: () => esIA, activa: () => true, distancia: () => 2, volumen: () => 1, oculta: () => false,
    vozOidaHace: () => null, yaLoDice: () => false, subtitulo: () => assert.fail("no caption"), avisar: () => {}, sintesis: { speak: () => assert.fail("not spoken"), cancel() {} },
    Habla: class {} as never, esperar: (f) => { pendientes.push(f); } });
  llega({ tipo: "cerca", quien: 9, nombre: "Guía", texto: "adiós", tuyo: false });
  assert.equal(pendientes.length, 1);
  esIA = false; pendientes[0]();
  assert.equal(voz.estado().omitidas["se-fue"], 1);
});
