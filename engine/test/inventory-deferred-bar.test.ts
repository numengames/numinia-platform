// The Bag's deferred downloads (action bar and Capsules tab): a failed one is said and can be asked for again, at most
// three times, and one that lands after the person gave up does nothing. No belongings are touched here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { boundedLoad } from "../apps/plaza/bounded-load.ts";

type N = Record<string, any>;
const turn = () => new Promise((r) => setTimeout(r, 20));
const g = globalThis as unknown as Record<string, any>;

// A DOM with just enough of the page for the Bag: a tree, bubbling events and one-class / one-attribute selectors.
const matches = (n: N, sel: string): boolean => {
  const m = /^(\w+)?((?:\.[\w-]+)*)(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(sel.split(" ").pop()!);
  if (!m) return false;
  const [, tag, classes, attr, value] = m;
  if (tag && n.tag !== tag) return false;
  if (classes && !classes.slice(1).split(".").every((c) => n.className.split(" ").includes(c))) return false;
  if (!attr) return true;
  const v = attr === "tabindex" ? n.tabIndex : attr.startsWith("data-") ? n.dataset[attr.slice(5)] : n.attrs[attr];
  return v !== undefined && (value === undefined || String(v) === value);
};
const node = (tag = ""): N => {
  const on: Record<string, ((e: any) => void)[]> = {};
  let text = "";
  const n: N = {
    tag, className: "", hidden: false, open: false, root: false, tabIndex: -1, parent: null as N | null, children: [] as N[],
    style: { setProperty() {}, removeProperty() {} }, dataset: {} as N, attrs: {} as N,
    get textContent() { return text; }, set textContent(v: string) { text = v; n.replaceChildren(); },
    get firstElementChild() { return n.children[0] ?? null; },
    get isConnected(): boolean { return n.root || !!n.parent?.isConnected; },
    classList: {
      add: (c: string) => { n.className += ` ${c}`; }, remove: (c: string) => { n.className = n.className.split(" ").filter((x: string) => x !== c).join(" "); },
      toggle: (c: string, f: boolean) => { n.classList.remove(c); if (f) n.classList.add(c); }, contains: (c: string) => n.className.split(" ").includes(c),
    },
    append(...c: N[]) { for (const x of c) { if (typeof x === "object") x.parent = n; n.children.push(x); } },
    appendChild(c: N) { n.append(c); return c; }, prepend(...c: N[]) { n.append(...c); },
    replaceChildren(...c: N[]) { for (const x of n.children) x.parent = null; n.children = []; n.append(...c); },
    replaceWith(x: N) { const p = n.parent!; p.children[p.children.indexOf(n)] = x; x.parent = p; n.parent = null; },
    remove() { if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = null; },
    setAttribute(k: string, v: string) { n.attrs[k] = v; }, getAttribute: (k: string) => n.attrs[k] ?? null, removeAttribute(k: string) { delete n.attrs[k]; },
    addEventListener(t: string, f: (e: any) => void) { (on[t] ??= []).push(f); }, removeEventListener() {},
    fire(t: string, e: N = {}) { const ev = { target: n, preventDefault() {}, stopPropagation() {}, ...e }; for (let x: N | null = n; x; x = x.parent) x.own(t, ev); },
    own(t: string, e: N) { for (const f of on[t] ?? []) f(e); },
    closest(sel: string) { for (let x: N | null = n; x; x = x.parent) if (matches(x, sel)) return x; return null; },
    querySelector(sel: string): N | null { for (const c of n.children) { if (typeof c !== "object") continue; if (matches(c, sel)) return c; const d = c.querySelector(sel); if (d) return d; } return null; },
    querySelectorAll: () => [], insertAdjacentHTML() {}, get childElementCount() { return 0; }, contains: () => false, focus() {}, setPointerCapture() {},
    show() { n.open = true; }, showModal() { n.open = true; }, close() { n.open = false; n.own("close", {}); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 500, right: 400, bottom: 500 }),
  };
  return n;
};
const body = node("body"); body.root = true;
const live = node("div"); // the live region of the announcements
let under: N | null = null; // what elementFromPoint finds
const store = new Map<string, string>();
Object.assign(g, {
  document: { createElement: node, createElementNS: (_: string, t: string) => node(t), body, documentElement: node("html"), head: node("head"), activeElement: null, getElementById: (id: string) => (id === "avisos" ? live : null), querySelector: () => null, querySelectorAll: () => [], elementFromPoint: () => under, addEventListener() {}, removeEventListener() {} },
  HTMLElement: class {},
  window: g, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
  MutationObserver: class { observe() {} disconnect() {} }, ResizeObserver: class { observe() {} disconnect() {} },
  getComputedStyle: () => ({ gridTemplateColumns: "1fr 1fr" }), requestAnimationFrame: () => 0, innerWidth: 1200, innerHeight: 800,
});

