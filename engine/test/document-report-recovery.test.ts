// A document or report chunk that is slow or fails to load: a pending open is dropped when its card goes away, a second
// press does not open it twice, and a failed report press is said to the player, who can press again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

class Fake {
  id = ""; className = ""; hidden = false; textContent = ""; innerHTML = ""; title = ""; type = ""; disabled = false; isConnected = false; scrollTop = 0;
  style: Record<string, string> = {}; dataset: Record<string, string> = {}; attrs: Record<string, string> = {}; children: Fake[] = [];
  listeners: Record<string, (e: unknown) => void> = {};
  classList = { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false };
  append(...c: unknown[]): void { for (const x of c) if (x instanceof Fake) this.children.push(x); }
  appendChild(c: Fake): Fake { this.append(c); return c; }
  replaceChildren(...c: Fake[]): void { this.children = []; this.append(...c); }
  setAttribute(n: string, v: string): void { this.attrs[n] = v; }
  getAttribute(n: string): string | null { return this.attrs[n] ?? null; }
  addEventListener(t: string, f: (e: unknown) => void): void { this.listeners[t] = f; }
  contains(x: unknown): boolean { return x === this || this.children.some((c) => c.contains(x)); }
  querySelector(): null { return null; }
  focus(): void {}
  find(ok: (x: Fake) => boolean): Fake | undefined { return ok(this) ? this : this.children.map((c) => c.find(ok)).find(Boolean); }
}
const doc = {
  activeElement: null, body: new Fake(), head: new Fake(), documentElement: new Fake(), defaultView: null,
  createElement: (): Fake => new Fake(), createElementNS: (): Fake => new Fake(), createTextNode: (): Fake => new Fake(),
  getElementById: (): null => null, addEventListener: () => {},
};
Object.assign(globalThis, { document: doc, HTMLElement: Fake, addEventListener: () => {} });

const { montarEspejo } = await import("../apps/plaza/espejo.ts");
const { crearRegistro } = await import("../apps/plaza/informe-episodios.ts");
const { crearInforme } = await import("../apps/plaza/informe.ts");

const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

/** Each press imports a fresh stub of the viewer, held until the test releases or fails it. */
type Gate = { ok(): void; fail(): void };
const gates: Gate[] = [], opened: string[] = [];
Object.assign(globalThis, { __opened: opened });
let serial = 0;
const viewer = registerHooks({ resolve(specifier, context, next) {
  if (specifier !== "./documento.ts") return next(specifier, context);
  const n = serial++;
  const held = new Promise<void>((ok, fail) => { gates[n] = { ok, fail: () => fail(new Error("offline")) }; });
  held.catch(() => {});
  (globalThis as Record<string, unknown>)[`__gate${n}`] = held;
  return { url: `data:text/javascript,await globalThis.__gate${n}; export const abrirVisor = (o) => { globalThis.__opened.push(o.url); return { cerrar(){}, estaAbierto: () => true }; };//${n}`, shortCircuit: true };
} });

function card() {
  const state = { ficha: { objeto: "a" }, pedido: null, resultado: null, funcion: null, rechazo: "" };
  let heard: (que: string) => void = () => {};
  const page = montarEspejo({ espejo: {
    estado: state, cosa: (id: string) => ({ titulo: id, tipo: "documento", url: `https://docs.invalid/${id}`, estado: "activo", acciones: [] }), cerrarFicha: () => {},
    alCambiar: (f: (que: string) => void) => { heard = f; return () => {}; }, vista: () => null,
  } as never });
  const box = page.caja as unknown as Fake;
  return {
    page, box,
    press: () => box.find((x) => x.dataset.verbo === "documento.abrir")!.listeners.click!({}),
    show: (id: string) => { state.ficha = { objeto: id }; heard("ficha"); },
    said: () => box.find((x) => x.className === "dicho")!.textContent,
  };
}

test("closing the card drops the pending document: nothing opens later", async () => {
  const c = card(); opened.length = 0; const n = serial;
  c.press(); c.page.ocultar(); gates[n]!.ok(); await settle();
  assert.deepEqual(opened, []);
});

test("another card drops the pending document and stays open, without the old failure message", async () => {
  const c = card(); opened.length = 0; let n = serial;
  c.press(); c.show("b"); gates[n]!.ok(); await settle();
  assert.deepEqual([opened, c.page.estaAbierta()], [[], true]);
  n = serial; c.press(); c.show("c"); gates[n]!.fail(); await settle();
  assert.equal(c.said(), "");
});

test("pressing twice while it loads opens one viewer", async () => {
  const c = card(); opened.length = 0; const n = serial;
  c.press(); c.press();
  for (const g of gates.slice(n)) g.ok();
  await settle();
  assert.deepEqual(opened, ["https://docs.invalid/a"]);
});

test("a failed viewer download is said and the next press opens", async () => {
  const c = card(); opened.length = 0; let n = serial;
  c.press(); gates[n]!.fail(); await settle();
  assert.match(c.said(), /could not be loaded|No se pudo cargar/);
  n = serial; c.press(); gates[n]!.ok(); await settle();
  assert.deepEqual(opened, ["https://docs.invalid/a"]);
  viewer.deregister();
});

const book = { libro: () => [], catalogo: () => [], dialogo: () => null, elegir: () => ({ ok: true }), alPrueba: () => {}, alCambiar: () => {}, abandonar: () => ({ ok: true }) };

for (const [chunk, what, press] of [
  ["./informe-jugador.ts", "view", (say: (t: string) => void) => crearRegistro(book, say).ver()],
  ["./informe-html.ts", "download", (say: (t: string) => void) => crearRegistro(book, say).descargar()],
  ["./informe-episodios.ts", "tracker", (say: (t: string) => void) => crearInforme(book, say).descargar()],
] as const) {
  test(`report ${what}: a failed download is said once per press and asked for again`, async () => {
    const said: string[] = []; let asked = 0;
    const hooks = registerHooks({ resolve(specifier, context, next) {
      if (specifier !== chunk) return next(specifier, context);
      asked++; throw new Error("offline");
    } });
    const warn = console.warn; console.warn = () => {};
    try {
      press((t) => said.push(t)); await settle();
      assert.deepEqual([asked, said.length], [1, 1]);
      assert.match(said[0]!, /could not be loaded|No se pudo cargar/);
      press((t) => said.push(t)); await settle();
      assert.deepEqual([asked, said.length], [2, 2]);
    } finally { console.warn = warn; hooks.deregister(); }
  });
}
