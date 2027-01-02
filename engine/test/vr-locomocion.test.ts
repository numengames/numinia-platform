// VRL1: VR locomotion, the pure parts: the run is the stick held at its edge (vr-correr.ts), which stick walks (vr-direccion.ts),
// all 8 directions follow the heading, and the controls sheet says what the code does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearCorrerVR, CORRER_UMBRAL, CORRER_SOSTIEN, CORRER_ESPERA_S } from "../packages/render/src/vr-correr.ts";
import { empujeEnMundo, rumboDeYaw, palancasDeMando } from "../packages/render/src/vr-direccion.ts";
import { pasoVR, CORRER_VR, ANDAR_VR } from "../packages/render/src/vr-paso.ts";
import { LINEAS_MANDOS } from "../apps/plaza/xr-mandos.ts";
import { codigo } from "./util/fuente.ts";

const DT = 1 / 72; // a headset frame

function corre(c: ReturnType<typeof crearCorrerVR>, empuje: number, segundos: number): number {
  let ultimo = -1; // seconds at which it started running (-1: never)
  for (let t = 0; t < segundos; t += DT) if (c.paso(DT, empuje) && ultimo < 0) ultimo = t + DT;
  return ultimo;
}

test("run: the edge held 0.3 s runs, not before", () => {
  const c = crearCorrerVR();
  const cuando = corre(c, 1, 1);
  assert.ok(cuando >= CORRER_ESPERA_S - 1e-9 && cuando < CORRER_ESPERA_S + 2 * DT, `starts at ${cuando}`);
  assert.equal(crearCorrerVR().paso(0.29, CORRER_UMBRAL), false, "0.29 s is not enough");
});

test("run: a push short of the edge never runs, however long", () => {
  const c = crearCorrerVR();
  assert.equal(corre(c, CORRER_UMBRAL - 0.01, 10), -1);
  assert.equal(c.corriendo, false);
});

test("run: a brush of the edge (under 0.3 s) is forgotten when the push falls away", () => {
  const c = crearCorrerVR();
  c.paso(0.25, 1); c.paso(0.01, 0.5); // fell under the edge: the clock restarts
  assert.equal(c.paso(0.25, 1), false);
  assert.equal(c.paso(0.1, 1), true, "0.35 s in a row now");
});

test("run: it holds down to 0.7 and stops under it; a new run needs the edge and 0.3 s again", () => {
  const c = crearCorrerVR();
  corre(c, 1, 1);
  assert.equal(c.paso(DT, CORRER_SOSTIEN), true, "0.7 still runs (the push wobbles around the gate)");
  assert.equal(c.paso(DT, CORRER_SOSTIEN - 0.01), false, "under 0.7 walks");
  assert.equal(c.paso(DT, 0.8), false, "0.8 does not start a run");
  assert.equal(c.paso(DT, 1), false, "and the edge needs its 0.3 s again");
});

test("run: let go and reset end it; bad numbers never run", () => {
  const c = crearCorrerVR();
  corre(c, 1, 1);
  assert.equal(c.paso(DT, 0), false);
  corre(c, 1, 1); c.reiniciar();
  assert.equal(c.corriendo, false);
  assert.equal(c.paso(NaN, NaN), false);
  assert.equal(c.paso(1, Infinity), false, "an infinite push is not a number the stick gives: it never runs, never throws");
});

test("run: pasoVR obeys the held-edge decision; without it the instant edge of before is kept", () => {
  const corriendo = pasoVR(0, -0.6, 1, 2, 6, true), andando = pasoVR(0, -1, 1, 2, 6, false), antes = pasoVR(0, -1, 1, 2, 6);
  assert.equal(corriendo.correr, true);
  assert.ok(Math.abs(Math.hypot(corriendo.mx, corriendo.mz) * 6 - CORRER_VR) < 0.05, "running = 4 m/s whatever the push length");
  assert.equal(andando.correr, false);
  assert.ok(Math.hypot(andando.mx, andando.mz) * 2 <= ANDAR_VR + 0.05, "a full push NOT held walks at 1.5 m/s");
  assert.equal(antes.correr, true, "no decision given: the old edge (full push runs at once)");
});

test("direction: every one of the 8 directions goes where the head says, at any head yaw", () => {
  for (const yawGrados of [0, 30, 90, 135, 180, -60, 270]) {
    const yaw = (yawGrados * Math.PI) / 180, [fx, fz] = rumboDeYaw(yaw), [rx, rz] = [-fz, fx];
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4, sx = Math.sin(ang), sy = -Math.cos(ang); // k = 0 up (forward), 2 right, 4 back, 6 left
      const [mx, mz] = empujeEnMundo(sx, sy, [fx, fz]);
      const ex = fx * Math.cos(ang) + rx * Math.sin(ang), ez = fz * Math.cos(ang) + rz * Math.sin(ang);
      assert.ok(Math.abs(mx - ex) < 1e-9 && Math.abs(mz - ez) < 1e-9, `yaw ${yawGrados}° dir ${k}: (${mx},${mz}) vs (${ex},${ez})`);
      assert.ok(Math.abs(Math.hypot(mx, mz) - 1) < 1e-9, "a unit push stays unit in every direction");
    }
  }
});

test("sticks: left walks and right turns; with no left controller the right one walks and nothing turns", () => {
  const norma = palancasDeMando(true, true, [0.2, -0.5], [0.9, -0.4]);
  assert.deepEqual(norma, { mover: [0.2, -0.5], girar: [0.9, -0.4] });
  const solaDerecha = palancasDeMando(false, true, [0, 0], [-0.3, 0.8]);
  assert.deepEqual(solaDerecha, { mover: [-0.3, 0.8], girar: [0, 0] });
  const sinNada = palancasDeMando(false, false, [0, 0], [0, 0]);
  assert.deepEqual(sinNada, { mover: [0, 0], girar: [0, 0] });
  const soloIzq = palancasDeMando(true, false, [0.4, 0.4], [0, 0]);
  assert.deepEqual(soloIzq, { mover: [0.4, 0.4], girar: [0, 0] });
});

test("the controls sheet says the left stick walks any way, the edge runs and the right stick turns (es + en), and A/X jump", () => {
  const l = LINEAS_MANDOS.join("\n");
  assert.match(l, /Left: walk, edge held: run · right: turn/);
  assert.match(l, /A or X: jump/);
  const VR = readFileSync(new URL("../packages/render/src/vr.ts", import.meta.url), "utf8");
  assert.match(VR, /correrEdge\.paso\(dtSeconds/, "the page's run is the held-edge tracker");
  assert.match(VR, /buttons\[4\] = A\/X/, "A/X (buttons[4]) is the jump");
  assert.doesNotMatch(codigo("packages/render/src/vr.ts"), /buttons\??\.?\[3\]/, "vr.ts never reads the thumbstick click: the dash lives there");
});
