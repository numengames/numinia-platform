import { test } from "node:test";
import assert from "node:assert/strict";
import { nuevaPostura, seguirPostura, cuerpoDibujado } from "../packages/render/src/avatares-postura.ts";
import { nuevosApoyos, medidasDe, seguirApoyos, cicloDe, VUELO_PARTE } from "../packages/render/src/apoyos-trepar.ts";
import { nuevaTrepa, seguirTrepa } from "../packages/render/src/avatares-trepar.ts";

const size = medidasDe({ hombro: 1.35, anchoHombro: 0.17, brazo: 0.55, cadera: 0.9, anchoCadera: 0.09, pierna: 0.85, fondo: 0.33 });

test("the first stroke eases the torso with the arms; a shallow bed limits the resting draft", () => {
  const e = nuevaPostura();
  seguirPostura(e, 5, 0, 1, false);
  const rest = cuerpoDibujado(e, 0.9, 1.05, false, 0);
  seguirPostura(e, 5, 1, 1 / 60, false);
  const turn = cuerpoDibujado(e, 0.9, 1.05, false, 0).inclinar - rest.inclinar;
  console.log({ firstStrokeRad: turn, shallowHipM: rest.sube + 0.9 });
  assert.ok(turn > 0 && turn < 0.005);
  assert.ok(rest.sube >= 0);
  assert.ok(cuerpoDibujado(e, 0.9, 1.05, false, -1).sube < -0.2);
});

test("a leap out of the swim carries the hips with the simulated root instead of pinning them to water", () => {
  const e = nuevaPostura();
  seguirPostura(e, 5, 1, 1, false);
  const start = cuerpoDibujado(e, 0.9, 1.2, false).sube;
  seguirPostura(e, 0, 1, 1 / 60, false);
  const rise = 0.12 + cuerpoDibujado(e, 0.9, 1.08, false).sube - start;
  console.log({ exitRiseM: rise });
  assert.ok(rise > 0.11 && rise <= 0.12);
  seguirPostura(e, 0, 0, 1, false);
  assert.equal(cuerpoDibujado(e, 0.9, 0, false).sube, 0);
});

test("a leap from a shallow resting float keeps its bed correction until the pose fades", () => {
  const e = nuevaPostura();
  seguirPostura(e, 5, 0, 1, false);
  cuerpoDibujado(e, 0.9, 1.05, false, 0);
  seguirPostura(e, 0, 0, 1 / 60, false);
  assert.equal(cuerpoDibujado(e, 0.9, undefined, false, -0.12).sube, 0);
  seguirPostura(e, 0, 0, 1, false);
  assert.equal(e.flotacion, undefined);
});

test("a remote first seen traversing can acquire a face without an earlier ascent", () => {
  for (const fps of [30, 60, 90]) for (const sign of [-1, 1]) {
    const run = (vx: number, vz: number, airborne = true) => {
      const t = nuevaTrepa();
      for (let i = 0; i <= fps; i++) seguirTrepa(t, vx * i / fps, 1, vz * i / fps, 1 / fps, () => ({ sx: sign, sz: 0 }), airborne);
      return t;
    };
    const t = run(0, sign);
    assert.ok(t.activa, `missing traverse at ${fps} Hz`);
    assert.equal(t.filo, false);
    assert.ok(!run(0, sign, false).activa && !run(sign, 0).activa && !run(0, 0).activa && !run(0, 2).activa);
  }
});

test("traversing a lip alternates hands instead of sliding both along the edge", () => {
  const a = nuevosApoyos();
  let slips = 0, reaches = 0;
  for (let i = 0; i <= 120; i++) {
    const prev = a.limbs.map(l => ({ ...l }));
    seguirApoyos(a, i / 60, 1, 1 / 60, size, (_, h) => Math.min(2.4, h), 0);
    for (const [j, l] of a.limbs.slice(0, 2).entries()) {
      assert.equal(l.h, 2.4);
      if (i <= 60) continue;
      if (l.suelto) reaches++;
      else if (!prev[j].suelto && Math.abs(l.u - prev[j].u) > 1e-6) slips++;
    }
  }
  console.log({ slips, reaches });
  assert.equal(slips, 0);
  assert.ok(reaches > 0);
  for (let i = 0; i < 30; i++) seguirApoyos(a, 2, 1, 1 / 60, size, (_, h) => Math.min(2.4, h), 0);
  assert.ok(a.limbs.every(l => !l.suelto));
});

test("weight leaves centre with a soft start and stays over the supporting foot", () => {
  const a = nuevosApoyos();
  for (const s of [0, 0.05, 0.5]) {
    seguirApoyos(a, s * cicloDe(size) * VUELO_PARTE / 2, 1, 1 / 60, size, (_, h) => h, 0);
    if (s === 0.05) { console.log({ initialShiftM: a.cargaU }); assert.ok(Math.abs(a.cargaU) < 0.002); }
  }
  assert.ok(a.cargaU < -0.04 && !a.limbs[2].suelto);
});
