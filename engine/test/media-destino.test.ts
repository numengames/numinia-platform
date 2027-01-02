// The explicit destination of a share or a played file (apps/plaza/pantalla.ts): the chosen screen, never the nearest one, and
// the capture is stopped when it is gone. Fake DOM, fake capture and mocked timers: no browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { destinoDeEnvio } from "../apps/plaza/pantalla-medidas.ts";

const nodo = (): any => ({
  style: {}, hidden: false, srcObject: null,
  setAttribute() {}, removeAttribute() {}, append() {}, appendChild() {}, addEventListener() {}, load() {}, pause() {}, blur() {},
  play: () => Promise.resolve(),
});
const flujo = () => {
  const pista = { parada: false, stop() { this.parada = true; }, addEventListener() {} };
  return { pista, getTracks: () => [pista], getVideoTracks: () => [pista], getAudioTracks: () => [pista] };
};
let alCrear = (n: any) => n;
let pedidas = 0, responder: (s: unknown) => void = () => {};
const global = (k: string, v: unknown) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
global("document", { createElement: () => alCrear(nodo()), head: nodo(), body: nodo(), getElementById: () => null, documentElement: { lang: "en" } });
global("navigator", { mediaDevices: { getDisplayMedia: () => { pedidas++; return new Promise((ok) => { responder = ok; }); } }, language: "en" });
global("location", { protocol: "https:", hostname: "x" });
const { montarPantalla } = await import("../apps/plaza/pantalla.ts");
const { compartirFichero } = await import("../apps/plaza/pantalla-origen.ts");

const CERCA = { key: "near", x: 1, y: 0, z: 0 }, ELEGIDA = { key: "far", x: 20, y: 0, z: 0 };
function pagina(puedeMostrar = true) {
  const mundo = { pantallas: [CERCA, ELEGIDA] }, dicho: string[] = [], enviadas: string[] = [];
  const en = new Map<string, unknown>();
  const c = montarPantalla({
    view: { pantallas: () => mundo.pantallas, pantallaEnVivo: (k, s) => { if (s) en.set(k, s); else en.delete(k); return true; } },
    decir: (t) => dicho.push(t), escribiendo: () => false, yo: () => ({ x: 0, z: 0 }), nombreDe: (k) => k,
    red: { empezar: (k) => { enviadas.push(k); }, parar() {} }, puedeMostrar: () => puedeMostrar,
  });
  return { c, mundo, dicho, enviadas, en };
}
const turno = () => new Promise((ok) => setImmediate(ok));

test("the choice in the list names the destination", () => {
  assert.equal(destinoDeEnvio("m:far", true), "far");
  assert.equal(destinoDeEnvio("m:far", false), "far"); // gone meanwhile: still named, so it is refused and not moved
  assert.equal(destinoDeEnvio("w:1", true), undefined);
  assert.equal(destinoDeEnvio("new", true), undefined);
  assert.equal(destinoDeEnvio("new", false), null);
});

test("a capture goes to the chosen screen, not to the nearest, and stops when it is gone", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const p = pagina(), s = flujo();
  p.c.compartirPantalla("far"); responder(s); await turno();
  assert.deepEqual([...p.en.keys()], ["far"]);
  assert.deepEqual(p.enviadas, ["far"]);
  p.mundo.pantallas = [CERCA];
  t.mock.timers.tick(1000);
  assert.equal(p.c.estado.compartiendo, false);
  assert.equal(s.pista.parada, true);
  assert.deepEqual([...p.en.keys()], []);
  assert.deepEqual(p.enviadas, ["far"]);
});

test("gone before the picker opens: nothing is asked; gone while it is open: the capture is stopped unused", async () => {
  const p = pagina(), antes = pedidas;
  p.mundo.pantallas = [CERCA];
  p.c.compartirPantalla("far");
  assert.equal(pedidas, antes);
  p.mundo.pantallas = [CERCA, ELEGIDA];
  p.c.compartirPantalla("far");
  p.mundo.pantallas = [CERCA];
  const s = flujo(); responder(s); await turno();
  assert.equal(s.pista.parada, true);
  assert.equal(p.c.estado.compartiendo, false);
  assert.equal(p.en.size + p.enviadas.length, 0);
  assert.match(p.dicho.at(-1)!, /no longer there/);
});

test("a server stop or a missing permission keeps it in my window, never on another screen", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const p = pagina();
  p.c.compartirPantalla("far"); responder(flujo()); await turno();
  p.c.alPararPropia("far");
  t.mock.timers.tick(1000);
  assert.equal(p.en.size, 0);
  assert.deepEqual(p.enviadas, ["far"]);
  p.c.parar();
  const q = pagina(false);
  q.c.compartirPantalla("far"); responder(flujo()); await turno();
  assert.equal(q.en.size + q.enviadas.length, 0);
  q.c.parar();
});

test("the window-only destination never publishes; no destination keeps following the nearest", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const p = pagina();
  p.c.compartirPantalla(null); responder(flujo()); await turno();
  t.mock.timers.tick(1000);
  assert.equal(p.en.size + p.enviadas.length, 0);
  p.c.parar();
  p.c.alternar(); responder(flujo()); await turno();
  assert.deepEqual(p.enviadas, ["near"]);
  p.c.parar();
});

test("a played file goes to the chosen screen and is released if it disappears", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const s = flujo(), p = pagina();
  let listo: () => void = () => {}, sueltas = 0;
  alCrear = (n) => Object.assign(n, { captureStream: () => s, play: () => new Promise<void>((ok) => { listo = ok; }) });
  const revocar = URL.revokeObjectURL;
  t.after(() => { alCrear = (n) => n; URL.revokeObjectURL = revocar; });
  URL.revokeObjectURL = (u) => { sueltas++; revocar(u); };
  const file = new Blob(["x"]) as File;
  // gone while the file is opening
  let hecho = compartirFichero(p.c, file, "far");
  p.mundo.pantallas = [CERCA]; listo(); await hecho;
  assert.deepEqual([s.pista.parada, sueltas, p.en.size], [true, 1, 0]);
  // gone while it plays
  p.mundo.pantallas = [CERCA, ELEGIDA];
  hecho = compartirFichero(p.c, file, "far"); listo(); await hecho;
  assert.deepEqual([...p.en.keys()], ["far"]);
  p.mundo.pantallas = [CERCA];
  t.mock.timers.tick(1000);
  assert.deepEqual([p.c.estado.compartiendo, sueltas, p.en.size], [false, 2, 0]);
});
