// «View data» of a wire: the JSON text never goes stale after saving and never loses what was typed.
// Runs the real collection against a minimal in-memory DOM (no browser, no server).
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Disparador, OpcionesCable } from "../apps/plaza/cable.ts";

class Fake {
  children: Fake[] = []; dataset: Record<string, string> = {}; listeners: Record<string, (() => void)[]> = {};
  style = { setProperty() {} };
  classList = {
    add: (...names: string[]) => { this.className = [this.className, ...names].join(" ").trim(); },
    contains: (name: string) => this.className.split(/\s+/).includes(name),
    remove() {}, toggle() {},
  };
  className = ""; textContent = ""; type = ""; parentElement: Fake | null = null;
  #typed: string | null = null; defaultValue = "";
  tag: string;
  constructor(tag: string) { this.tag = tag; }
  // Same as a browser textarea: defaultValue shows until a value is assigned.
  get value(): string { return this.#typed ?? this.defaultValue; }
  set value(v: string) { this.#typed = v; }
  append(...n: unknown[]) { for (const x of n) if (x instanceof Fake) { x.parentElement = this; this.children.push(x); } }
  prepend(...n: unknown[]) { this.append(...n); }
  after() {}
  replaceChildren(...n: unknown[]) { this.children = []; this.append(...n); }
  remove() {}
  setAttribute() {} removeAttribute() {} getAttribute() { return null; }
  addEventListener(k: string, f: () => void) { (this.listeners[k] ??= []).push(f); }
  fire(k: string) { for (const f of this.listeners[k] ?? []) f(); }
  click() { for (const f of this.listeners.click ?? []) f(); (this as { onclick?: () => void }).onclick?.(); }
  contains() { return false; } closest() { return null; } focus() {}
  querySelector() { return null; } querySelectorAll() { return []; }
  all(): Fake[] { return [this, ...this.children.flatMap((c) => c.all())]; }
}
const head = new Fake("head");
Object.assign(globalThis, {
  document: {
    head, body: new Fake("body"), documentElement: { lang: "en" }, activeElement: null,
    createElement: (t: string) => new Fake(t), createElementNS: (_: string, t: string) => new Fake(t),
    createTextNode: () => new Fake("#text"), getElementById: () => null,
  },
  HTMLElement: Fake,
});
const { coleccionCable } = await import("../apps/plaza/cable.ts");

const says = (texto: string) => [{ accion: "dice", texto }];
const json = (texto: string) => JSON.stringify(says(texto), null, 1);
const text = (v: string) => JSON.parse(v)[0].texto as string;

function open() {
  let wire: Disparador = { id: "w", nombre: "Wire", tipo: "boton", cooldown: 0, unSoloUso: false, usos: 0, enEspera: false, agotado: false, receptores: says("A") };
  const frases: { nombre: string; texto: string }[] = [];
  const sent: string[] = [], spoken: string[] = [];
  let reply: (r: { que: "ok" | "no"; motivo: string; id: string }) => void = () => {};
  const o = {
    constructor: { estado: { puede: true }, escuchar: () => () => {} },
    disparadores: {
      lista: () => [wire], alResponder: (f: typeof reply) => { reply = f; return () => {}; }, alCambiar: () => () => {},
      editarDisparador: (c: { nombre: string; receptores: Record<string, unknown>[] }) => { frases.push({ nombre: c.nombre, texto: String(c.receptores[0]!.texto) }); return { ok: true }; },
      editarReceptores: (_: string, r: Record<string, unknown>[]) => { sent.push(String(r[0]!.texto)); return { ok: true }; },
    },
    decir: (t: string) => { spoken.push(t); }, panel: null,
  } as unknown as OpcionesCable;
  const c = coleccionCable(o, new Fake("div") as unknown as HTMLElement, () => {}, () => {});
  c.suscribir!(() => {});
  const rule = () => c.elementos().find((r) => r.d.id === "w")!;
  c.elegir!(rule());
  const draw = () => c.tarjeta(rule(), "lista") as unknown as Fake;
  const nodes = draw().all();
  const area = nodes.find((n) => n.classList.contains("cable-receptores"))!;
  const save = area.parentElement!.children.find((n) => n.tag === "button" && n.classList.contains("lb-btn"))!;
  assert.equal(save.all().map(n => n.textContent).join(""), "Save");
  const name = () => draw().all().find((n) => n.tag === "input" && n.dataset.k?.startsWith("nombre:"))!;
  const saveSentence = nodes.find((n) => n.classList.contains("cable-guardar-frase"))!;
  const change = (p: Partial<Disparador>) => { wire = { ...wire, ...p }; };
  return {
    area, sent, spoken, frases,
    name: () => name().value,
    rename: (v: string) => { const i = name(); i.value = v; i.fire("input"); },
    saveSentence: () => saveSentence.click(),
    change: (p: Partial<Disparador>) => { change(p); draw(); },
    unseen: change, // the server changed but the page has not repainted yet
    ok: () => { reply({ que: "ok", motivo: "", id: "w" }); draw(); },
    save: () => save.click(),
    server: (t: string) => { wire = { ...wire, receptores: says(t) }; draw(); },
    accept: (t: string) => { wire = { ...wire, receptores: says(t) }; reply({ que: "ok", motivo: "", id: "w" }); draw(); },
  };
}

test("after an accepted save the data follows later changes", () => {
  const ui = open();
  ui.area.value = json("B"); ui.save(); ui.accept("B");
  ui.server("C");
  assert.equal(text(ui.area.value), "C");
});

test("text typed while the save is in flight is kept", () => {
  const ui = open();
  ui.area.value = json("B"); ui.save();
  ui.area.value = json("B2"); ui.accept("B");
  assert.equal(text(ui.area.value), "B2");
  ui.save();
  assert.deepEqual(ui.sent, ["B", "B2"]);
});

test("a stale edit is not sent on the first Save and the text is kept", () => {
  const ui = open();
  ui.area.value = json("mine");
  ui.server("theirs");
  ui.save();
  assert.deepEqual(ui.sent, []);
  assert.equal(text(ui.area.value), "mine");
  assert.match(ui.spoken.at(-1)!, /Not saved/);
  ui.save(); // deliberate replacement
  assert.deepEqual(ui.sent, ["mine"]);
});

test("saving the data keeps the pending sentence, which then does not revert the data", () => {
  const ui = open();
  ui.rename("Mine");
  ui.area.value = json("B"); ui.save(); ui.accept("B");
  assert.equal(ui.name(), "Mine");
  ui.saveSentence();
  assert.deepEqual(ui.frases, [{ nombre: "Mine", texto: "B" }]);
});

test("a sentence conflicting with a later change warns first and replaces on the second Save", () => {
  for (const how of ["change", "unseen"] as const) {
    const ui = open();
    ui.rename("Mine");
    ui[how]({ nombre: "Theirs" });
    ui.saveSentence();
    assert.deepEqual(ui.frases, []);
    assert.equal(ui.name(), "Mine");
    assert.match(ui.spoken.at(-1)!, /Not saved/);
    ui.saveSentence();
    assert.deepEqual(ui.frases, [{ nombre: "Mine", texto: "A" }]);
  }
});

test("a later change to an untouched field is kept by the sentence Save", () => {
  const ui = open();
  ui.rename("Mine");
  ui.unseen({ receptores: says("theirs") });
  ui.saveSentence();
  assert.deepEqual(ui.frases, [{ nombre: "Mine", texto: "theirs" }]);
});

test("a name typed while the sentence save is in flight is kept", () => {
  const ui = open();
  ui.rename("Sent"); ui.saveSentence();
  ui.rename("Typed later");
  ui.change({ nombre: "Sent" }); ui.ok();
  assert.equal(ui.name(), "Typed later");
  ui.saveSentence();
  assert.equal(ui.frases.at(-1)!.nombre, "Typed later");
});
