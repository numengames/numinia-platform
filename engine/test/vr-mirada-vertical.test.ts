// A11-M11: walking in the headset is the same whatever the head (or the controller) tilts: rumboDePose (vr-direccion.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { rumboDePose, rumboDeYaw, empujeEnMundo } from "../packages/render/src/vr-direccion.ts";
import { pasoVR, metrosPorSegundo } from "../packages/render/src/vr-paso.ts";

const G = Math.PI / 180;
/** The heading of a pose built as the headset gives it: a world matrix, forward = -Z column, up = +Y column. */
function rumbo(yaw: number, pitch: number, roll = 0): [number, number] {
  const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch * G, yaw * G, roll * G, "YXZ")).elements;
  const r = rumboDePose(-e[8], -e[9], -e[10], e[4], e[6]);
  assert.ok(r, `no heading at yaw ${yaw} pitch ${pitch}`);
  return r;
}
const casi = (a: readonly number[], b: readonly number[], tol = 1e-6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < tol, `${a} vs ${b}`);
const YAWS = [0, 30, 90, 135, 180, -60];

test("head at 0, -45, -89 and +89 degrees: same speed and same heading", () => {
  for (const yaw of YAWS) for (const pitch of [0, -45, -89, 89]) {
    const [mx, mz] = empujeEnMundo(0, -0.6, rumbo(yaw, pitch)), p = pasoVR(mx, mz, 1, 2, 6, false);
    casi([mx / 0.6, mz / 0.6], rumboDeYaw(yaw * G));
    assert.ok(Math.abs(metrosPorSegundo(Math.hypot(p.mx, p.mz), p.correr) - 0.9) < 1e-9, `speed at pitch ${pitch}`);
  }
});

test("at exactly -90 (and +90) the heading comes from the head's up, with no jump on the way", () => {
  for (const yaw of YAWS) {
    for (let pitch = -80; pitch >= -92; pitch -= 0.25) casi(rumbo(yaw, pitch), rumboDeYaw(yaw * G));
    casi(rumbo(yaw, -90), rumboDeYaw(yaw * G));
    casi(rumbo(yaw, 90), rumboDeYaw(yaw * G));
  }
  casi(rumboDePose(0, -1, 0, 0.6, -0.8)!, [0.6, -0.8]); // exact zeros, no float noise to lean on
  casi(rumboDePose(0, 1, 0, -0.6, 0.8)!, [0.6, -0.8]);
  assert.equal(rumboDePose(Number.NaN, 0, -1, 0, 0), null);
});

test("a tilted head (roll) does not turn you while you can still look ahead", () => {
  for (const pitch of [0, -45, -70, -80]) for (const roll of [-30, 30]) casi(rumbo(40, pitch, roll), flat(40, pitch, roll));
  function flat(yaw: number, pitch: number, roll: number): number[] { // the flattened forward, as before
    const f = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch * G, yaw * G, roll * G, "YXZ")), l = Math.hypot(f.x, f.z);
    return [f.x / l, f.z / l];
  }
});

test("the controller heading (mode «mando») keeps going pointing straight down; head and hand use the same function", () => {
  for (const yaw of YAWS) for (const pitch of [0, -79, -89, -90]) casi(rumbo(yaw, pitch), rumboDeYaw(yaw * G));
  const leer = (f: string) => readFileSync(new URL(`../packages/render/src/${f}`, import.meta.url), "utf8");
  assert.match(leer("vr.ts"), /mirada = rumboDePose\(/);
  assert.match(leer("manos.ts"), /return rumboDePose\(Dir\.x/);
});
