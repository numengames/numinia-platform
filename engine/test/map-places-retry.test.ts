// «Map places»: the list is downloaded on the first press. A failed download must be told, retried on a later press
// (three attempts at most) and never leave the press as an unhandled rejection.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { armarVentana } from "../apps/plaza/mapa-ventana.ts";

type Node = Record<string, any>;
const node = (tag = ""): Node => ({ tag, hidden: false, textContent: "", innerHTML: "", dataset: {}, style: {},
  append() {}, setAttribute() {}, addEventListener() {}, querySelector: () => null });
(globalThis as Record<string, unknown>).document = { createElement: node };

const window_ = () => {
  const said: string[] = [];
  const v = armarVentana({
    est: { puntos: [{ id: "a" }], yo: null, destino: null } as never,
    vivo: () => true, irAlPunto() {}, marcarDestino() {}, alBuscar() {}, avisar: (t: string) => said.push(t),
  } as never);
  const press = (): Promise<unknown> => (v.sitios as unknown as { onclick(): Promise<unknown> }).onclick();
  return { press, said };
};

/** `fails` downloads fail, the next ones give a list that counts how often it is opened. */
const network = (fails: number) => {
  const seen = { asked: 0, opened: 0 };
  (globalThis as Record<string, unknown>).__places = seen;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== "./mapa-sitios.ts") return next(specifier, context);
      if (++seen.asked <= fails) throw new Error("offline");
      return { url: "data:text/javascript,export const listaSitios = () => ({ abrir() { globalThis.__places.opened++; } });", shortCircuit: true };
    },
  });
  return { seen, off: () => hooks.deregister() };
};

test("a failed download is told and the next press opens the list", async () => {
  const net = network(1);
  try {
    const { press, said } = window_();
    await press();
    assert.equal(said.length, 1);
    assert.equal(net.seen.opened, 0);
    await press();
    assert.equal(net.seen.opened, 1);
    assert.equal(said.length, 1);
  } finally { net.off(); }
});

test("three failed downloads: no fourth request, the player is asked to reload", async () => {
  const net = network(Infinity);
  try {
    const { press, said } = window_();
    for (let i = 0; i < 5; i++) await press();
    assert.equal(net.seen.asked, 3);
    assert.equal(said.length, 5);
    assert.match(said[4], /reload|recarga/i);
    assert.doesNotMatch(said[0], /reload|recarga/i);
  } finally { net.off(); }
});
