// U2: the layers of capas.ts — who owns Escape / back / B. (The DOM side — the keyboard listener, the menu — is in tools/e2e-piernas/menu.mjs.)
import test from "node:test";
import assert from "node:assert/strict";
import { RANGO, registrar, arriba, abiertas, cerrarArriba, escribeTexto, montarCapas, sinCapas } from "../apps/plaza/capas.ts";

function capa(id: string, rango: number) { const c = { id, rango, esta: false, abierta: () => c.esta, cerrar: () => { c.esta = false; } }; registrar(c); return c; }

test("the layer on top is the one of highest rank; equal ranks close last-opened first", () => {
  const menu = capa("t-menu", RANGO.menu), modo = capa("t-modo", RANGO.modo), panel = capa("t-panel", RANGO.panel), panel2 = capa("t-panel2", RANGO.panel), chat = capa("t-chat", RANGO.escribir);
  assert.equal(arriba(), null);
  menu.esta = true; assert.equal(arriba()?.id, "t-menu");
  modo.esta = true; assert.equal(arriba()?.id, "t-modo", "a mode sits above the menu");
  panel.esta = true; assert.equal(arriba()?.id, "t-panel");
  panel2.esta = true; assert.equal(arriba()?.id, "t-panel2", "same rank: the last opened first");
  chat.esta = true; assert.equal(arriba()?.id, "t-chat", "typing is above the panels");
  assert.deepEqual(abiertas(), ["t-chat", "t-panel2", "t-panel", "t-modo", "t-menu"]);
  const cierres: string[] = [];
  while (arriba()) { cierres.push(arriba()!.id); cerrarArriba(); }
  assert.deepEqual(cierres, ["t-chat", "t-panel2", "t-panel", "t-modo", "t-menu"]);
  assert.equal(cerrarArriba(), false, "no layer open: the router opens the menu instead");
});

test("a layer id is registered once", () => {
  capa("t-unica", RANGO.panel);
  assert.throws(() => registrar({ id: "t-unica", rango: 1, abierta: () => false, cerrar() {} }), /ya está registrada/);
});

test("only real text boxes count as typing (a range or a select inside a panel does not trap Escape)", () => {
  const caja = (tagName: string, type = "") => ({ tagName, type, isContentEditable: false }) as unknown as EventTarget;
  assert.equal(escribeTexto(caja("INPUT", "text")), true);
  assert.equal(escribeTexto(caja("INPUT", "number")), true);
  assert.equal(escribeTexto(caja("TEXTAREA")), true);
  assert.equal(escribeTexto(caja("INPUT", "range")), false);
  assert.equal(escribeTexto(caja("INPUT", "checkbox")), false);
  assert.equal(escribeTexto(caja("SELECT")), false);
  assert.equal(escribeTexto(null), false);
});

test("Escape with no layer open tells whoever asked, unless someone else took it; with a layer open it only closes it", async () => {
  const g = globalThis as unknown as { addEventListener?: unknown; location?: unknown };
  const antes = g.addEventListener, lugar = g.location;
  const oyentes: ((e: unknown) => void)[] = [];
  g.addEventListener = (t: string, f: (e: unknown) => void) => { if (t === "keydown") oyentes.push(f); };
  g.location = { search: "" };
  try { montarCapas(); } finally { g.addEventListener = antes; g.location = lugar; }
  let veces = 0, abierta = false;
  sinCapas(() => veces++);
  registrar({ id: "t-vacio", rango: RANGO.panel, abierta: () => abierta, cerrar: () => { abierta = false; } });
  const esc = () => ({ key: "Escape", code: "Escape", repeat: false, isComposing: false, defaultPrevented: false, target: null, preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() {} });
  const pulsar = async (e = esc(), despues = () => {}) => { for (const f of oyentes) f(e); despues(); await new Promise((r) => setTimeout(r, 5)); };
  await pulsar(); assert.equal(veces, 1);
  const otro = esc(); await pulsar(otro, () => otro.preventDefault()); assert.equal(veces, 1, "a later listener used it");
  abierta = true; await pulsar(); assert.equal(abierta, false); assert.equal(veces, 1, "it closed the layer, nothing more");
  await pulsar({ ...esc(), repeat: true }); assert.equal(veces, 1, "a held key does not count again");
  sinCapas(null);
});

test("an editor's Escape: cancels the half-done action once, otherwise leaves the dialog its own cancel", async () => {
  const { escapeDeEditor } = await import("../apps/plaza/capas.ts");
  const run = (key: string, repeat: boolean, pending: boolean) => {
    let prevented = false, cancelled = 0;
    const e = { key, repeat, preventDefault: () => { prevented = true; } } as unknown as KeyboardEvent;
    const taken = escapeDeEditor(e, pending ? () => { cancelled++; } : null);
    return [taken, prevented, cancelled];
  };
  assert.deepEqual(run("Escape", false, true), [true, true, 1]);
  assert.deepEqual(run("Escape", false, false), [true, false, 0]);
  assert.deepEqual(run("Escape", true, true), [true, true, 0]);
  assert.deepEqual(run("a", false, true), [false, false, 0]);
});
