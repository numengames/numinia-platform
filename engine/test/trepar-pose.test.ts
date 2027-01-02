// TRE2: a body climbing a face is SEEN climbing (render/avatares-trepar.ts). The detector reads only what a page sees of a body (where it is drawn, frame by
// frame) plus the climbable face against it; here it is fed the real simulation's climb, jump and walk, and the numbers of the clip and the reach pose.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSim, spawnAvatar, step, setSolids, solidsFrom, trepablesFrom, setTrepar, getBody, setBody, caraTrepable, TREPAR_V, TICK_HZ, BTN_JUMP, BTN_TREPAR,
} from "../packages/sim/src/index.ts";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { TREPAR_MS, ENTRA_S, SUELTA_S, FUNDIDO_S, nuevaTrepa, seguirTrepa, ritmoDeTrepar, velocidadDeTrepar, rumboHaciaCara } from "../packages/render/src/avatares-trepar.ts";
import { POSTURA_TREPAR, posturaDeTrepar } from "../packages/render/src/postura-trepar.ts";
import { VELOCIDAD_M_S } from "../features/trepar/feature.ts";

const caraDeTrepar = caraTrepable; // what the page asks, in Q16.16 (client/Session.caraDeTrepar)

type Valores = [string, Record<string, unknown>][];
const caja = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, extra: Record<string, unknown> = {}) => ({ solido: true, bx0: x0, by0: y0, bz0: z0, bx1: x1, by1: y1, bz1: z1, ...extra });
const MUNDO: Valores = [["trepar:mundo", { activa: true }], ["b1", caja(5, 0, -2, 8, 3, 2, { trepable: true })]];
function mundo(valores: Valores) {
  const s = createSim(4, 9);
  const e = spawnAvatar(s, 0);
  setSolids(s, solidsFrom(valores));
  setTrepar(s, trepablesFrom(valores));
  setBody(s, e, { ...getBody(s, e), x: fx(4.6), y: 0, z: fx(0), vy: 0 });
  return { s, e };
}
const FPS = 60, DT = 1 / FPS;
type Pos = { x: number; y: number; z: number };
/** The body as a page draws it: the simulation's ticks (20 Hz) blended to every frame (60 Hz). */
function cuadros(s: ReturnType<typeof createSim>, e: number, ticks: number, mx: (t: number) => number, botones: (t: number) => number = () => 0): Pos[] {
  const out: Pos[] = [];
  let prev = getBody(s, e);
  for (let t = 0; t < ticks; t++) {
    step(s, Int32Array.from([e, mx(t), 0, botones(t)]));
    const cur = getBody(s, e);
    for (let f = 1; f <= FPS / TICK_HZ; f++) {
      const a = f / (FPS / TICK_HZ);
      out.push({ x: fxToFloat(prev.x + (cur.x - prev.x) * a), y: fxToFloat(prev.y + (cur.y - prev.y) * a), z: fxToFloat(prev.z + (cur.z - prev.z) * a) });
    }
    prev = cur;
  }
  return out;
}
/** Runs the detector over the frames; the face is asked of the same simulation the body lives in (what the page does). */
function ver(s: ReturnType<typeof createSim>, frames: Pos[], cara = (x: number, y: number, z: number) => caraDeTrepar(s, fx(x), fx(y), fx(z))) {
  const t = nuevaTrepa();
  const activa: boolean[] = [], pesos: number[] = [];
  let preguntas = 0;
  for (const f of frames) { seguirTrepa(t, f.x, f.y, f.z, DT, (x, y, z) => { preguntas++; return cara(x, y, z); }); activa.push(t.activa); pesos.push(t.peso); }
  return { t, activa, pesos, preguntas };
}

test("TRE2: the speed the detector looks for is the simulation's climbing speed, and the feature's", () => {
  assert.ok(Math.abs(fxToFloat(TREPAR_V) * TICK_HZ - TREPAR_MS) < 1e-3, `sim ${fxToFloat(TREPAR_V) * TICK_HZ} vs ${TREPAR_MS}`);
  assert.equal(TREPAR_MS, VELOCIDAD_M_S);
  assert.ok(velocidadDeTrepar(1.5) && velocidadDeTrepar(-1.5) && velocidadDeTrepar(1.2));
  assert.ok(!velocidadDeTrepar(0) && !velocidadDeTrepar(4) && !velocidadDeTrepar(0.8));
});

