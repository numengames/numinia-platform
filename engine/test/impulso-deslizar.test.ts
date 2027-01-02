// impulso-deslizar (IMP2): how a dash LOOKS in time. The simulation moves the body 6 m in one tick; the page draws it gliding instead.
// Pure rules: the duration, the ease, the drawn position, the trail that follows the body, the sound recipe and the server's sound.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CADUCA_MS, MAX_MS, MIN_MS, MS_POR_M, RETRASO_AJENO_MS, crearDeslizador, desplazar, duracionMs, inversaSuave, picoMs, suave } from "../packages/render/src/impulso-deslizar.ts";
import { FANTASMAS, brillo, naceEn, terminada, vidaDe } from "../packages/render/src/estela-politica.ts";
import { RETRASO_AJENO_MS as RETRASO_FEATURE, IMPULSO_M } from "../features/impulso/feature.ts";
import { generar } from "../packages/render/src/audio/sintesis.ts";
const SALTO_MS = 40; // avatares-politica.ts: above this speed the avatar treats a move as a teleport (not exported there; the number is mirrored)

const tramo = { x0: 10, y0: 0, z0: 5, x1: 16, y1: 0.3, z1: 5 };
const fin = { x: 16, y: 0.3, z: 5 };

test("duracionMs: a 6 m dash takes about a third of a second; «reduce motion» takes none", () => {
  assert.equal(duracionMs(IMPULSO_M), 360);
  assert.equal(duracionMs(IMPULSO_M, true), 0);
  assert.equal(duracionMs(0), 0);
  assert.equal(duracionMs(0.5), MIN_MS);
  assert.equal(duracionMs(50), MAX_MS);
  assert.equal(duracionMs(3), 3 * MS_POR_M);
});

test("the glide is slower than the old blink and never reaches the avatars' teleport threshold", () => {
  const ms = duracionMs(IMPULSO_M);
  assert.ok(ms >= 250 && ms <= 450, `a readable dash lasts a few tenths of a second, got ${ms} ms`);
  const pico = picoMs(IMPULSO_M);
  assert.ok(pico < SALTO_MS, `peak ${pico} m/s must stay under ${SALTO_MS} m/s or the avatar would be teleported, not run`);
  assert.ok(pico > 8, "and it is still a dash (faster than a sprint)");
  assert.equal(picoMs(IMPULSO_M, 0), 0);
});

test("suave: eases in and out, and inversaSuave undoes it", () => {
  assert.equal(suave(-1), 0); assert.equal(suave(0), 0); assert.equal(suave(1), 1); assert.equal(suave(2), 1);
  assert.equal(suave(0.5), 0.5);
  assert.ok(suave(0.1) < 0.1 && suave(0.9) > 0.9);
  for (let k = 0; k <= 10; k++) assert.ok(Math.abs(suave(inversaSuave(k / 10)) - k / 10) < 1e-9, `k = ${k / 10}`);
});

test("desplazar: starts at the start, ends at the end, never ahead of the true body, never behind a true body that walked on", () => {
  const d = { tramo, desde: 1000, dur: 360 };
  const a = desplazar(d, fin, 1000);
  assert.ok(Math.abs(a.x - 10) < 1e-9 && a.z === 5 && Math.abs(a.y - 0) < 1e-9, "at the first instant the drawn body is where it was");
  const m = desplazar(d, fin, 1180);
  assert.ok(Math.abs(m.x - 13) < 1e-9, `halfway in time = halfway on the ground, got ${m.x}`);
  assert.ok(Math.abs(m.y - 0.15) < 1e-9, "the height follows in proportion");
  assert.deepEqual(desplazar(d, fin, 1360), fin, "over: the true position, as it is");
  assert.deepEqual(desplazar(d, fin, 5000), fin);
  assert.deepEqual(desplazar(d, fin, 900).x, 10, "held at the start before it begins (others' glide waits for their late-drawn body)");
  // the true body walked on past the end of the dash: the drawn body carries that extra with it
  const mas = desplazar(d, { x: 17.5, y: 0.3, z: 5 }, 1180);
  assert.ok(Math.abs(mas.x - 14.5) < 1e-9, `${mas.x}`);
  // the true body is still BEHIND the end (a body that has not been drawn there yet): never drawn ahead of it
  const atras = desplazar(d, { x: 11, y: 0.05, z: 5 }, 1340);
  assert.ok(atras.x <= 11 + 1e-9);
  // across the heading it follows the true body (steering mid-dash is not swallowed)
  const lado = desplazar(d, { x: 16, y: 0.3, z: 7 }, 1180);
  assert.ok(Math.abs(lado.z - 7) < 1e-9);
});

test("desplazar: a dash that went nowhere, or no duration, changes nothing", () => {
  const real = { x: 3, y: 0, z: 3 };
  assert.equal(desplazar({ tramo: { x0: 3, y0: 0, z0: 3, x1: 3, y1: 0, z1: 3 }, desde: 0, dur: 300 }, real, 100), real);
  assert.equal(desplazar({ tramo, desde: 0, dur: 0 }, real, 100), real);
});

test("the drawn speed never passes the peak the policy promises (sampled every frame at 60 Hz)", () => {
  const d = { tramo, desde: 0, dur: duracionMs(IMPULSO_M) };
  let antes = desplazar(d, fin, 0), max = 0;
  for (let t = 16; t <= d.dur + 32; t += 16) {
    const p = desplazar(d, fin, t);
    max = Math.max(max, Math.hypot(p.x - antes.x, p.z - antes.z) / 0.016);
    antes = p;
  }
  assert.ok(max <= picoMs(IMPULSO_M) * 1.02 && max < SALTO_MS, `${max} m/s`);
});

