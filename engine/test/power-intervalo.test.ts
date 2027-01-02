import { test } from "node:test";
import assert from "node:assert/strict";
import { crearRelojDibujo } from "../apps/plaza/reloj-dibujo.ts";
import { createPower } from "../packages/render/src/power.ts";

// A04-M1: the governor also looks at the real time between draws. Simulated clock through the page's own draw gate.
const phone = { coarsePointer: true, saveData: false, deviceMemoryGB: 4, dpr: 3 };
type Opc = { hidden?: boolean; active?: boolean };

/** A device whose draw costs 3 ms of CPU and whose next callback comes `espera(scale)` ms later. */
function aparato(power = createPower(phone)) {
  const cambios: { t: number; escala: number }[] = [];
  let t = 0, antes = 0;
  const reloj = crearRelojDibujo(0, power, () => 3, () => { cambios.push({ t, escala: power.scale }); power.paron(2); });
  return {
    power, cambios,
    correr(ms: number, espera: (escala: number) => number, o: Opc = {}) {
      for (const fin = t + ms; t < fin; t += espera(power.scale)) {
        reloj.cuadro(t, t - antes, { hidden: !!o.hidden, active: o.active ?? true, xr: false, congelado: false });
        antes = t;
      }
    },
  };
}
const gpu = (msAPlena: number) => (s: number) => Math.max(1000 / 60, msAPlena * s * s);

test("1: 3 ms of CPU and draws every 66 ms under a 30 fps cap: the scale leaves 1 within 6 s", () => {
  const a = aparato();
  a.correr(6000, gpu(66));
  assert.ok(a.cambios.length >= 1 && a.cambios[0].t <= 6000 && a.cambios[0].escala < 1, JSON.stringify(a.cambios));
});

test("1b: while the lower scale helps it stays down and does not swing", () => {
  const a = aparato();
  a.correr(120000, gpu(66));
  assert.ok(a.power.scale < 1);
  const tarde = a.cambios.filter((c) => c.t > 60000);
  assert.equal(tarde.length, 0, JSON.stringify(a.cambios));
});

test("2: when lowering does not improve the interval, the scale comes back and stays", () => {
  const a = aparato();
  a.correr(180000, () => 66);
  assert.deepEqual(a.cambios.map((c) => c.escala), [0.85, 1]);
  assert.equal(a.power.stats.techo, 1);
});

test("3: a hidden tab, resting between draws and a low fps cap are not stutter", () => {
  const oculta = aparato();
  for (let i = 0; i < 40; i++) { oculta.correr(500, () => 1000 / 60); oculta.correr(1000, () => 1000, { hidden: true }); }
  const reposo = aparato();
  for (let i = 0; i < 40; i++) { reposo.correr(700, () => 1000 / 60); reposo.correr(3000, () => 1000 / 60, { active: false }); }
  reposo.correr(20000, () => 1000 / 60, { active: false });
  const tope = aparato();
  tope.power.setMaxFps(10);
  tope.correr(60000, () => 1000 / 60);
  const lenta = aparato(); // a 75 Hz screen under the 30 fps cap: intervals alternate 27 and 40 ms
  lenta.correr(60000, () => 1000 / 75);
  for (const [n, a] of Object.entries({ oculta, reposo, tope, lenta })) assert.equal(a.cambios.length, 0, `${n}: ${JSON.stringify(a.cambios)}`);
});