test("TRE2: the simulation's climb turns the pose on within half a second, faces the face, and the mantle onto the top turns it off", () => {
  const { s, e } = mundo(MUNDO);
  let corona = -1;
  const frames = cuadros(s, e, 80, (t) => (corona < 0 ? 127 : 0));
  // find the tick of the mantle: the first frame where y reaches the top
  corona = frames.findIndex((f) => f.y >= 3 - 1e-6);
  assert.ok(corona > 0, "the body reaches the top");
  const r = ver(s, frames);
  const primera = r.activa.indexOf(true);
  assert.ok(primera > 0 && primera * DT <= ENTRA_S + 0.2, `on after ${primera} frames`);
  assert.ok(r.pesos.some((p) => p === 1), "the pose reaches full weight");
  // on while it climbs the face, off when it is standing on top
  assert.ok(r.activa.slice(primera, Math.max(primera + 1, corona - 4)).every(Boolean), "stays on all the way up");
  assert.ok(!r.activa[r.activa.length - 1], "off once it stands on the top");
  assert.ok(!r.activa.slice(corona + Math.ceil(SUELTA_S * FPS) + 3).some(Boolean), "does not come back on top");
  assert.ok(Math.abs(r.t.rumbo - rumboHaciaCara(1, 0)) < 1e-9 && Math.abs(rumboHaciaCara(1, 0) - Math.PI / 2) < 1e-9, "the face is to the east (+x): rotation.y π/2");
});

test("TRE2: coming down a face (the stick pushed away) is climbing too, played backwards", () => {
  const { s, e } = mundo(MUNDO);
  const arriba = cuadros(s, e, 20, () => 127); // 1 s up: y ≈ 1.5
  assert.ok(getBody(s, e).y > fx(1.2));
  const abajo = cuadros(s, e, 14, () => -127, () => BTN_TREPAR); // the climb button held and the stick away from the face: down (without the button the body just walks off it)
  const r = ver(s, [...arriba, ...abajo]);
  assert.ok(r.activa[arriba.length + 6], "on while coming down");
  assert.ok(r.t.vy < -1, `going down: ${r.t.vy}`);
  assert.ok(ritmoDeTrepar(r.t, 0.667) < -0.8, `the clip runs backwards: ${ritmoDeTrepar(r.t, 0.667)}`);
});

test("TRE2: a jump beside a climbable face, a walk and a fall never show the pose", () => {
  // a jump from the spot beside the face (not pushing into it): rises at 7.75 m/s and slows, never a steady 1.5 m/s
  const salto = mundo(MUNDO);
  const f1 = cuadros(salto.s, salto.e, 30, () => 0, (t) => (t === 0 ? BTN_JUMP : 0));
  assert.ok(Math.max(...f1.map((p) => p.y)) > 1, "it did jump");
  assert.ok(!ver(salto.s, f1).activa.some(Boolean), "a jump is not a climb");
  // a walk along the face, and a fall past it from above
  const camina = mundo(MUNDO);
  setBody(camina.s, camina.e, { ...getBody(camina.s, camina.e), x: fx(4.6), z: fx(-3), y: 0 });
  const f2: Pos[] = [];
  for (let i = 0; i < 120; i++) f2.push({ x: 4.6, y: 0, z: -3 + i * 0.01 });
  assert.ok(!ver(camina.s, f2).activa.some(Boolean));
  const cae: Pos[] = [];
  let y = 3, v = 0;
  for (let i = 0; i < 120 && y > 0; i++) { v += 20 * DT; y = Math.max(0, y - v * DT); cae.push({ x: 4.6, y, z: 0 }); }
  const rc = ver(camina.s, cae);
  assert.ok(!rc.activa.some(Boolean), "a fall passes 1.5 m/s for a few frames only");
});

test("TRE2: a world without climbing (no faces) never even asks, and nothing turns on; a steady rise without a face is a lift, not a climb", () => {
  const sin = mundo([["b1", caja(5, 0, -2, 8, 3, 2, { trepable: true })]]); // the switch is off: trepablesFrom is null
  const frames: Pos[] = [];
  for (let i = 0; i < 90; i++) frames.push({ x: 4.6, y: i * DT * 1.5, z: 0 });
  const r = ver(sin.s, frames);
  assert.ok(!r.activa.some(Boolean), "switch off: no faces");
  const lift = ver(sin.s, frames, () => null);
  assert.ok(!lift.activa.some(Boolean) && lift.t.peso === 0);
  // standing still (a body that does not move) asks nothing: the face is looked up only at climbing speed
  const quieto = ver(sin.s, Array.from({ length: 60 }, () => ({ x: 4.6, y: 0, z: 0 })));
  assert.equal(quieto.preguntas, 0);
});

