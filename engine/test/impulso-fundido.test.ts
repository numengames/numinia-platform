// impulso-fundido + voltereta-adelanto (DSH3): the dash fades the drawn body (a blink), and the roll is drawn ahead of the server's push without a snap.
import { test } from "node:test";
import assert from "node:assert/strict";
import { OPACIDAD_MIN, OPACIDAD_MIN_QUIETO, QUIETO_MS, crearFundidor, opacidadCuerpo } from "../packages/render/src/impulso-fundido.ts";
import { duracionMs } from "../packages/render/src/impulso-deslizar.ts";
import { ADELANTO_MAX_M, DECAE, ESPERA_MS, FUNDE_MS, RECORRIDO_M, SIGUE_M_S, TICK_MS, crearAdelanto, recorrido } from "../apps/plaza/voltereta-adelanto.ts";
import { VOLTERETA_M } from "../features/voltereta/feature.ts";
import { EMPUJE_M_S } from "../features/voltereta/server.ts";

test("fundido: the body fades out as the dash leaves, holds, and is solid again when it lands", () => {
  const dur = duracionMs(6);
  assert.equal(opacidadCuerpo(0, dur), 1); assert.equal(opacidadCuerpo(-5, dur), 1);
  assert.ok(opacidadCuerpo(dur * 0.1, dur) < 1 && opacidadCuerpo(dur * 0.1, dur) > OPACIDAD_MIN, "going down");
  assert.equal(opacidadCuerpo(dur * 0.4, dur), OPACIDAD_MIN, "held");
  assert.ok(opacidadCuerpo(dur * 0.8, dur) > OPACIDAD_MIN && opacidadCuerpo(dur * 0.8, dur) < 1, "coming back");
  assert.equal(opacidadCuerpo(dur, dur), 1); assert.equal(opacidadCuerpo(dur * 3, dur), 1);
  assert.ok(OPACIDAD_MIN > 0, "a ghost, never gone: you keep seeing where you are");
});

test("fundido: «reduce motion» is a short gentle dip, never the full fade", () => {
  let min = 1;
  for (let t = 0; t <= QUIETO_MS; t += 5) min = Math.min(min, opacidadCuerpo(t, 360, true));
  assert.ok(min >= OPACIDAD_MIN_QUIETO - 1e-9 && min < 1); assert.ok(OPACIDAD_MIN_QUIETO > OPACIDAD_MIN);
  assert.equal(opacidadCuerpo(QUIETO_MS, 360, true), 1);
  assert.equal(opacidadCuerpo(100, 0), opacidadCuerpo(100, 360, true), "a body that does not glide dips the same way");
});

test("fundido: one fade per body, restored at its end, nothing alive when idle; short dashes do not fade", () => {
  const f = crearFundidor(), visto: [string, number][] = [];
  const ap = (k: number | "yo", a: number) => visto.push([String(k), a]);
  assert.equal(f.activo(), false);
  f.poner("yo", 0.3, 0, 120); assert.equal(f.activo(), false, "too short");
  f.poner("yo", 6, 1000, 360); f.poner(7, 6, 1000, 360, 100);
  assert.equal(f.activo(), true);
  f.cuadro(1050, ap);
  assert.deepEqual(visto.map((v) => v[0]), ["yo"], "the other one has not started (it waits 100 ms)");
  assert.ok(visto[0][1] < 1);
  visto.length = 0; f.cuadro(1200, ap);
  assert.equal(visto.length, 2);
  visto.length = 0; f.cuadro(1400, ap);
  assert.deepEqual(visto.find((v) => v[0] === "yo"), ["yo", 1], "restored");
  visto.length = 0; f.cuadro(1500, ap);
  assert.deepEqual(visto.find((v) => v[0] === "7"), ["7", 1]);
  assert.equal(f.activo(), false);
});

test("adelanto: the curve is the push's own (3 m, tick by tick)", () => {
  let v = EMPUJE_M_S, suma = 0;
  for (let i = 0; i < 400; i++) { suma += v * (TICK_MS / 1000); v *= DECAE; }
  assert.ok(Math.abs(suma - RECORRIDO_M) < 0.02, `the push carries ${suma} m`);
  assert.equal(RECORRIDO_M, VOLTERETA_M);
  assert.equal(recorrido(0), 0); assert.ok(Math.abs(recorrido(100000) - RECORRIDO_M) < 1e-9);
  assert.ok(Math.abs(recorrido(TICK_MS) - EMPUJE_M_S * (TICK_MS / 1000) * 1) < 0.2, "the first tick is the first step");
});

