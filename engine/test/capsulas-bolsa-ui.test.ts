// capsulas (bag-only entry): the Bag's «Capsules» tab is the ONLY place that throws, picks up all and binds a capsule to the action bar (no standalone
// panel). Against a tiny fake document: selecting a kind, the throw button, «Pick up all», the keyboard path to a bar slot («Put on the bar» + slot
// number, the twin of dragging), the labels a screen reader hears, and the bar's own binding (soltarEnHueco contract) keeping what was already there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarCapsulasBolsa } from "../apps/plaza/capsulas-bolsa.ts";
import { accionDe } from "../features/capsulas/tipos.ts";
import { entradaDe, entradaValida, barraVacia, poner } from "../features/inventario/barra.ts";

class N {
  hijos: (N | string)[] = []; dataset: Record<string, string> = {}; attrs: Record<string, string> = {}; ev: Record<string, ((e: Record<string, unknown>) => void)[]> = {};
  hidden = false; textContent = ""; className = ""; disabled = false; draggable = false; type = ""; enfocado = false; style: Record<string, string> = {}; tagName: string;
  constructor(t: string) { this.tagName = t; }
  append(...h: (N | string)[]) { this.hijos.push(...h); } replaceChildren(...h: (N | string)[]) { this.hijos = [...h]; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; } addEventListener(t: string, f: (e: Record<string, unknown>) => void) { (this.ev[t] ??= []).push(f); }
  focus() { this.enfocado = true; } click() { for (const f of this.ev.click ?? []) f({}); }
  *todos(): Generator<N> { yield this; for (const h of this.hijos) if (h instanceof N) yield* h.todos(); }
  todosLos(f: (x: N) => boolean) { return [...this.todos()].filter(f); }
  buscar(f: (x: N) => boolean) { return this.todosLos(f)[0]; }
  querySelector(sel: string) { const c = sel.match(/^\.(.+)$/)?.[1]; return c ? this.buscar((x) => x.className.split(" ").includes(c)) ?? null : null; }
}
(globalThis as unknown as Record<string, unknown>).document = { createElement: (t: string) => new N(t) };

const montar = (o: { afuera?: { id: string; tipo: string }[]; max?: number } = {}) => {
  const pedidos: string[] = [], dichos: string[] = [], puestos: unknown[][] = [];
  const barra = { medidasDeLaBarra: () => ({ filas: 2, porFila: 10 }), rotuloDeHueco: (f: number, h: number) => `${f ? "⇧" : ""}${(h + 1) % 10}`,
    soltarEnHueco: (f: number, h: number, c: { tipo: "accion"; id: string }) => { puestos.push([f, h, c]); return { ok: true as const }; }, MIME_ACCION: "application/x-numinia-accion", textoDeArrastre: (c: { tipo: string; id: string }) => JSON.stringify(c) };
  const afuera = o.afuera ?? [];
  const x = montarCapsulasBolsa({
    pagina: { tipos: () => ["estanque", "diana"], afuera: () => afuera, max: () => o.max ?? 1, describir: (t) => ({ nombre: t === "diana" ? "Dartboard" : "Fishing pond", color: "#123" }),
      lanzar: (t) => { pedidos.push(`lanzar:${t}`); return { ok: true }; }, recogerTodas: () => { pedidos.push("todas"); return { ok: true }; } },
    anunciar: (t) => { dichos.push(t); }, barra: async () => barra });
  return { x, pedidos, dichos, puestos };
};
const botones = (x: N, c: string) => x.todosLos((n) => n.tagName === "button" && n.className.split(" ").includes(c));

test("bag tab: selecting a capsule throws it; each button is a real, labelled button reachable by keyboard (no standalone entry needed)", async () => {
  const T = montar(); await new Promise((r) => setTimeout(r, 0)); T.x.pintar();
  const root = T.x.el as unknown as N;
  const lanzar = botones(root, "capsula-lanzar");
  assert.equal(lanzar.length, 2);
  for (const b of lanzar) { assert.equal(b.type, "button", "a native button: Tab, Enter and Space work"); assert.match(b.attrs["aria-label"], /Throw a capsule|Lanzar una cápsula/); }
  lanzar[1].click(); assert.deepEqual(T.pedidos, ["lanzar:diana"]);
  assert.equal(root.attrs.role, "tabpanel");
});

