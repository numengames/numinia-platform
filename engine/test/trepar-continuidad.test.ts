import { test } from "node:test";
import assert from "node:assert/strict";
import { medidasDe, nuevosApoyos, seguirApoyos } from "../packages/render/src/apoyos-trepar.ts";
import { recorrer, medir, manosEnBorde, PISO } from "./util/recorrido-46.ts";
import { CAMARA } from "../packages/render/src/camara-orbita.ts";

const size = medidasDe({ hombro: 1.35, anchoHombro: 0.17, brazo: 0.55, cadera: 0.9, anchoCadera: 0.09, pierna: 0.85, fondo: 0.33 });

test("planted targets stay fixed from the catch through both changes of direction", () => {
  let slips = 0;
  for (const hz of [30, 60, 90]) for (const sign of [-1, 1]) {
    const a = nuevosApoyos();
    for (let i = 0; i <= 3 * hz; i++) {
      const time = i / hz, u = sign * Math.min(1.5, Math.max(0, time - 0.5));
      const y = 1 + 1.5 * (Math.min(time, 0.5) + Math.max(0, time - 2));
      const prev = a.limbs.map(l => ({ ...l }));
      seguirApoyos(a, u, y, 1 / hz, size, (_, h) => Math.min(3.1, h), 0);
      assert.ok(a.limbs.filter(l => !l.suelto).length >= 2);
      a.limbs.forEach((l, j) => {
        if (i && !l.suelto && !prev[j].suelto && Math.hypot(l.u - prev[j].u, l.h - prev[j].h) > 1e-6) slips++;
      });
    }
  }
  assert.equal(slips, 0);
});

test("jump to wall, traverse, pull over, descend and swim in one session", async () => {
  const frames = await recorrer("nomad", { saltoAPared: true });
  const side = frames.filter(f => f.fase === "traverse");
  const top = frames.filter(f => f.fase === "top");
  const drop = Math.max(...top.map(f => f.y + CAMARA.ojo - f.camara));
  const catchFrame = side.findIndex(f => f.trepando);
  const measurements = medir(frames);
  // After the catch seam, measure the steadier hand and foot in world space.
  let worst = 0;
  for (let i = catchFrame + 16; i < side.length; i++) {
    const now = side[i], before = side[i - 1];
    const drift = (j: number) => Math.hypot(now.x - before.x + now.rel[j][0] - before.rel[j][0],
      now.y - before.y + now.rel[j][1] - before.rel[j][1], now.z! - before.z! + now.rel[j][2] - before.rel[j][2]);
    worst = Math.max(worst, Math.min(drift(2), drift(3)), Math.min(drift(4), drift(5)));
  }
  console.log({ frames: frames.length, drop, lipCm: manosEnBorde(frames), catchFrame, worst, traverse: measurements.find(f => f.fase === "traverse"), top: measurements.find(f => f.fase === "top") });
  assert.ok(frames.some(f => f.fase === "wall jump" && f.y > PISO + 0.1));
  // The jump is still rising for two ticks; only a sustained traverse qualifies.
  assert.ok(side.at(-1)!.z! - side[0].z! > 1.45 && catchFrame >= 0 && catchFrame <= 15);
  assert.ok(side.slice(catchFrame).every(f => f.trepando));
  assert.ok(worst < 0.001, `support drift ${worst} m`);
  assert.ok(frames.at(-1)!.postura === 5 && manosEnBorde(frames) < 10);
  assert.ok(drop > 0.25);
  for (const f of measurements) assert.ok(f.camaraTiron_cm < 4 && f.salto_cm < (f.fase === "traverse" ? 15 : 32), JSON.stringify(f));
});
