// MIS-046: one continuous body: run, jump, crawl, climb, over a wall, down the other side and into the water, with no cut in the pose or the camera.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearOrbita } from "../packages/render/src/camara-orbita.ts";
import { COSTURA_S, coser, descoser, olvidarCostura, ponerCostura } from "../packages/render/src/postura-costura.ts";
import { rematar } from "../packages/render/src/remate-trepar.ts";
import type { Copia } from "../packages/render/src/avatares-vrm.ts";
import { recorrer, transiciones, medir, manosEnBorde, HUESOS, type Cuadro } from "./util/recorrido-46.ts";

const FPS = 1 / 60;
function cuerpo() {
  const hips = new THREE.Object3D(), arm = new THREE.Object3D();
  hips.add(arm);
  const c = { humanoid: { getNormalizedBoneNode: (n: string) => (n === "hips" ? hips : n === "leftUpperArm" ? arm : null) } } as unknown as Copia;
  return { hips, arm, c };
}
const giro = (rad: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rad);

test("the seam: starts at the pose drawn last, ends at the new one, never steps, and gives the bones back", () => {
  const { arm, hips, c } = cuerpo();
  arm.quaternion.copy(giro(2)); hips.position.y = 1;
  coser(c);
  let antes = arm.quaternion.clone(), cuadros = 0, sigue = true;
  while (sigue && cuadros < 60) {
    descoser(c);
    arm.quaternion.identity(); hips.position.y = 0.4; // what the new pose says, every frame
    sigue = ponerCostura(c, FPS); cuadros++;
    assert.ok(antes.angleTo(arm.quaternion) < 0.3, `frame ${cuadros}: ${antes.angleTo(arm.quaternion)} rad`);
    antes = arm.quaternion.clone();
  }
  assert.ok(Math.abs(cuadros - COSTURA_S * 60) <= 1, `${cuadros} frames`);
  assert.ok(arm.quaternion.angleTo(new THREE.Quaternion()) < 1e-6 && hips.position.y === 0.4);
  coser(c); arm.quaternion.copy(giro(1)); ponerCostura(c, FPS); descoser(c);
  assert.ok(arm.quaternion.angleTo(giro(1)) < 1e-6, "undone: the pose as it was without the seam");
});

test("a seam inside a seam goes on from what was drawn; a body back in the pool forgets it", () => {
  const { arm, c } = cuerpo();
  arm.quaternion.copy(giro(1.5)); coser(c);
  arm.quaternion.identity(); for (let i = 0; i < 5; i++) { descoser(c); arm.quaternion.identity(); ponerCostura(c, FPS); }
  const dibujado = arm.quaternion.clone();
  coser(c); descoser(c); arm.quaternion.copy(giro(-1)); ponerCostura(c, FPS);
  assert.ok(dibujado.angleTo(arm.quaternion) < 0.1, `${dibujado.angleTo(arm.quaternion)} rad`);
  olvidarCostura(c);
  assert.equal(ponerCostura(c, FPS), false);
});

test("a body turned at once is still drawn facing where it was", () => {
  const { hips, c } = cuerpo();
  coser(c, Math.PI); ponerCostura(c, 0);
  const mira = new THREE.Vector3(0, 0, 1).applyQuaternion(hips.quaternion).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // the root has turned half a turn
  assert.ok(mira.z > 0.999, `z ${mira.z}`);
});

test("the push over the edge depends on the place only, with no step along it", () => {
  const t = { hombro: 1.35, cadera: 0.9, brazo: 0.55, pie: 0.09 };
  assert.equal(rematar(2, -0.42, 0.42, t).inclina, 0, "far under the edge it climbs as always");
  let a = rematar(1, -0.42, 0.42, t);
  const paso = (falta: number, dentro: number) => {
    const b = rematar(falta, dentro, 0.42, t);
    assert.ok(Math.abs(b.inclina - a.inclina) < 0.06 && Math.abs(b.baja - a.baja) < 0.06 && b.pies.every((p, i) => Math.abs(p - a.pies[i]) < 0.12), `at ${falta}, ${dentro}`);
    a = b;
  };
  for (let y = 1; y >= 0; y -= 0.025) paso(y, -0.42);
  assert.ok(a.inclina > 0.5 && a.baja > 0.1, "leaning on its hands");
  for (let d = -0.42; d <= 0.9; d += 0.02) paso(0, d);
  assert.ok(a.inclina < 0.01 && a.baja < 0.01 && a.pies.every((p) => p === 0), "up on its feet");
});