const real = (x: number, z = 0) => ({ x, y: 0, z });

test("adelanto: the body is drawn ahead while the server's push has not come, never more than the cap", () => {
  const a = crearAdelanto();
  assert.equal(a.activo(), false); assert.equal(a.yo(real(5), 0)?.x, 5);
  a.poner(127, 0, real(0), 1000);
  const d100 = a.yo(real(0), 1100) as { x: number }; assert.ok(d100.x > 0.3 && d100.x <= ADELANTO_MAX_M, `${d100.x}`);
  const d400 = a.yo(real(0), 1400) as { x: number }; assert.equal(d400.x, ADELANTO_MAX_M);
  assert.equal((a.yo(real(0), 1100) as { z: number }).z, 0);
});

test("adelanto: it hands over to the true body without a jump, while both move", () => {
  const a = crearAdelanto();
  a.poner(0, 100, real(0, 0), 0); // heading +z
  let previo = NaN; const lag = 120;
  for (let t = 0; t <= 1600; t += 16) {
    const z = recorrido(Math.max(0, t - lag)); // the true body follows the same curve, a round trip late
    const dibujado = (a.yo(real(0, z), t) as { z: number }).z;
    assert.ok(dibujado >= z - 1e-9, "never behind the true body");
    if (!Number.isNaN(previo)) assert.ok(Math.abs(dibujado - previo) < 0.35, `no snap at ${t} ms: ${previo} → ${dibujado}`); // 0.35 m per 16 ms frame: well under the 7.5 m/s push (0.12 m)+ the handover
    previo = dibujado;
  }
  assert.equal(a.activo(), false, "over");
  assert.equal((a.yo(real(0, 3), 2000) as { z: number }).z, 3);
});

test("adelanto: a roll the server refuses (the true body never moves) is pulled back softly, then gone", () => {
  const a = crearAdelanto();
  a.poner(127, 0, real(0), 0);
  assert.ok((a.yo(real(0), ESPERA_MS - 10) as { x: number }).x > 0.5);
  let previo = (a.yo(real(0), ESPERA_MS + 1) as { x: number }).x;
  for (let t = ESPERA_MS + 17; t <= ESPERA_MS + FUNDE_MS + 400; t += 16) {
    const x = (a.yo(real(0), t) as { x: number }).x;
    assert.ok(x <= previo + 1e-9 && previo - x < 0.3, `soft at ${t}`); previo = x;
  }
  assert.equal(previo, 0); assert.equal(a.activo(), false);
});

test("adelanto: no heading, no effect; the true position is never altered", () => {
  const a = crearAdelanto(); a.poner(0, 0, real(0), 0); assert.equal(a.activo(), false);
  a.poner(50, 0, real(0), 0);
  const r = real(0, 1); const d = a.yo(r, 50) as { x: number; y: number; z: number };
  assert.deepEqual(r, { x: 0, y: 0, z: 1 }); assert.ok(d !== r && d.z === 1 && d.y === 0);
});

test("adelanto: the true body arrives in steps (10 Hz snapshots): the drawn body never moves faster than the follow speed", () => {
  const a = crearAdelanto();
  a.poner(0, 100, real(0, 0), 0);
  let previo = 0, max = 0, fin = 0;
  for (let t = 16; t <= 2000; t += 16) {
    const z = recorrido(Math.floor(Math.max(0, t - 100) / 100) * 100); // snapshots every 100 ms: the true body is a staircase
    const d = (a.yo(real(0, z), t) as { z: number }).z;
    if (!a.activo()) { fin = d - z; break; } // from here the true body is drawn as it is
    max = Math.max(max, Math.abs(d - previo) / 0.016); previo = d;
  }
  assert.ok(max <= SIGUE_M_S + 0.01, `${max.toFixed(1)} m/s`);
  assert.ok(Math.abs(fin) < 1e-9 && !a.activo(), "ends on the true body");
});
