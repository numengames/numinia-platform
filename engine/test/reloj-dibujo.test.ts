import { test } from "node:test";
import assert from "node:assert/strict";
import { Object3D } from "three/webgpu";
import { crearRelojDibujo } from "../apps/plaza/reloj-dibujo.ts";
import { createPower } from "../packages/render/src/power.ts";
import { crearTeletransporte } from "../packages/render/src/teletransporte.ts";

const phone = { coarsePointer: true, saveData: false, deviceMemoryGB: 2, dpr: 3 };
const flat = { hidden: false, active: true, xr: false, congelado: false };

for (const hz of [30, 60, 120]) {
  test(`draw clock: two slow windows take about 4 s at ${hz} Hz`, () => {
    const power = createPower(phone);
    let free = 0, last = 0, changed = false;
    const clock = crearRelojDibujo(0, power, (now) => {
      free = now + 24; // no callback while the draw occupies the thread
      return 24;
    }, () => { changed = true; });
    for (let k = 1; k <= 20 * hz && !changed; k++) {
      const now = k * 1000 / hz;
      if (now < free) continue;
      clock.cuadro(now, now - last, flat);
      last = now;
    }
    assert.equal(power.scale, 0.85);
    assert.ok(last >= 4000 && last <= 4000 + 2 * 1000 / power.targetFps(true), `first drop at ${last} ms`);
    assert.ok(power.stats.draws >= 120 && power.stats.draws <= 122, `${power.stats.draws} draws`);
  });

  for (const tipo of ["sale", "llega"] as const) test(`draw clock: an isolated ${tipo} expires within one draw of real time at ${hz} Hz`, () => {
    const trip = () => {
      const t = crearTeletransporte({ world: new Object3D(), nivel: () => "D" });
      t.lanzar({ tipo, clave: 7, variante: 0, x: 0, y: 0, z: 0 });
      assert.ok(t.ocupado());
      return t;
    };
    // Same body clock with and without the cap. A distant observer need not see both ends of a trip.
    const capped = trip(), uncapped = trip(), power = createPower(phone);
    const clock = crearRelojDibujo(0, power, (_, seconds) => { capped.actualizar(seconds); return 0; }, () => {});
    let end = Infinity, reference = Infinity, last = 0;
    for (let k = 1; k <= 20 * hz && (capped.ocupado() || uncapped.ocupado()); k++) {
      const now = k * 1000 / hz, dt = now - last; last = now;
      uncapped.actualizar(dt / 1000);
      clock.cuadro(now, dt, flat);
      if (!uncapped.ocupado()) reference = Math.min(reference, now);
      if (!capped.ocupado()) end = Math.min(end, now);
    }
    assert.ok(Math.abs(end - reference) <= 1000 / power.targetFps(true), `${end} ms vs ${reference} ms uncapped`);
    assert.equal(capped.estado().ocultos, 0);
    if (hz > 30) assert.ok(power.stats.skipped > 0);
  });
}

test("draw clock: keep capped time from timestamp zero, clamp a stall, discard hidden time and hit pauses", () => {
  const power = createPower(phone), intervals: number[] = [];
  const clock = crearRelojDibujo(0, power, (_, seconds) => { intervals.push(seconds * 1000); return 0; }, () => {});
  clock.cuadro(0, 0, flat);
  assert.equal(clock.cuadro(10, 10, flat), null);
  clock.cuadro(34, 24, flat);
  clock.cuadro(1034, 250, flat);
  assert.equal(clock.cuadro(1134, 100, { ...flat, hidden: true }), null);
  clock.cuadro(2134, 250, flat);
  assert.equal(clock.cuadro(2184, 50, { ...flat, congelado: true }), null);
  clock.cuadro(2234, 50, flat);
  clock.cuadro(2284, 50, flat);
  clock.parar(); // visibility changed without a single hidden callback
  clock.cuadro(7284, 250, flat);
  assert.deepEqual(intervals, [0, 34, 250, 0, 0, 50, 0]);
});

test("draw clock: XR keeps callback time, bypasses the cap and leaves no time for the flat screen", () => {
  const power = createPower(phone), intervals: number[] = [];
  const clock = crearRelojDibujo(0, power, (_, seconds) => { intervals.push(seconds * 1000); return 24; }, () => {});
  clock.cuadro(0, 0, flat);
  clock.cuadro(10, 10, flat);
  clock.cuadro(18, 8, { ...flat, xr: true });
  clock.cuadro(26, 8, { ...flat, xr: true, hidden: true });
  assert.equal(power.stats.draws, 1);
  assert.equal(power.stats.ignorados, 2);
  clock.cuadro(1000, 250, flat);
  assert.deepEqual(intervals, [0, 8, 8, 0]);
});
