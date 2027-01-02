// The lock keypad from a physical keyboard: what each key does, and the page half (focus in, keys kept, focus back).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ordenDeTecla, siguienteBoton } from "../apps/plaza/cerradura-logica.ts";

test("digits, delete, Enter and Tab each have their order; Escape is left to capas.ts", () => {
  for (const d of "0123456789") assert.deepEqual(ordenDeTecla({ key: d }, false), { hacer: "cifra", cifra: d });
  assert.deepEqual(ordenDeTecla({ key: "Backspace" }, false), { hacer: "borrar" });
  assert.deepEqual(ordenDeTecla({ key: "Delete" }, false), { hacer: "borrar" });
  assert.deepEqual(ordenDeTecla({ key: "Enter" }, false), { hacer: "abrir" });
  assert.equal(ordenDeTecla({ key: "Escape" }, false), null);
  assert.deepEqual(ordenDeTecla({ key: "Tab" }, false), { hacer: "avanzar" });
  assert.deepEqual(ordenDeTecla({ key: "Tab", shiftKey: true }, false), { hacer: "retroceder" });
});

test("Enter after walking with Tab, Space, letters and browser shortcuts are left to the browser", () => {
  assert.equal(ordenDeTecla({ key: "Enter" }, true), null);
  for (const key of [" ", "w", "e"]) assert.equal(ordenDeTecla({ key }, false), null);
  for (const m of ["ctrlKey", "metaKey", "altKey"]) assert.equal(ordenDeTecla({ key: "1", [m]: true }, false), null);
});

test("Tab goes round the buttons and never leaves them", () => {
  assert.equal(siguienteBoton(-1, 13, false), 0);
  assert.equal(siguienteBoton(-1, 13, true), 12);
  assert.equal(siguienteBoton(12, 13, false), 0);
  assert.equal(siguienteBoton(0, 13, true), 12);
});

type Ev = { key: string; repeat?: boolean; parado?: boolean; anulado?: boolean; preventDefault(): void; stopPropagation(): void };
import { Nodo } from "./util/dom-falso.ts";
class Fake extends Nodo {
  style: Record<string, string> = {};
  keydown?: (e: Ev) => void;
  override addEventListener(t: string, f: Parameters<Nodo["addEventListener"]>[1]) {
    if (t === "keydown") this.keydown = f as unknown as (e: Ev) => void;
    else super.addEventListener(t, f);
  }
  contains(x: Nodo | null): boolean { return !!x && (x === this || this.contains(x.parentNode)); }
  override focus() { doc.activeElement = this; }
}
const doc = { activeElement: null as Fake | null, createElement: (tag: string) => new Fake(tag), body: new Fake("body") };
(globalThis as Record<string, unknown>).document = doc;
const ventana: Record<string, ((e: unknown) => void)[]> = {};
(globalThis as Record<string, unknown>).addEventListener = (t: string, f: (e: unknown) => void) => { (ventana[t] ??= []).push(f); };
const { montarCerradura } = await import("../apps/plaza/cerradura.ts");
const { montarCapas } = await import("../apps/plaza/capas.ts");
(globalThis as Record<string, unknown>).location = { search: "" }; // set after the imports: the device profile stays «no page»
montarCapas();

test("opening focuses the first digit, typed keys press the buttons and stay in the dialog, closing gives the focus back", () => {
  const intentos: string[] = [];
  const lock = { id: "puerta", metodo: "codigo" as const, abierta: false, nombre: "Puerta", x: 0, y: 0, z: 0 };
  const pagina = montarCerradura({ cerradura: { cerraduras: () => [lock], alCambiar: () => () => {}, estado: { ultimoRechazo: "" }, abrir: (_id, codigo) => { intentos.push(codigo ?? ""); return { ok: true }; } } });
  const antes = new Fake("button"); antes.focus();
  const capa = doc.body.children.at(-1) as Fake;
  assert.equal(capa.querySelector(".marco-casa")?.dataset.marco, "suelta");
  assert.deepEqual(capa.querySelector(".lb-botonera")?.children.slice(0, 10).map(k => k.textContent), [..."1234567890"]);
  const pulsar = (key: string, repeat = false): Ev => {
    const e: Ev = { key, repeat, preventDefault: () => { e.anulado = true; }, stopPropagation: () => { e.parado = true; } };
    capa.keydown!(e);
    return e;
  };

  pagina.abrirTeclado("puerta");
  assert.equal(doc.activeElement?.textContent, "1");
  for (const k of ["4", "2", "9", "Backspace", "7"]) assert.equal(pulsar(k).anulado, true);
  pulsar("7", true); // a held key writes once
  assert.equal(pulsar("w").parado, true, "walking keys do not reach the world");
  pulsar("Enter");
  assert.deepEqual(intentos, ["427"]);

  pulsar("Tab");
  assert.equal(doc.activeElement?.textContent, "2");
  assert.equal(pulsar("Enter").anulado, undefined, "after Tab, Enter presses the focused button");

  // Escape reaches the window first (capture phase), where the one owner of the key closes the top layer
  for (const f of ventana.keydown ?? []) f({ key: "Escape", target: doc.activeElement, preventDefault() {}, stopImmediatePropagation() {} });
  assert.equal(capa.style.display, "none");
  assert.equal(doc.activeElement, antes);
});
