// A judge's answers are verdicts: a second E, Q, or an Enter/Space with nothing picked must not give one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarDialogo } from "../apps/plaza/dialogo.ts";
import { montarDialogoPuerta } from "../apps/plaza/dialogo-puerta.ts";
import { esJuez, ponerContextoQa } from "../apps/plaza/tecla-q.ts";
import { primerCuadroDado } from "../apps/plaza/primer-cuadro.ts";

type Node = Record<string, any>;
const g = globalThis as unknown as Record<string, any>;
const page = () => {
  const doc: Node = { activeElement: null, getElementById: () => null };
  const node = (tag = ""): Node => {
    const on: Record<string, ((e: unknown) => void)[]> = {};
    const n: Node = { tag, hidden: false, textContent: "", dataset: {}, style: {}, children: [] as Node[], firstElementChild: null,
      append(...c: Node[]) { this.children.push(...c); }, replaceChildren(...c: Node[]) { this.children = c; this.firstElementChild = c[0] ?? null; },
      setAttribute() {}, addEventListener(t: string, f: (e: unknown) => void) { (on[t] ??= []).push(f); }, contains: () => false, blur() {},
      focus() { doc.activeElement = n; }, fire(t: string, e: unknown) { for (const f of on[t] ?? []) f(e); } };
    return n;
  };
  doc.createElement = node;
  const listeners: ((e: unknown) => void)[] = [];
  g.document = doc;
  g.addEventListener = (t: string, f: (e: unknown) => void) => { if (t === "keydown") listeners.push(f); };
  /** The element hears the key first; the window only if nobody stopped it. */
  const key = (code: string, target: Node, repeat = false) => {
    const e = { code, key: code.replace(/^(Key|Digit)/, "").toLowerCase(), repeat, target, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; } };
    target.fire("keydown", e);
    if (!e.stopped) for (const f of listeners) { f(e); if (e.stopped) break; }
    return e;
  };
  return { doc, node, key };
};
const control = (pnj: string) => {
  const chosen: number[] = [];
  const ctl = { dialogo: () => ({ pnj, nombre: "N", texto: "?", opciones: ["a", "b", "c", "d"] }), elegir: (n: number) => { chosen.push(n); return { ok: true }; },
    adios: () => ({ ok: true }), estado: { ultimoRechazo: "" }, alCambiar() {} };
  return { ctl, chosen };
};
const answers = (box: Node): Node[] => box.children.find((c: Node) => c.className === "opciones")!.children;
const mount = (pnj: string) => {
  const p = page(), c = control(pnj), box = p.node();
  box.hidden = true;
  montarDialogo(c.ctl as never, box as never, { renderer: { domElement: box as never } });
  return { ...p, ...c, box };
};

test("who is a judge: by id, whatever the world", () => {
  for (const id of ["ui-juez-02001", "qa-juez-pista", "juez"]) assert.equal(esJuez({ pnj: id }), true, id);
  for (const id of ["alma", "juezas", "el-ajuez", ""]) assert.equal(esJuez({ pnj: id }), false, id);
});

test("a judge's box: E, Q, Enter and Space give no verdict; digits and a click do", () => {
  const { doc, box, key, chosen } = mount("ui-juez-02001");
  assert.equal(doc.activeElement, box, "no answer is preselected");
  key("KeyE", box); key("KeyE", box); key("KeyE", box, true); key("KeyQ", box);
  for (const code of ["Enter", "NumpadEnter", "Space"]) {
    const e = key(code, box);
    assert.ok(e.prevented && e.stopped, `${code} stays in the box`);
  }
  assert.deepEqual(chosen, []);
  assert.deepEqual(answers(box).map((b) => b.children.find((h: Node) => h.className === "lb-tecla")?.textContent), ["1", "2", "3", "4"]);
  key("Digit2", box); answers(box)[3]!.fire("click", { detail: 1 });
  assert.deepEqual(chosen, [2, 4]);
  assert.equal(key("Enter", answers(box)[0]!).prevented, false, "Tab + Enter on a button is left to the browser");
});

test("any other person keeps E, Q and the first answer focused", () => {
  const { doc, box, key, chosen } = mount("alma");
  assert.equal(doc.activeElement, answers(box)[0]);
  key("KeyE", box); key("KeyQ", box);
  assert.deepEqual(chosen, [1, 4]);
});

test("the bare box of a judge preselects nothing either", () => {
  ponerContextoQa(false);
  assert.equal(esJuez({ pnj: "ui-juez-02001" }), false, "outside a QA server it is answered like anyone");
  ponerContextoQa(true);
  const { doc, node, key } = page(), { ctl, chosen } = control("qa-juez-pista"), box = node();
  box.hidden = true;
  g.requestIdleCallback = (f: () => void) => f();
  try {
    montarDialogoPuerta(ctl as never, box as never, { renderer: { domElement: box as never } });
    primerCuadroDado(); // the full box is still on its way: this is the bare one
    assert.equal(doc.activeElement, box);
    key("KeyE", box); key("KeyQ", box);
    assert.ok(key("Enter", box).prevented);
    assert.deepEqual(chosen, []);
  } finally { delete g.requestIdleCallback; }
});
