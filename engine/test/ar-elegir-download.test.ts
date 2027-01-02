// The AR chooser when the code of the linked darts cannot be downloaded: it says so, offers a retry, and can always be left.
import { test } from "node:test";
import assert from "node:assert/strict";

class Fake {
  id = ""; className = ""; hidden = false; textContent = ""; type = ""; isConnected = false;
  style: Record<string, string> = {}; dataset: Record<string, string> = {}; attrs: Record<string, string> = {}; children: Fake[] = [];
  listeners: Record<string, (e: unknown) => void> = {};
  parent: Fake | null = null;
  append(...c: (Fake | string)[]): void { for (const x of c) if (x instanceof Fake) { x.parent = this; x.isConnected = true; this.children.push(x); } }
  replaceChildren(...c: Fake[]): void { this.children = []; this.append(...c); }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); this.isConnected = false; }
  setAttribute(n: string, v: string): void { this.attrs[n] = v; }
  hasAttribute(n: string): boolean { return n in this.attrs; }
  removeAttribute(n: string): void { delete this.attrs[n]; }
  addEventListener(t: string, f: (e: unknown) => void): void { this.listeners[t] = f; }
  contains(x: unknown): boolean { return x === this || this.children.some((c) => c.contains(x)); }
  querySelector(): null { return null; }
  focus(): void { doc.activeElement = this; }
  find(id: string): Fake | null { if (this.id === id) return this; for (const c of this.children) { const f = c.find(id); if (f) return f; } return null; }
  press(): void { this.listeners.click?.({ target: this }); }
}
const doc = {
  activeElement: null as Fake | null, body: new Fake(), head: new Fake(), documentElement: new Fake(),
  createElement: (): Fake => new Fake(), getElementById: (): null => null, addEventListener: () => {},
};
Object.assign(globalThis, { document: doc, HTMLElement: Fake, addEventListener: () => {} });

const { crearElegirAR } = await import("../apps/plaza/ar-elegir.ts");

const link = { servidor: "wss://example.invalid/ws", diana: "d", nombre: "N" };
const settle = (): Promise<void> => new Promise((ok) => setImmediate(ok));
const working = () => ({ vista: () => ({ estado: "listo", motivo: "" }), estado: () => "listo", alCambiar: () => () => {}, conectar: async () => "listo", cerrar: async () => {} });

function open(load: () => Promise<unknown>, exhausted: () => boolean = () => false) {
  let miniature = 0;
  const chooser = crearElegirAR({
    enlace: { vigente: () => ({ enlace: link }), enlace: load as never, agotado: exhausted } as never,
    view: { ar: { state: "off", jugando: false, exit: async () => {} } },
    condiciones: (() => null) as never, alMiniatura: () => { miniature++; }, falloAR: () => "", movil: () => false, decir: () => {},
  });
  const button = (id: string): Fake => (chooser.raiz() as unknown as Fake).find(id)!;
  return { chooser, button, miniature: () => miniature };
}

test("a failed download is said, offers a retry, and the retry connects", async () => {
  let calls = 0;
  const p = open(async () => { if (++calls === 1) throw new TypeError("Failed to fetch dynamically imported module"); return working(); });
  await p.chooser.abrir();
  assert.equal((p.chooser.raiz() as unknown as Fake).dataset.estado, "error");
  assert.equal(p.button("ar-elegir-reintentar").hidden, false);
  p.button("ar-elegir-reintentar").press();
  await settle();
  assert.equal(calls, 2);
  assert.equal((p.chooser.raiz() as unknown as Fake).dataset.estado, "listo");
  assert.equal(p.button("ar-elegir-reintentar").hidden, true);
  p.chooser.cerrar();
});

test("with no attempts left the retry goes away and the miniature is still reachable", async () => {
  const p = open(async () => { throw new TypeError("offline"); }, () => true);
  await p.chooser.abrir();
  assert.equal(p.button("ar-elegir-reintentar").hidden, true);
  assert.equal(p.button("ar-elegir-dardos").dataset.accion, "nada");
  assert.equal(doc.activeElement, p.button("ar-elegir-mesa"));
  p.button("ar-elegir-mesa").press();
  assert.deepEqual([p.miniature(), p.chooser.abierto()], [1, false]);
});

test("cancelling while a retry downloads leaves nothing behind when it arrives late", async () => {
  let calls = 0, arrive: (v: unknown) => void = () => {}, connected = 0;
  const p = open(() => (++calls === 1 ? Promise.reject(new TypeError("offline")) : new Promise((ok) => { arrive = ok; })));
  await p.chooser.abrir();
  p.button("ar-elegir-reintentar").press();
  p.button("ar-elegir-cancelar").press();
  arrive({ ...working(), conectar: async () => { connected++; return "listo"; } });
  await settle();
  assert.deepEqual([p.chooser.abierto(), connected], [false, 0]);
});
