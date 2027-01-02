// Focus and feedback of the action bar, with a minimal DOM double (no browser): pointer clicks must not leave the slot
// as a panel's return target, a slot that cannot run says so, and the bar editor leads to the real key settings.
import assert from "node:assert/strict";
import test from "node:test";
import { montarBarra, soltarEnHueco } from "../apps/plaza/barra-huecos.ts";
import { crearTeclas } from "../apps/plaza/teclas.ts";

class El {
  children: El[] = []; dataset: Record<string, string> = {}; style = { removeProperty() {} }; className = ""; hidden = false;
  textContent = ""; open = false; id = ""; focused: string[] = [];
  listeners: Record<string, ((e: unknown) => void)[]> = {}; attributes: Record<string, string> = {};
  classList = { contains: (n: string) => this.className.split(" ").includes(n), add: (n: string) => { this.className += ` ${n}`; }, toggle: () => {}, remove: () => {} };
  tagName: string;
  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  addEventListener(k: string, f: (e: unknown) => void) { (this.listeners[k] ??= []).push(f); }
  emit(k: string, e: object = {}) { for (const f of this.listeners[k] ?? []) f(e); }
  setAttribute(k: string, v: string) { this.attributes[k] = v; }
  getAttribute(k: string) { return this.attributes[k] ?? null; }
  append(...c: El[]) { this.children.push(...c); }
  appendChild(c: El) { this.children.push(c); return c; }
  prepend(c: El) { this.children.unshift(c); }
  replaceChildren(...c: El[]) { this.children = c; }
  remove() {}
  get firstElementChild() { return this.children[0]; }
  querySelector(q: string): El | null { return this.all().find((x) => (q.startsWith(".") ? x.classList.contains(q.slice(1)) : false)) ?? null; }
  all(): El[] { return this.children.flatMap((x) => [x, ...(x instanceof El ? x.all() : [])]); }
  contains(t: unknown): boolean { return t === this || this.all().includes(t as El); }
  click(detail = 0) { this.emit("click", { detail }); }
  focus() { doc.activeElement = this; }
  blur() { if (doc.activeElement === this) doc.activeElement = body; }
  offsetWidth = 200; offsetHeight = 60;
  getBoundingClientRect() { return { width: 200, height: 60, left: 40, top: 40 }; }
}

const body = new El("body"), ids: Record<string, El> = {}, said: string[] = [];
const doc = { body, head: new El("head"), activeElement: body as El, hidden: true, createElement: (t: string) => new El(t), getElementById: (id: string) => ids[id] ?? null, querySelector: () => null, querySelectorAll: () => [] };
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 900, document: doc, addEventListener: () => {}, localStorage: { getItem: () => null, setItem: () => {} } });
// paneles.ts announces into #avisos and friends; record every text written anywhere under a live region
const live = new El("div");
for (const id of ["avisos", "avisos-urgentes", "anuncios"]) ids[id] = live;

test("pointer clicks release focus, dead slots speak, and the editor opens the slot keys", async () => {
  let returnTarget: El | null = null, possible = true, ran = 0;
  const acts = [{ feature: "test", id: "frases", label: "Phrases", disponible: () => possible, run: () => { ran++; returnTarget = doc.activeElement; } }];
  let saved = { guardada: false, segunda: false } as Record<string, unknown>;
  const inv = { lista: () => [], barra: () => saved, guardarBarra: (v: Record<string, unknown>) => { saved = { ...v, guardada: true }; return { ok: true }; }, alCambiar: () => {} };
  const root = new El("div"); body.append(root);
  const bar = montarBarra({ raiz: root, acts, inv, teclas: crearTeclas(), movil: false, libre: () => true, oculta: () => false, enfria() {} } as never);
  assert.ok(soltarEnHueco(0, 0, { tipo: "accion", id: "frases" }).ok);
  bar.pintar();
  const [, first, , , edit] = root.children;
  const slot = first.children[0];

  slot.focus(); slot.click(1);
  assert.equal(returnTarget, body, "a pointer click leaves no slot to return to");
  slot.focus(); slot.click(0);
  assert.equal(returnTarget, slot, "keyboard activation keeps its slot");

  const spoken = () => [live.textContent, ...live.all().map((x) => x.textContent), ...said].join(" ");
  possible = false; bar.pintar(); slot.click(0);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(ran, 2);
  assert.match(spoken(), /not possible now/);

  saved = { ...saved, huecos: ["a:frases", "a:gone", ...Array(18).fill("")] }; // "gone" is kept from another world
  bar.pintar(); first.children[1].click(0);
  await new Promise((r) => setTimeout(r, 150));
  assert.match(spoken(), /not available here/);

  // settings double: the gear opens the window, whose tab and key button appear later (lazy chunk)
  const dialog = new El("dialog"), gear = new El("button"), tab = new El("button"), key = new El("button");
  let presses = 0;
  ids.ajustes = dialog; ids["ajustes-abrir"] = gear;
  dialog.querySelector = (q: string) => (q === '[data-accion="barra1"] .suya-boton' ? key : null);
  gear.addEventListener("click", () => { presses++; dialog.open = !dialog.open; setTimeout(() => { ids["ajustes-tab-controles"] = tab; }, 120); });
  let chosen = 0;
  tab.addEventListener("click", () => { chosen++; tab.setAttribute("aria-expanded", "true"); });
  edit.click();
  const panel = body.children.find((x) => x.className === "bc-panel")!;
  const keys = panel.children.find((x) => /slot keys/.test(x.textContent))!;
  keys.focus(); keys.click();
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(presses, 1); assert.equal(chosen, 1); assert.equal(doc.activeElement, key);
  keys.click();
  assert.equal(presses, 1, "an open settings window is not toggled shut");
  assert.equal(chosen, 1);
});
