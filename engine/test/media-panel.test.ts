// The panel's browsing controls (apps/plaza/pantalla-mando.ts) against the real server and client, with a minimal fake DOM:
// what each button sends, what is offered to whom, and that resizing never moves an address.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { crearWeb } from "../features/web/server.ts";
import { crearCliente } from "../features/web/client.ts";
import { pedidoWeb } from "../apps/plaza/pantalla-medidas.ts";
import { montarMando } from "../apps/plaza/pantalla-mando.ts";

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

/** Two pages of the same world; `dirige[n]` = may the n-th person direct. */
function mundo(dirige: boolean[]) {
  const dirigen = new Set<number>();
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearWeb({ dominios: ["a.org", "b.org"] })], puede: (_w, accion, e) => accion === "dirigir" && dirigen.has(e) });
  const paginas = dirige.map((_, i) => {
    const t = inst.join(i), c = crearCliente();
    const s = new ClientSession(t, { features: [c.part as ClientPart] });
    return { t, s, web: c.web };
  });
  const pump = () => { for (let i = 0; i < 12; i++) { for (const p of paginas) p.t.flush(); inst.tick(); for (const p of paginas) p.t.flush(); } };
  pump(); // each page learns its connection number
  paginas.forEach((p, i) => { if (dirige[i]) dirigen.add(p.s.entity); });
  pump();
  return { paginas, pump, disconnect: (id: number) => inst.disconnect(id) };
}

function mando(web: ReturnType<typeof mundo>["paginas"][number]["web"], otros: () => { id: number; nombre: string }[] = () => []) {
  const dicho: string[] = [], textos: (() => void)[] = [];
  const m = montarMando(textos, web, otros, (t) => t.trim(), (t) => dicho.push(t));
  for (const f of textos) f();
  web.alCambiar((q) => m.alCambiar(q));
  const todos = () => (m.parte as unknown as Nodo).todos();
  const boton = (t: string) => todos().find((n) => n.tag === "button" && n.textContent === t)!;
  const visible = (n: Nodo) => { for (let e: Nodo | null = n; e; e = e.parentElement) if (e.hidden) return false; return true; };
  const pintar = () => { const p = web.pantallas()[0]; m.pintar(p ? { id: p.id, url: p.url } : null); };
  return { dicho, todos, pintar, ofrece: (t: string) => visible(boton(t)), pulsar: (t: string) => boton(t).oyentes.get("click")!({}) };
}

const SHARE = "Share the browsing", TAKE = "Take or recover control", BACK = "Return to individual mode", GIVE = "Hand over", OPEN = "Open for everybody";

test("share, navigate, hand over and recover from the panel; resizing keeps both addresses", () => {
  const w = mundo([true, true]), [a, b] = w.paginas;
  a.web.poner({ url: "https://a.org/", titulo: "A", x: 0, z: 0 });
  w.pump();
  const uno = mando(a.web, () => [{ id: b.s.entity, nombre: "B" }]), dos = mando(b.web);
  uno.pintar();
  assert.equal(uno.ofrece(OPEN), false);
  uno.pulsar(SHARE); w.pump(); uno.pintar(); dos.pintar();
  assert.equal(uno.dicho.at(-1), "Done.");
  assert.equal(uno.ofrece(OPEN), true);
  assert.equal(dos.ofrece(OPEN), false);

  uno.todos().find((n) => n.tag === "input")!.value = "https://b.org/x";
  uno.todos().find((n) => n.tag === "form")!.oyentes.get("submit")!({ preventDefault() {} });
  w.pump();
  assert.equal(uno.dicho.at(-1), "Done.");
  assert.equal(b.web.pantallas()[0].url, "https://b.org/x");

  a.web.poner(pedidoWeb(a.web.pantallas()[0], { ancho: 4 }));
  w.pump();
  const p = b.web.pantallas()[0];
  assert.deepEqual([p.ancho, p.propia, p.url], [4, "https://a.org/", "https://b.org/x"]);

  uno.pintar();
  uno.pulsar(GIVE); w.pump(); uno.pintar(); dos.pintar();
  assert.equal(b.web.control(p.id).mando, "mio");
  assert.equal(uno.ofrece(TAKE), true);
  uno.pulsar(TAKE); w.pump(); uno.pintar();
  assert.equal(a.web.control(p.id).mando, "mio");
  uno.pulsar(BACK); w.pump(); uno.pintar();
  assert.equal(a.web.pantallas()[0].url, "https://a.org/");
  assert.equal(uno.ofrece(SHARE), true);
});

test("After an operator disconnects only an eligible viewer can recover control from the panel", () => {
  const w = mundo([true, true, false]), [a, b, guest] = w.paginas;
  a.web.poner({ url: "https://a.org/", titulo: "A", x: 0, z: 0 }); w.pump();
  const id = a.web.pantallas()[0].id;
  a.web.compartir(id); w.pump(); a.web.navegar(id, "https://b.org/shared"); w.pump();
  const viewer = mando(b.web), visitor = mando(guest.web);
  viewer.pintar(); assert.equal(viewer.ofrece(TAKE), false);
  w.disconnect(a.s.entity); w.pump(); viewer.pintar(); visitor.pintar();
  assert.equal(viewer.ofrece(TAKE), true); assert.equal(visitor.ofrece(TAKE), false);
  viewer.pulsar(TAKE); w.pump(); viewer.pintar();
  assert.equal(viewer.ofrece(OPEN), true);
  assert.equal(guest.web.control(id).operador, b.s.entity);
  assert.equal(guest.web.pantallas()[0].url, "https://b.org/shared");
});

test("whoever may not edit is offered nothing, and a refusal of the server is said", () => {
  const w = mundo([true, false]), [a, b] = w.paginas;
  a.web.poner({ url: "https://a.org/", titulo: "A", x: 0, z: 0 });
  w.pump();
  const g = mando(b.web);
  g.pintar();
  for (const t of [SHARE, TAKE, BACK, GIVE, OPEN]) assert.equal(g.ofrece(t), false, t);
  g.pulsar(SHARE); w.pump(); // hidden, but the server is the one that decides
  assert.ok(b.web.estado.ultimoRechazo);
  assert.equal(g.dicho.at(-1), b.web.estado.ultimoRechazo);
  assert.equal(b.web.control(b.web.pantallas()[0].id).compartida, false);
});