const all = (n: N, sel: string, out: N[] = []): N[] => { for (const c of n.children) if (typeof c === "object") { if (matches(c, sel)) out.push(c); all(c, sel, out); } return out; };

// ── the Capsules tab on its own ──
const { montarCapsulasBolsa } = await import("../apps/plaza/capsulas-bolsa.ts");
const bar = { medidasDeLaBarra: () => ({ filas: 1, porFila: 2 }), rotuloDeHueco: (_: number, h: number) => String(h + 1), soltarEnHueco: () => ({ ok: true as const }), MIME_ACCION: "x", textoDeArrastre: () => "y" };
const box = { tipos: () => ["k"], afuera: () => [], describir: () => ({ nombre: "Kind", color: "red" }), max: () => 2, lanzar: () => ({ ok: true as const }), recogerTodas: () => ({ ok: true as const }) };
function capsules(load: () => Promise<typeof bar>) {
  const loader = boundedLoad(load), told: string[] = [];
  const tab = montarCapsulasBolsa({ pagina: box as never, anunciar: (t) => told.push(t), barra: () => loader.get() });
  const host = tab.el as unknown as N; body.append(host); host.hidden = false; tab.pintar();
  return { tab, host, told, press: () => host.querySelector(".capsula-barra")!.fire("click"), slots: () => all(host, ".capsula-hueco").length };
}

test("capsules: a failed action bar download is asked for again by «Put on the bar»", async () => {
  let asked = 0;
  const c = capsules(async () => { if (++asked === 1) throw new Error("offline"); return bar; });
  await turn(); c.press(); await turn();
  assert.equal(asked, 2);
  assert.equal(c.slots(), 2, "the slot choice appears");
});

test("capsules: three attempts at most, each failed press is said", async () => {
  let asked = 0;
  const c = capsules(async () => { asked++; throw new Error("offline"); });
  await turn();
  for (let i = 0; i < 5; i++) { c.press(); await turn(); }
  assert.equal(asked, 3);
  assert.equal(c.told.length, 5);
  assert.equal(c.slots(), 0);
});

test("capsules: a choice cancelled while loading says nothing when the download ends", async () => {
  let asked = 0, fail: (e: Error) => void = () => {};
  const c = capsules(() => (++asked === 1 ? Promise.reject(new Error("offline")) : new Promise((_, r) => { fail = r; })));
  await turn(); c.press(); c.press(); fail(new Error("offline")); await turn();
  assert.deepEqual(c.told, []);
  c.press(); (c.tab as unknown as { cancelar?: () => void }).cancelar?.(); fail(new Error("offline")); await turn();
  assert.deepEqual(c.told, [], "nothing after the Bag closed");
});

// ── the Bag itself, with its two downloads controlled by hooks ──
let mode: "fail" | "ok" | "hang" = "ok", capsMode: "fail" | "ok" = "ok", version = 0, asked = 0, capsAsked = 0;
const assigned: unknown[] = [];
g.__assigned = assigned;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./barra-huecos.ts") {
      asked++;
      if (mode === "fail") throw new Error("offline");
      return { url: `stub:bar-${mode}-${version}`, format: "module", shortCircuit: true };
    }
    if (specifier === "./capsulas-bolsa.ts" && context.parentURL?.endsWith("/inventario.ts")) { capsAsked++; if (capsMode === "fail") throw new Error("offline"); }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith("stub:bar-")) return next(url, context);
    const wait = url.includes("-hang-") ? "await new Promise((r) => { globalThis.__release = r; });" : "";
    return { format: "module", shortCircuit: true, source: `${wait}
      export const medidasDeLaBarra = () => ({ filas: 1, porFila: 2 }); export const rotuloDeHueco = (f, h) => String(h + 1);
      export const soltarEnHueco = (...a) => { globalThis.__assigned.push(a); return { ok: true }; };` };
  },
});
const { montarInventario } = await import("../apps/plaza/inventario.ts");
const { capsulasPagina } = await import("../features/capsulas/pagina.ts");