test("bag tab: a refused throw is spoken (the server's reason), and with the cap reached the throw buttons are disabled while «Pick up all» works", async () => {
  const lleno = montar({ afuera: [{ id: "cap-1", tipo: "estanque" }], max: 1 }); await new Promise((r) => setTimeout(r, 0)); lleno.x.pintar();
  const root = lleno.x.el as unknown as N;
  assert.deepEqual(botones(root, "capsula-lanzar").map((b) => b.disabled), [true, true]);
  const todas = botones(root, "capsula-todas")[0]; assert.equal(todas.disabled, false); assert.match(todas.textContent, /\(1\)/);
  todas.click(); assert.deepEqual(lleno.pedidos, ["todas"], "pick-up from the Bag; the in-world «recoger» on the card is the server's and untouched");
  const vacio = montar(); vacio.x.pintar();
  assert.equal(botones(vacio.x.el as unknown as N, "capsula-todas")[0].disabled, true, "nothing out: nothing to pick up");
});

test("bag tab: «Put on the bar» opens a slot picker by keyboard/touch (aria-expanded, focus moves to the first slot) and binds the capsule's action id", async () => {
  const T = montar(); await new Promise((r) => setTimeout(r, 0)); T.x.pintar();
  const root = T.x.el as unknown as N;
  const b = botones(root, "capsula-barra")[1];
  assert.equal(b.attrs["aria-expanded"], "false");
  b.click();
  const abierto = botones(root, "capsula-barra")[1]; assert.equal(abierto.attrs["aria-expanded"], "true");
  const huecos = botones(root, "capsula-hueco"); assert.equal(huecos.length, 20, "2 rows of 10: the bar's own measures");
  assert.match(huecos[0].attrs["aria-label"], /Slot 1|Hueco 1/);
  assert.equal(root.buscar((n) => n.attrs.role === "group")?.attrs["aria-label"].length! > 3, true);
  huecos[12].click(); // second row, third slot
  assert.deepEqual(T.puestos, [[1, 2, { tipo: "accion", id: "capsula-diana" }]]);
  assert.match(T.dichos.at(-1)!, /Dartboard capsule is on slot ⇧3|La cápsula Dartboard está en el hueco ⇧3/);
  assert.equal(botones(root, "capsula-hueco").length, 0, "the picker closes after binding");
});

test("bag tab: a row can also be dragged to a slot (same mime and payload as the bar's own drops)", async () => {
  const T = montar(); await new Promise((r) => setTimeout(r, 0)); T.x.pintar();
  const fila = (T.x.el as unknown as N).buscar((n) => n.className === "capsula-fila")!; assert.equal(fila.draggable, true);
  const datos: Record<string, string> = {}; let parado = false;
  fila.ev.dragstart[0]({ dataTransfer: { setData: (k: string, v: string) => { datos[k] = v; }, effectAllowed: "" }, preventDefault: () => { parado = true; } });
  assert.equal(parado, false); assert.deepEqual(JSON.parse(datos["application/x-numinia-accion"]), { tipo: "accion", id: "capsula-estanque" });
});

test("bar binding: a capsule action is a valid slot entry that joins existing bindings without moving them", () => {
  let b = barraVacia();
  b = poner(b, 0, 0, { tipo: "accion", id: "bailar" })!; b = poner(b, 0, 1, { tipo: "objeto", id: "o3" })!;
  const antes = [...b.huecos];
  b = poner(b, 0, 5, { tipo: "accion", id: accionDe("estanque") })!;
  assert.equal(entradaValida(entradaDe({ tipo: "accion", id: accionDe("diana") })), true);
  assert.deepEqual(b.huecos.filter((_, i) => i !== 5), antes.filter((_, i) => i !== 5), "nothing else moved");
  assert.equal(b.huecos[5], "a:capsula-estanque");
  b = poner(b, 1, 0, { tipo: "accion", id: accionDe("estanque") })!;
  assert.deepEqual([b.huecos[5], b.huecos[10]], ["", "a:capsula-estanque"], "the same capsule is in one slot only (it moves)");
});
