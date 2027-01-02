// A failed download of the AR table (apps/plaza/mesa-ar.ts): the button stays usable and the table is asked for again.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { montarBotonesEntrada, type ContextoBotones } from "../apps/plaza/botones-entrada.ts";

const turn = () => new Promise((r) => setTimeout(r, 30));
const button = () => ({ hidden: true, textContent: "", title: "", style: { cssText: "" }, onclick: null as null | (() => void), setAttribute() {}, removeAttribute() {}, getAttribute: () => null });

/** Mounts the buttons with the table's download failing the first `failures` times. */
async function mount(t: TestContext, failures: number) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let requests = 0;
  const hook = registerHooks({ load(url, context, next) {
    if (url.endsWith("/apps/plaza/mesa-ar.ts") && requests++ < failures) throw new Error("offline");
    return next(url, context);
  } });
  const ar = button();
  const old = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: { getElementById: (id: string) => (id === "ar" ? ar : button()), createElement: button, body: { appendChild() {} } }, configurable: true });
  t.after(() => { hook.deregister(); if (old) Object.defineProperty(globalThis, "document", old); else delete (globalThis as { document?: unknown }).document; });
  const seen = { entered: 0, exited: 0, hooked: 0 };
  const view = {
    cargando: () => false, vrSupported: async () => false, arSupported: async () => true, xr: { alPendiente() {} },
    alEntrarAR: () => { seen.hooked++; },
    ar: { state: "off", jugando: false, enter: async () => (seen.entered++, true), exit: async () => { seen.exited++; } },
  };
  montarBotonesEntrada({ view, session: {}, enMovil: false, pesca: {}, dardosEnlace: { vigente: () => ({}) } } as unknown as ContextoBotones);
  await turn();
  return { ar, view, seen, requests: () => requests };
}

// Order matters: a module that has loaded once cannot be made to fail again in this process.
test("when the table never downloads: at most three requests, and the button still enters and leaves AR", async (t) => {
  const p = await mount(t, Infinity);
  assert.equal(p.ar.hidden, false);
  for (let i = 0; i < 5; i++) {
    p.view.ar.state = "off";
    p.ar.onclick!();
    assert.equal(p.seen.entered, i + 1, "the miniature starts inside the click itself");
    p.view.ar.state = "placed";
    await turn();
  }
  assert.equal(p.requests(), 3);
  p.ar.onclick!();
  assert.deepEqual([p.seen.exited, p.seen.entered], [1, 5]);
});

test("a table that failed once is asked for again on the next click", async (t) => {
  const p = await mount(t, 1);
  assert.equal(p.seen.hooked, 0);
  p.ar.onclick!();
  await turn();
  assert.equal(p.requests(), 2);
  assert.equal(p.seen.hooked, 1);
});
