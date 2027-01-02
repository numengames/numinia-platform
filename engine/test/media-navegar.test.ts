// The pixels-only alternative of the browsing controls (apps/plaza/pantalla-mando.ts), with a minimal fake DOM: when it is
// offered, why not otherwise, that it never captures or orders anything by itself, and what the limits say.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarMando, type Pixeles, type WebMando } from "../apps/plaza/pantalla-mando.ts";

class Nodo {
  tag: string; id = ""; type = ""; className = ""; textContent = ""; value = ""; htmlFor = ""; autocomplete = "";
  hidden = false; disabled = false; noValidate = false; tabIndex = 0;
  parentElement: Nodo | null = null; hijos: Nodo[] = []; oyentes = new Map<string, (e: unknown) => void>();
  constructor(tag: string) { this.tag = tag; }
  append(...h: Nodo[]) { for (const n of h) { n.parentElement = this; this.hijos.push(n); } }
  replaceChildren(...h: Nodo[]) { this.hijos = []; this.append(...h); }
  addEventListener(que: string, f: (e: unknown) => void) { this.oyentes.set(que, f); }
  contains(n: Nodo): boolean { return n === this || this.hijos.some((h) => h.contains(n)); }
  focus() { (globalThis as unknown as { document: { activeElement: Nodo } }).document.activeElement = this; }
  todos(): Nodo[] { return [this, ...this.hijos.flatMap((h) => h.todos())]; }
}
(globalThis as unknown as { document: unknown }).document = { createElement: (t: string) => new Nodo(t), activeElement: null };

const BOTON = "Show a tab as pixels only";

function montar() {
  const ordenes: string[] = [], idas: string[] = [], textos: (() => void)[] = [];
  const orden = (que: string) => () => { ordenes.push(que); return { ok: true } as const; };
  const web: WebMando = {
    estado: { puede: false, mias: [], ultimoRechazo: "" },
    control: () => ({ compartida: false, url: "", serie: 0, operador: -1, nombre: "", mando: "no" }),
    compartir: orden("compartir"), tomar: orden("tomar"), ceder: orden("ceder"), navegar: orden("navegar"),
  };
  const m = montarMando(textos, web, () => [], (t) => t, () => {}, (d) => idas.push(d));
  for (const f of textos) f();
  const todos = () => (m.parte as unknown as Nodo).todos();
  const boton = () => todos().find((n) => n.textContent === BOTON)!;
  const visible = (n: Nodo) => { for (let e: Nodo | null = n; e; e = e.parentElement) if (e.hidden) return false; return true; };
  const pintar = (p: Partial<Pixeles> = {}) => m.pintar({ id: "w1", url: "https://a.org/" }, { captura: true, permitido: true, emitiendo: false, destino: "video", ...p });
  const leido = () => todos().filter(visible).map((n) => n.textContent).join("\n");
  return { ordenes, idas, pintar, leido, boton, ofrece: () => visible(boton()), pulsar: () => boton().oyentes.get("click")!({}) };
}

test("the alternative is offered to whoever may capture and show, and only asks the panel for a tab or the list", () => {
  const g = montar();
  g.pintar();
  assert.equal(g.ofrece(), true);
  assert.equal(g.boton().type, "button");
  g.pulsar();
  g.pintar({ destino: "elegir" });
  assert.match(g.leido(), /choose one in the list/);
  g.pulsar();
  assert.deepEqual(g.idas, ["video", "elegir"]);
  assert.deepEqual(g.ordenes, []); // no order to the server: the address and the operator stay as they were
});

test("when it cannot be done it says why and offers nothing", () => {
  const g = montar();
  for (const [p, porque] of [
    [{ captura: false }, /cannot capture a tab/],
    [{ permitido: false }, /may not share/],
    [{ emitiendo: true }, /already sharing/],
    [{ destino: "ventana" }, /only you would see it/],
  ] as const) {
    g.pintar(p);
    assert.equal(g.ofrece(), false);
    assert.match(g.leido(), porque);
  }
});

test("a focused button that goes away does not leave the keyboard on the page", () => {
  const g = montar();
  g.pintar();
  g.boton().focus();
  g.pintar({ emitiendo: true });
  assert.equal((document.activeElement as unknown as Nodo).textContent, "Browsing:");
});

test("the text tells the three ways apart, warns about private content and names PC, phone and headset", () => {
  const g = montar();
  g.pintar();
  for (const t of [/Individual browsing/, /Synchronised link/, /Shared tab/, /sound and address are not sent and nobody can control it/, /close private data first/, /cannot confirm it is a tab/, /Computer:/, /Phone or tablet:/, /VR headset:.*not shown there/]) assert.match(g.leido(), t);
});
