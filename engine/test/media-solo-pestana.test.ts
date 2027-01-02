// The tab-only, picture-only share (apps/plaza/pantalla-origen.ts): nothing is shown or sent unless the browser says
// it is a tab. Fake DOM, fake capture and mocked timers: no browser, no real capture.
import { test } from "node:test";
import assert from "node:assert/strict";

const nodo = (): any => ({
  style: {}, hidden: false, srcObject: null,
  setAttribute() {}, removeAttribute() {}, append() {}, appendChild() {}, addEventListener() {}, load() {}, pause() {}, blur() {},
  play: () => Promise.resolve(),
});
const pista = (superficie?: string) => ({
  superficie, parada: false, stop() { this.parada = true; }, addEventListener() {},
  getSettings() { return { displaySurface: this.superficie }; },
});
const flujo = (superficie?: string) => {
  const video = pista(superficie), audio = pista();
  const pistas = [video, audio];
  return {
    video, audio, pistas,
    getTracks: () => [...pistas], getVideoTracks: () => [video], getAudioTracks: () => pistas.filter((p) => p === audio),
    removeTrack: (p: unknown) => { pistas.splice(pistas.indexOf(p as typeof audio), 1); },
  };
};
const pedidas: any[] = [];
let responder: (s: unknown) => void = () => {}, negar: (e: unknown) => void = () => {};
const global = (k: string, v: unknown) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
global("document", { createElement: nodo, head: nodo(), body: nodo(), getElementById: () => null, documentElement: { lang: "en" } });
global("navigator", { mediaDevices: { getDisplayMedia: (o: unknown) => { pedidas.push(o); return new Promise((ok, no) => { responder = ok; negar = no; }); } }, language: "en" });
global("location", { protocol: "https:", hostname: "x" });
const { montarPantalla } = await import("../apps/plaza/pantalla.ts");
const { compartirPestana } = await import("../apps/plaza/pantalla-origen.ts");

const PANTALLA = { key: "far", x: 20, y: 0, z: 0 };
function pagina() {
  const mundo = { pantallas: [PANTALLA] }, dicho: string[] = [], enviadas: unknown[] = [], mostradas: unknown[] = [];
  const c = montarPantalla({
    view: { pantallas: () => mundo.pantallas, pantallaEnVivo: (_k, s) => { if (s) mostradas.push(s); return true; } },
    decir: (t) => dicho.push(t), escribiendo: () => false, yo: () => ({ x: 0, z: 0 }), nombreDe: (k) => k,
    red: { empezar: (_k, s) => { enviadas.push(s); }, parar() {} },
  });
  return { c, mundo, dicho, enviadas, mostradas, nada: () => mostradas.length + enviadas.length === 0 && !c.estado.compartiendo };
}
const turno = () => new Promise((ok) => setImmediate(ok));

test("a confirmed tab is shown and sent without its sound", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const p = pagina(), s = flujo("browser"), antes = pedidas.length;
  compartirPestana(p.c, "far");
  assert.equal(pedidas.length, antes + 1); // asked synchronously, inside the press
  assert.equal(pedidas.at(-1).audio, false);
  assert.ok(p.nada()); // nothing before the person answers
  responder(s); await turno();
  assert.deepEqual([p.mostradas.length, p.enviadas.length], [1, 1]);
  assert.deepEqual([s.audio.parada, s.video.parada, s.pistas.length], [true, false, 1]);
  assert.doesNotMatch(p.dicho.join("\n"), /without sound/);
  s.video.superficie = "monitor";
  t.mock.timers.tick(1000);
  assert.deepEqual([p.c.estado.compartiendo, s.video.parada], [false, true]);
});

test("a window, the desktop or an unknown surface: every track stops and nothing is shown or sent", async () => {
  const sinAjustes = flujo("browser"); (sinAjustes.video as any).getSettings = undefined;
  const falla = flujo("browser"); falla.video.getSettings = () => { throw new Error("x"); };
  for (const s of [flujo("window"), flujo("monitor"), flujo(), sinAjustes, falla]) {
    const p = pagina();
    compartirPestana(p.c, "far"); responder(s); await turno();
    assert.ok(p.nada());
    assert.deepEqual([s.video.parada, s.audio.parada], [true, true]);
    assert.match(p.dicho.at(-1)!, /not a tab/);
  }
});

test("cancelled, destination gone or stopped while the picker is open: nothing is shown or sent", async () => {
  const p = pagina();
  compartirPestana(p.c, "far"); negar(Object.assign(new Error(), { name: "NotAllowedError" })); await turno();
  assert.ok(p.nada());
  assert.match(p.dicho.at(-1)!, /Nothing was shared/);
  const s = flujo("browser");
  compartirPestana(p.c, "far"); p.mundo.pantallas = []; responder(s); await turno();
  assert.ok(p.nada());
  assert.deepEqual([s.video.parada, s.audio.parada], [true, true]);
  assert.match(p.dicho.at(-1)!, /no longer there/);
  const antes = pedidas.length;
  compartirPestana(p.c, "far"); // already gone: nothing is even asked
  assert.equal(pedidas.length, antes);
  p.mundo.pantallas = [PANTALLA];
  const u = flujo("browser");
  compartirPestana(p.c, "far"); p.c.parar(); responder(u); await turno();
  assert.ok(p.nada());
  assert.deepEqual([u.video.parada, u.audio.parada], [true, true]);
});

test("the general share still takes a window, with its sound", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const p = pagina(), s = flujo("window");
  p.c.compartirPantalla("far");
  assert.notEqual(pedidas.at(-1).audio, false);
  responder(s); await turno();
  t.mock.timers.tick(1000);
  assert.deepEqual([p.c.estado.compartiendo, s.video.parada, s.audio.parada, p.enviadas.length], [true, false, false, 1]);
  p.c.parar();
});