test("crearDeslizador: mine and others', delayed, expiring, and «reduce motion» leaves things as they were", () => {
  const g = crearDeslizador();
  const yo = { x: 16, y: 0.3, z: 5 }, otros = [{ id: 7, x: 16, y: 0.3, z: 5 }, { id: 8, x: 1, y: 0, z: 1 }];
  assert.equal(g.activo(), false);
  assert.equal(g.yo(yo, 0), yo, "nothing gliding: the same object, no allocation");
  assert.equal(g.otros(otros, 0), otros);
  g.poner("yo", tramo, 1000);
  g.poner(7, tramo, 1000, RETRASO_AJENO_MS);
  assert.equal(g.activo(), true);
  assert.ok(Math.abs((g.yo(yo, 1180) as { x: number }).x - 13) < 1e-9);
  const lista = g.otros(otros, 1050);
  assert.equal(lista[0].x, 10, "the other one waits its delay at the start");
  assert.equal(lista[1], otros[1], "a body that did not dash is the same object");
  assert.ok(lista[0].id === 7);
  assert.ok(Math.abs(g.otros(otros, 1100 + 180)[0].x - 13) < 1e-9);
  assert.deepEqual(g.yo(yo, 1400), yo);
  assert.deepEqual(g.otros(otros, 1500), otros);
  assert.equal(g.activo(), false, "finished glides are forgotten");
  g.poner("yo", tramo, 0, 0, true);
  assert.equal(g.activo(), false, "reduce motion: no glide at all");
  g.poner(9, tramo, 0); g.otros([], CADUCA_MS + 1);
  assert.equal(g.activo(), false, "an old glide is dropped");
});

test("the trail follows the body: an after-image lights when the body passes it, and the trail ends later", () => {
  const dur = duracionMs(IMPULSO_M);
  // with a glide
  for (let i = 0; i < FANTASMAS; i++) assert.equal(brillo(i, naceEn(i, dur) - 1, FANTASMAS, dur), 0, `image ${i} is dark before the body gets there`);
  const tiempos = Array.from({ length: FANTASMAS }, (_, i) => naceEn(i, dur));
  for (let i = 1; i < FANTASMAS; i++) assert.ok(tiempos[i] > tiempos[i - 1], "the body passes them in order");
  assert.ok(tiempos[0] > 0 && tiempos[FANTASMAS - 1] < dur, "all of them inside the glide");
  const m = Math.floor(FANTASMAS / 2);
  assert.ok(tiempos[1] - tiempos[0] > tiempos[m] - tiempos[m - 1], "the body is slow at the ends, so the images there are further apart in time");
  for (let i = 0; i < FANTASMAS; i++) {
    const b = brillo(i, naceEn(i, dur) + 70, FANTASMAS, dur);
    assert.ok(b > 0.5 && b <= 1, `image ${i} is lit once the body has been there a moment (${b})`);
    assert.equal(brillo(i, naceEn(i, dur) + vidaDe(i) + 1, FANTASMAS, dur), 0, "and fades out");
  }
  assert.equal(terminada(naceEn(FANTASMAS - 1, dur) + vidaDe(FANTASMAS - 1) - 1, FANTASMAS, dur), false);
  assert.equal(terminada(naceEn(FANTASMAS - 1, dur) + vidaDe(FANTASMAS - 1), FANTASMAS, dur), true);
  // without a glide («reduce motion»): as before, everything at once
  assert.equal(naceEn(3, 0), 0);
  assert.equal(brillo(3, 0), 1);
  assert.equal(brillo(3, 0, FANTASMAS, 0), 1);
  assert.equal(terminada(vidaDe(FANTASMAS - 1), FANTASMAS), true);
});

test("the page and the feature agree on the delay of someone else's glide", () => {
  assert.equal(RETRASO_FEATURE, RETRASO_AJENO_MS);
});

test("sound: the dash has a recipe, ~0.4 s, audible, with no clipping and no DC", () => {
  const s = generar("impulso", 0)!;
  assert.ok(s && s.datos.length > 0);
  const sr = s.sr ?? 22050;
  const seg = s.datos.length / sr;
  assert.ok(seg > 0.3 && seg < 0.6, `${seg} s`);
  let pico = 0, suma = 0;
  for (const v of s.datos) { pico = Math.max(pico, Math.abs(v)); suma += v; }
  assert.ok(pico > 0.1 && pico <= 1, `peak ${pico}`);
  assert.ok(Math.abs(suma / s.datos.length) < 0.01, "no DC");
  // a push at the start, then air that stays audible through the glide and dies away at the end
  const ventana = Math.floor(sr * 0.02), rms = (a: number) => { let t = 0; for (let k = a; k < Math.min(a + ventana, s.datos.length); k++) t += s.datos[k] * s.datos[k]; return Math.sqrt(t / ventana); };
  assert.ok(rms(Math.floor(sr * 0.16)) > 0.1 && rms(Math.floor(sr * 0.24)) > 0.1, "the air is audible while the body travels");
  assert.ok(rms(s.datos.length - ventana) < rms(Math.floor(sr * 0.12)) * 0.2, "and dies away");
});