test("TRE2: one frame that jumps (a teleport, the mantle) ends the pose and the speed is not read across it", () => {
  const t = nuevaTrepa();
  const cara = () => ({ sx: 1, sz: 0 });
  let y = 0;
  for (let i = 0; i < 40; i++) { y += 1.5 * DT; seguirTrepa(t, 4.6, y, 0, DT, cara); }
  assert.ok(t.activa && t.peso === 1);
  seguirTrepa(t, 5.5, y + 0.8, 0, DT, cara);
  assert.ok(!t.activa, "gone from the face at once");
  assert.ok(t.peso < 1 && t.peso > 0, "the weight eases out");
  for (let i = 0; i < Math.ceil(FUNDIDO_S * FPS) + 1; i++) seguirTrepa(t, 5.5, y + 0.8, 0, DT, cara);
  assert.equal(t.peso, 0);
});

test("TRE2: the clip runs one cycle per metre of face (0.667 s at the climbing speed), backwards coming down, still while hanging", () => {
  const t = nuevaTrepa();
  t.vy = 1.5; assert.ok(Math.abs(ritmoDeTrepar(t, 0.667) - 1) < 0.01);
  t.vy = 0.75; assert.ok(Math.abs(ritmoDeTrepar(t, 0.667) - 0.5) < 0.01);
  t.vy = -1.5; assert.ok(Math.abs(ritmoDeTrepar(t, 0.667) + 1) < 0.01);
  t.vy = 0.01; assert.equal(ritmoDeTrepar(t, 0.667), 0);
  t.vy = 9; assert.equal(ritmoDeTrepar(t, 0.667), 2, "capped");
});

test("TRE2: the reach pose swaps sides every half cycle: the arm that is highest goes with the opposite knee raised", () => {
  const a = posturaDeTrepar(0.25), b = posturaDeTrepar(0.75);
  const cerca = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-9, `${x} vs ${y}`);
  cerca(a.izquierda.brazo, POSTURA_TREPAR.brazoAlto);
  cerca(a.derecha.brazo, POSTURA_TREPAR.brazoBajo);
  cerca(a.derecha.muslo, POSTURA_TREPAR.musloAlto); // left arm up, right knee up
  cerca(a.izquierda.muslo, POSTURA_TREPAR.musloBajo);
  assert.ok(Math.abs(a.izquierda.brazo - b.derecha.brazo) < 1e-9 && Math.abs(a.derecha.rodilla - b.izquierda.rodilla) < 1e-9, "the second half is the mirror");
  for (const f of [0, 0.1, 0.5, 0.9]) { const p = posturaDeTrepar(f); for (const l of [p.izquierda, p.derecha]) assert.ok(l.brazo >= POSTURA_TREPAR.brazoBajo - 1e-9 && l.brazo <= POSTURA_TREPAR.brazoAlto + 1e-9); }
});

test("TRE2: the climbable face against a body, as the page asks it (Q16.16 in, the direction into the face out)", () => {
  const { s } = mundo(MUNDO);
  const c = caraDeTrepar(s, fx(4.6), fx(1), fx(0));
  assert.ok(c && c.sx === 1 && c.sz === 0, "the face is to the east");
  assert.equal(caraDeTrepar(s, fx(0), fx(1), fx(0)), null, "far from it");
  const off = mundo([["b1", caja(5, 0, -2, 8, 3, 2, { trepable: true })]]);
  assert.equal(caraDeTrepar(off.s, fx(4.6), fx(1), fx(0)), null, "the world's switch is off");
});

test("TRE2: a slow page (a loaded phone, 2 frames a second) still sees a remote body climbing, and a teleport is still no climb", () => {
  const t = nuevaTrepa();
  const cara = () => ({ sx: 1, sz: 0 });
  let y = 0;
  for (let i = 0; i < 6; i++) { y += 1.5 * 0.5; seguirTrepa(t, 4.6, y, 0, 0.5, cara); }
  assert.ok(t.activa, "0.75 m per frame is a climb, not a jump");
  seguirTrepa(t, 4.6, y + 3, 0, 0.5, cara);
  assert.ok(!t.activa, "3 m in one frame is a teleport");
});