const relic = { id: "r1", tipo: "reliquia" as const, clase: "c", nombre: "Relic", icono: "", color: "", valor: 0, n: 1, portado: false, hueco: 0 };
let redraw: () => void = () => {};
const writes: string[] = [];
const write = (k: string) => () => { writes.push(k); return { ok: true as const }; };
function bag() {
  body.replaceChildren(); mode = "ok"; capsMode = "ok"; version++; asked = 0; capsAsked = 0; assigned.length = 0; live.replaceChildren();
  const panel = montarInventario({ lista: () => [relic], resumen: () => ({ objetos: 1, portados: 0, prestigio: 0 }), equipar: write("equipar"), desequipar: write("desequipar"), soltar: write("soltar"), mover: write("mover"), estado: { ultimoRechazo: "", ultimoRecibido: "" }, alCambiar: (f) => { redraw = f; } }, node("button") as never);
  panel.abrir();
  const dialog = body.querySelector("dialog")!;
  const slot = () => all(dialog, "button.hueco").find((b) => b.dataset.id === "r1")!;
  return {
    panel, dialog, slot,
    openCard: () => slot().fire("click"),
    putOnBar: () => dialog.querySelector(".en-barra")!.fire("click"),
    choices: () => all(dialog, ".en-barra-hueco").length,
    dropOnBar() {
      const target = node("button"); target.className = "bh"; target.dataset = { fila: "0", hueco: "1" };
      const s = slot(); s.fire("pointerdown", { pointerType: "mouse", button: 0, clientX: 0, clientY: 0, pointerId: 1, timeStamp: 0 });
      target.closest = (sel: string) => (sel.includes(".bh") ? target : null); under = target;
      s.fire("pointermove", { pointerType: "mouse", clientX: 90, clientY: 90, timeStamp: 1 });
      s.fire("pointerup", { pointerType: "mouse", clientX: 90, clientY: 90, timeStamp: 2 });
    },
  };
}
const heard = (): boolean => all(live, "p").some((p) => /did not load/.test(p.textContent));

test("bag card: a failed action bar download is said, retried by pressing again, three times at most", async () => {
  const b = bag(); mode = "fail"; b.openCard();
  b.putOnBar(); await turn(); await turn();
  assert.ok(heard(), "the failure is said");
  assert.equal(b.dialog.querySelector(".en-barra")!.attrs["aria-expanded"], "false");
  mode = "ok"; b.putOnBar(); await turn();
  assert.equal(b.choices(), 2);
  assert.equal(asked, 2);
  const c = bag(); mode = "fail"; c.openCard();
  for (let i = 0; i < 5; i++) { c.putOnBar(); await turn(); }
  assert.equal(asked, 3);
  assert.deepEqual(writes, []);
});

test("bag drag: a failed download is said, assigns nothing and is not replayed", async () => {
  const b = bag(); mode = "fail"; b.dropOnBar(); await turn(); await turn();
  assert.ok(heard());
  mode = "ok"; redraw(); await turn();
  assert.deepEqual(assigned, []);
  b.dropOnBar(); await turn();
  assert.equal(assigned.length, 1, "a new drop works");
  assert.deepEqual(writes, []);
});

test("bag drag: closing the Bag cancels a drop still waiting for the download", async () => {
  const b = bag(); mode = "hang"; b.dropOnBar(); await turn();
  b.panel.cerrar(); g.__release(); await turn();
  assert.deepEqual(assigned, []);
});

test("capsules tab: its failed download is said; only opening the tab again asks again, three times at most", async () => {
  capsulasPagina.tipos = () => ["k"]; capsulasPagina.afuera = () => []; capsulasPagina.max = () => 2; capsulasPagina.describir = () => ({ nombre: "Kind", color: "red" });
  const b = bag(); capsMode = "fail";
  const tab = () => all(b.dialog, "button.bolsa-tab").find((x) => x.dataset.filtro === "capsulas")!;
  tab().fire("click"); await turn(); await turn();
  assert.ok(heard());
  redraw(); b.openCard(); await turn();
  assert.equal(capsAsked, 1, "redraws do not spend attempts");
  for (let i = 0; i < 4; i++) { tab().fire("click"); await turn(); }
  assert.equal(capsAsked, 3);
});