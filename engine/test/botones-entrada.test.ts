// The entry buttons of the flat page (apps/plaza/botones-entrada.ts) take what they need from a typed context.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarBotonesEntrada, type ContextoBotones } from "../apps/plaza/botones-entrada.ts";

const boton = () => ({ hidden: true, textContent: "", title: "", style: { cssText: "" }, onclick: null as null | (() => void), setAttribute() {}, removeAttribute() {} });

test("«VR» shows only where the browser can present, tells the page, and a click enters", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const ar = boton(), vr = boton(), added: unknown[] = [];
  const doc = { getElementById: (id: string) => (id === "ar" ? ar : vr), createElement: () => boton(), body: { appendChild: (e: unknown) => added.push(e) } };
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true });
  t.after(() => { delete (globalThis as { document?: unknown }).document; });
  let entered = 0, told = 0;
  const view = {
    cargando: () => false, ar: { state: "off", jugando: false }, arSupported: async () => false, vrSupported: async () => true,
    vr: { state: "off", active: false, enter: async () => (entered++, true), exit: async () => {} }, xr: { alPendiente() {} },
  };
  montarBotonesEntrada({ view, session: {}, enMovil: false, pesca: {}, dardosEnlace: {}, alPoderVR: () => { told++; } } as unknown as ContextoBotones);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual([ar.hidden, vr.hidden, told, added.length], [true, false, 1, 1]);
  vr.onclick!();
  assert.equal(entered, 1);
});