test("the camera's drop starts and ends with no kick, also when it changes its mind half way", () => {
  const o = crearOrbita(), pies = { x: 0, y: 0, z: 0 };
  let y = o.pivote(pies).y, v = 0;
  for (let i = 0; i < 300; i++) {
    if (i === 0) o.agachar(1.05); else if (i === 12) o.agachar(0); else if (i === 30) o.agachar(0.6); else if (i === 150) o.agachar(0);
    o.paso(FPS);
    const n = o.pivote(pies).y;
    assert.ok(Math.abs(n - y - v) < 0.05, `frame ${i}: ${n - y} after ${v}`);
    v = n - y; y = n;
  }
  assert.ok(o.quieta());
});

test("reduced motion: the wall is taken and let go without a cut too, and the hands reach the lip", async () => {
  const c = await recorrer("nomad", { reducido: true });
  for (const f of medir(c)) if (["climb", "edge", "top", "descent", "crawl", "swim"].includes(f.fase)) assert.ok(f.salto_cm < 32, JSON.stringify(f));
  assert.ok(manosEnBorde(c) < 10, `${manosEnBorde(c)} cm`);
});

// the other three avatars' course is measured above and below in one mode each; here every house body, both modes, same 10 cm
for (const avatar of ["nomad", "skelly", "astrodisco", "polybot"]) for (const reducido of [false, true]) test(`over the edge, ${avatar}${reducido ? ", reduced motion" : ""}: a hand stays on the lip`, async () => {
  const cm = manosEnBorde(await recorrer(avatar, { reducido }));
  assert.ok(cm < 10, `${cm} cm`);
});

/** Hand height against the hips (m): arms down in the idle pose, out at shoulder height in the T pose of a body no clip has touched. */
const quieto = (a: Cuadro[], que: string) => { for (const x of a) x.rel.forEach((p, i) => assert.ok(Math.hypot(...p.map((v, k) => v - a[0].rel[i][k])) < 0.005, que)); }; // the sole lift still settles by under 1 mm
const manos = (c: Cuadro) => ["leftHand", "rightHand"].map((n) => c.rel[HUESOS.indexOf(n as (typeof HUESOS)[number])][1] - c.rel[HUESOS.indexOf("hips")][1]);

// before: 56 to 150 cm in one frame into and out of crawl and swim (a one-frame pose over a standing body left in the T pose)
for (const avatar of ["nomad", "skelly", "astrodisco", "polybot"]) test(`reduced motion, ${avatar}: into and out of crawl and swim in a short ease, and the standing body holds the idle pose`, async () => {
  const c = await transiciones(avatar, { reducido: true }), normal = await transiciones(avatar);
  for (const f of medir(c)) assert.ok(f.salto_cm < 25, JSON.stringify(f));
  const de = (q: Cuadro[], fase: string) => q.filter((x) => x.fase === fase);
  for (const fase of ["still: land", "still: crawl out", "still: swim out", "still: land again"]) {
    const a = de(c, fase).slice(30), b = de(normal, fase).at(-1)!;
    manos(a.at(-1)!).forEach((y, i) => assert.ok(Math.abs(y - manos(b)[i]) < 0.08, `${fase}: hand ${y} m from the hips, idle ${manos(b)[i]}`));
    quieto(a, `${fase}: the held pose does not move`);
  }
  for (const fase of ["still: crawl in", "still: swim in", "still: crawl to swim", "still: swim to crawl"]) {
    const a = de(c, fase).slice(20); // the seam is over after 0.25 s
    quieto(a, `${fase}: one static pose, no cycle`);
  }
});

test("reduced motion, own VR body: it stays upright under the head in and out of crawl and swim", async () => {
  const c = await transiciones("nomad", { reducido: true, xr: true });
  for (const f of medir(c)) assert.ok(f.salto_cm < 25, JSON.stringify(f));
});

for (const avatar of ["nomad", "skelly"]) test(`the whole course, ${avatar}: no bone and no camera jumps, and the hands stay on the lip`, async () => {
  const c = await recorrer(avatar), m = medir(c);
  assert.deepEqual([...new Set(c.map((q) => q.fase))].sort(), ["climb", "crawl", "descent", "edge", "jump", "run", "swim", "top"]);
  // before MIS-046: 45 to 127 cm in one frame, 11 cm of camera kick, the hands 0.9 m off the lip
  for (const f of m) assert.ok(f.salto_cm < 32 && f.camaraTiron_cm < 4, JSON.stringify(f));
  assert.ok(manosEnBorde(c) < 10, `${manosEnBorde(c)} cm`);
  const alto = c.filter((q) => q.fase === "climb" || q.fase === "edge");
  assert.ok(!alto.some((q) => q.clip === "saltar" || q.estado === "saltar"), "a climb never passes through the jump");
});
