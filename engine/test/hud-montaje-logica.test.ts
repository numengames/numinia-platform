// GI19: the pure parts of the page's HUD (statistics lines, headset summary, quest card's person, determinism probe).
import { test } from "node:test";
import assert from "node:assert/strict";
import { filasHud, resumenPanelVR, personaMasCercana, crearSonda, type EstadoHud } from "../apps/plaza/montar-hud.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { REFERENCE } from "../packages/sim/src/index.ts";

const BASE: EstadoHud = { backend: "webgl2", fps: 30, bateria: false, escala: 1, nombre: undefined, entity: 7, visibles: 2, rttMs: -1, corrections: 3, probe: { browser: -1, server: -1, ms: 0, done: false } };
const plano = (e: EstadoHud): string[] => filasHud(e).map((l) => l.map((t) => (typeof t === "string" ? t : `<${t.b}>`)).join(""));

test("the statistics block: four lines, the fingerprint last, and the states of the probe", () => {
  fijarIdioma("es");
  assert.deepEqual(plano(BASE), [
    "Render: <webgl2> · 30 fps",
    "Tú: … (avatar 7) · conectados a la vista: 3",
    "Ping: — · correcciones de tu predicción: 3",
    "Huella navegador = servidor: calculando…",
  ]);
  const hecha = plano({ ...BASE, bateria: true, escala: 0.5, nombre: "Ana", rttMs: 12, probe: { browser: 255, server: 255, ms: 9, done: true } });
  assert.equal(hecha[0], "Render: <webgl2> · 30 fps · modo batería · resolución 50 %");
  assert.equal(hecha[1], "Tú: Ana (avatar 7) · conectados a la vista: 3");
  assert.equal(hecha[2], "Ping: 12 ms · correcciones de tu predicción: 3");
  assert.equal(hecha[3], "Huella navegador = servidor: <000000ff = 000000ff ✓> (9 ms)");
  assert.equal(plano({ ...BASE, probe: { browser: 1, server: 2, ms: 9, done: true } })[3], "Huella navegador = servidor: 00000001 ≠ 00000002 ✗");
});

test("the headset summary line counts yourself and shows a dash without a ping", () => {
  assert.equal(resumenPanelVR(72, 0, -1), "72 fps · 1 conectados · ping —");
  assert.equal(resumenPanelVR(60, 4, 20), "60 fps · 5 conectados · ping 20 ms");
});

test("the quest card stands beside the nearest person that is not hidden", () => {
  const gente = [{ x: 10, z: 0 }, { x: 1, z: 0, oculto: true }, { x: 3, y: 2, z: 0 }];
  assert.deepEqual(personaMasCercana(gente, { x: 0, z: 0 }), { x: 3, y: 2, z: 0 });
  assert.deepEqual(personaMasCercana(gente, null), { x: 10, y: 0, z: 0 }, "not joined yet: the first one");
  assert.equal(personaMasCercana([{ x: 0, z: 0, oculto: true }], null), null);
});

test("the determinism probe replays the reference run once asked and keeps the server's number", () => {
  const { probe, runProbe } = crearSonda(() => ({ seed: REFERENCE.seed, ticks: REFERENCE.ticks, n: REFERENCE.n, hash: 0x6b1ef57c }));
  assert.equal(probe.done, false);
  runProbe();
  assert.equal(probe.done, true);
  assert.equal(probe.browser, probe.server);
});
