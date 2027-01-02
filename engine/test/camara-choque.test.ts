// G17: walking past thin obstacles behind the avatar (posts, trees, railings) must not make the camera pump in and out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearOrbita, CAMARA, type Pose } from "../packages/render/src/camara-orbita.ts";

const pose = (): Pose => ({ x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, dentro: false });
const poste = (x: number): number[] => [x - 0.1, 0, 3, x + 0.1, 6, 3.2]; // a thin post 3 m behind the path (+z)

/** Walk sideways (-x) at `v` m/s past posts every `cada` m, at 60 Hz; returns the camera-to-avatar distance of every frame. */
function pasear(v: number, cada: number, n: number, cajas = Array.from({ length: n }, (_, i) => poste(-cada * i))): number[] {
  const o = crearOrbita();
  o.orbitar(0, -CAMARA.inicio.pitch);
  o.paredes(cajas.flat());
  const pies = { x: 0, y: 0, z: 0 }, p = pose(), d: number[] = [];
  for (let i = 0; i < 120; i++) { o.seguir(0); o.paso(1 / 60); o.pose(pies, p); }
  while (pies.x > -cada * (n - 1)) {
    pies.x -= v / 60;
    o.seguir(0); o.paso(1 / 60); o.pose(pies, p);
    d.push(Math.hypot(p.x - pies.x, p.z - pies.z));
  }
  return d;
}
const vaivenes = (d: number[]) => { let r = 0, u = 0; for (let i = 1; i < d.length; i++) { const s = d[i] - d[i - 1]; if (Math.abs(s) > 1e-4) { if (u && Math.sign(s) !== Math.sign(u)) r++; u = s; } } return r; };

test("G17: a row of posts passed at a walk pulls the camera in once, with no pulse per post", () => {
  const d = pasear(2, 1.5, 20);
  assert.ok(vaivenes(d) <= 2, `reversals ${vaivenes(d)}`);
});

test("G17: a row of posts passed at a run does the same", () => {
  const d = pasear(6, 1.5, 30);
  assert.ok(vaivenes(d) <= 2, `reversals ${vaivenes(d)}`);
});

test("G17: the camera never sits behind a post it has just passed (the pull-in is still at once)", () => {
  const o = crearOrbita();
  o.orbitar(0, -CAMARA.inicio.pitch);
  o.paredes(poste(0));
  const p = o.pose({ x: 0, y: 0, z: 0 }, pose());
  assert.ok(p.z <= 3 - CAMARA.choque.radio + 1e-6, `z ${p.z}`);
});

test("G17: with nothing left to hit, the camera waits `espera` seconds and then backs out", () => {
  const o = crearOrbita();
  o.orbitar(0, -CAMARA.inicio.pitch);
  o.paredes(poste(0));
  const pies = { x: 0, y: 0, z: 0 }, p = pose();
  for (let i = 0; i < 120; i++) { o.paso(1 / 60); o.pose(pies, p); } // settled against the post
  const cerca = p.z;
  o.paredes([]);
  const frames = Math.floor(CAMARA.choque.espera * 60) - 2;
  for (let i = 0; i < frames; i++) { o.paso(1 / 60); o.pose(pies, p); assert.equal(p.z, cerca, `still in at frame ${i}`); }
  for (let i = 0; i < 90; i++) { o.paso(1 / 60); o.pose(pies, p); }
  assert.ok(p.z > cerca + 1, `backed out: ${p.z}`);
});

test("G17: a teleport does not keep the old wall's wait", () => {
  const o = crearOrbita();
  o.orbitar(0, -CAMARA.inicio.pitch);
  o.paredes(poste(0));
  const p = pose();
  o.pose({ x: 0, y: 0, z: 0 }, p);
  const cerca = Math.hypot(p.x, p.z);
  o.paredes([]);
  const lejos = { x: 30, y: 0, z: 0 };
  o.pose(lejos, p);                               // the teleport frame: far from anything
  for (let i = 0; i < 12; i++) { o.paso(1 / 60); o.pose(lejos, p); }
  assert.ok(Math.hypot(p.x - lejos.x, p.z - lejos.z) > cerca + 0.2, "it is already backing out 0.2 s after the jump");
});
