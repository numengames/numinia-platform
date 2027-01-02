// M18 trozo 3: the page side of a shared screen, decisions without a browser (apps/plaza/pantalla-red-logica.ts). The WebCodecs path itself
// is proved in a real Chromium by tools/e2e-piernas/pantalla-red.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PANTALLA_MOTIVO, PANTALLA_LADO_MAX, PANTALLA_BYTES_S, PANTALLA_CLAVE_S } from "../packages/net/src/index.ts";
import { tamanoEmision, bitrateEmision, debeSaltar, pideClave, fraseFin, EsperaClave, PENDIENTE_MAX, encajar, colocarImagen, TamanoVivo, TAMANO_ESTABLE_MS, bitrateSonido, ColaSonido, SONIDO_COLCHON_S, SONIDO_TOPE_S } from "../apps/plaza/pantalla-red-logica.ts";

test("pantalla page: size, bitrate, backpressure, key frames, sentences and the viewer's wait for a key frame", () => {
  assert.deepEqual(tamanoEmision(1920, 1080), { ancho: 1280, alto: 720 });
  assert.deepEqual(tamanoEmision(640, 480), { ancho: 640, alto: 480 });
  assert.deepEqual(tamanoEmision(3001, 1999), { ancho: 1280, alto: 852 });
  assert.deepEqual(tamanoEmision(1, 1), { ancho: 16, alto: 16 });
  const { ancho, alto } = tamanoEmision(5000, 5000);
  assert.ok(ancho <= PANTALLA_LADO_MAX && alto <= PANTALLA_LADO_MAX && ancho % 2 === 0 && alto % 2 === 0);
  assert.ok(bitrateEmision(1280, 720) / 8 < PANTALLA_BYTES_S, "the target bitrate fits the server's guard");
  assert.ok(bitrateEmision(16, 16) >= 200_000);
  assert.equal(debeSaltar(PENDIENTE_MAX + 1, 0), true);
  assert.equal(debeSaltar(0, 3), true);
  assert.equal(debeSaltar(1000, 1), false);
  assert.equal(pideClave(0, 0, false), true);
  assert.equal(pideClave(10, 100, false), false);
  assert.equal(pideClave(10, PANTALLA_CLAVE_S * 1000, false), true);
  assert.equal(pideClave(10, 100, true), true);
  assert.match(fraseFin(PANTALLA_MOTIVO.ocupada, "Cine", true)!, /Cine.*someone else/);
  assert.equal(fraseFin(PANTALLA_MOTIVO.fin, "Cine", true), null);
  assert.equal(fraseFin(PANTALLA_MOTIVO.fueraDeAlcance, "Cine", false), null);
  assert.match(fraseFin(PANTALLA_MOTIVO.seFue, "", false)!, /stopped sharing/);
  const espera = new EsperaClave();
  assert.equal(espera.admitir(false), false);
  assert.equal(espera.admitir(true), true);
  assert.equal(espera.admitir(false), true);
  espera.fallo();
  assert.equal(espera.admitir(false), false);
  assert.equal(espera.admitir(true), true);
});


test("pantalla page: a picture of another shape is fitted with bars, never stretched", () => {
  assert.deepEqual(encajar(1280, 720, 1280, 720), { x: 0, y: 0, ancho: 1280, alto: 720 });
  assert.deepEqual(encajar(400, 800, 1280, 720), { x: 460, y: 0, ancho: 360, alto: 720 });
  assert.deepEqual(encajar(2000, 500, 800, 400), { x: 0, y: 100, ancho: 800, alto: 200 });
  assert.deepEqual(encajar(0, 0, 800, 400), { x: 0, y: 0, ancho: 800, alto: 400 });
});

test("pantalla page: the size sent follows the picture once it holds, and never leaves bars inside a canvas made for it", () => {
  const t = new TamanoVivo(), actual = { ancho: 800, alto: 600 };
  assert.equal(t.mirar(actual, { ancho: 0, alto: 0 }, 0), null, "no picture yet");
  assert.equal(t.mirar(actual, { ancho: 800, alto: 440 }, 10), null, "just seen");
  assert.equal(t.mirar(actual, { ancho: 800, alto: 400 }, 300), null, "changed again: the wait starts over");
  assert.equal(t.mirar(actual, { ancho: 800, alto: 400 }, 300 + TAMANO_ESTABLE_MS - 1), null);
  assert.deepEqual(t.mirar(actual, { ancho: 800, alto: 400 }, 300 + TAMANO_ESTABLE_MS), { ancho: 800, alto: 400 }, "only the height changed: it counts");
  assert.equal(t.mirar({ ancho: 800, alto: 400 }, { ancho: 800, alto: 400 }, 9000), null, "nothing left to change");
  const u = new TamanoVivo();
  for (let i = 0; i < 100; i++) assert.equal(u.mirar(actual, { ancho: 700 + i * 2, alto: 500 }, i * 66), null, "a corner being dragged never reconfigures");
  assert.equal(u.mirar({ ancho: 1280, alto: 720 }, { ancho: 1920, alto: 1080 }, 0), null);
  assert.equal(u.mirar({ ancho: 1280, alto: 720 }, { ancho: 1920, alto: 1080 }, 5000), null, "the same after scaling down is no change");
  // going back to the encoded size forgets the wait
  assert.equal(u.mirar(actual, { ancho: 400, alto: 400 }, 0), null);
  assert.equal(u.mirar(actual, { ancho: 800, alto: 600 }, 200), null);
  assert.equal(u.mirar(actual, { ancho: 400, alto: 400 }, TAMANO_ESTABLE_MS), null);
  // an odd size rounded to even fills its canvas whole; another shape keeps its proportion
  const odd = tamanoEmision(1101, 607);
  assert.deepEqual(colocarImagen(1101, 607, odd.ancho, odd.alto), { x: 0, y: 0, ancho: odd.ancho, alto: odd.alto });
  assert.deepEqual(colocarImagen(800, 400, 800, 600), { x: 0, y: 100, ancho: 800, alto: 400 });
});

test("pantalla page: the sound's bitrate and the viewer's jitter buffer, whose delay never grows", () => {
  assert.equal(bitrateSonido(2), 128_000);
  assert.equal(bitrateSonido(1), 96_000);
  const c = new ColaSonido();
  assert.equal(c.poner(10, 0.02), 10 + SONIDO_COLCHON_S);
  assert.ok(Math.abs(c.poner(10, 0.02)! - (10.02 + SONIDO_COLCHON_S)) < 1e-9, "back to back");
  let saltados = 0;
  for (let i = 0; i < 100; i++) { const t = c.poner(10, 0.02); if (t === null) saltados++; else assert.ok(t - 10 <= SONIDO_TOPE_S + 1e-9); }
  assert.ok(saltados > 80, "a burst is skipped, not queued");
  assert.equal(c.poner(20, 0.02), 20 + SONIDO_COLCHON_S, "after a gap it starts again");
});
