// The gait loops walk on the body's own line: the brisk walk (`brioso`, the 2 m/s walk) is a captured walk whose pelvis leans ~6° to one side and sits
// ~6 cm off the line all cycle long, so both feet landed on the same side of the hips («va de lado, va como cojo»). The house loops are measured
// as they ship (the mannequin of tools/vrma/medir-mezcla.mjs) and again once their constants are taken out (packages/render/src/marcha-centrada.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { centrarMarcha, ladoMedio, rollMedio, MARCHAS_CENTRADAS, SESGO_LADO_MIN_M, SESGO_ROLL_MIN_RAD } from "../packages/render/src/marcha-centrada.ts";

const rz = (a: number) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const centrarCadera = (rot: { values: number[] } | undefined, pos: { values: number[] } | undefined) => centrarMarcha((b) => (b === "hips" ? rot : undefined), (b) => (b === "hips" ? pos : undefined));
const quedo = (r: ReturnType<typeof centrarMarcha>) => ({ rollRad: r.caderaRad, ladoM: r.ladoM });

test("the mean lean is read as a turn about the forward axis, whatever the swing around it", () => {
  const q: number[] = [];
  for (let k = 0; k < 40; k++) q.push(...rz(0.1 + 0.05 * Math.sin((k / 40) * 2 * Math.PI)));
  assert.ok(Math.abs(rollMedio(q) - 0.1) < 1e-3, `${rollMedio(q)}`);
  assert.equal(rollMedio([]), 0);
});

test("centring takes the constant lean and the constant offset out, keeps the swing, and is idempotent", () => {
  const q: number[] = [], p: number[] = [];
  for (let k = 0; k < 40; k++) { q.push(...rz(-0.105 + 0.04 * Math.sin((k / 40) * 2 * Math.PI))); p.push(-0.057 + 0.02 * Math.cos((k / 40) * 2 * Math.PI), 0.9, 0); }
  const r = quedo(centrarCadera({ values: q }, { values: p }));
  assert.ok(Math.abs(r.rollRad + 0.105) < 2e-3 && Math.abs(r.ladoM + 0.057) < 1e-3, JSON.stringify(r));
  assert.ok(Math.abs(rollMedio(q)) < 1e-3 && Math.abs(ladoMedio(p)) < 1e-4);
  let hi = -1, lo = 1; for (let k = 0; k < 40; k++) { const a = 2 * Math.asin(q[4 * k + 2]); hi = Math.max(hi, a); lo = Math.min(lo, a); }
  assert.ok(Math.abs(hi - lo - 0.08) < 5e-3, `the swing is kept: ${hi - lo}`);
  const again = quedo(centrarCadera({ values: q }, { values: p }));
  assert.deepEqual(again, { rollRad: 0, ladoM: 0 });
  for (let k = 0; k < 40; k++) assert.ok(Math.abs(Math.hypot(q[4 * k], q[4 * k + 1], q[4 * k + 2], q[4 * k + 3]) - 1) < 1e-6, "still unit quaternions");
});

test("a loop already on the line (below the thresholds) is not touched", () => {
  const q: number[] = [], p: number[] = [];
  for (let k = 0; k < 20; k++) { q.push(...rz(0.5 * SESGO_ROLL_MIN_RAD)); p.push(0.5 * SESGO_LADO_MIN_M, 0.9, 0); }
  const q0 = [...q], p0 = [...p];
  assert.deepEqual(quedo(centrarCadera({ values: q }, { values: p })), { rollRad: 0, ladoM: 0 });
  assert.deepEqual(q, q0); assert.deepEqual(p, p0);
  assert.deepEqual(quedo(centrarCadera(undefined, undefined)), { rollRad: 0, ladoM: 0 });
});

test("the legs' common lean is taken out by rolling the hips and rolling the spine back; the legs themselves are not touched", () => {
  const n = 20, mk = (a: number) => { const q: number[] = []; for (let k = 0; k < n; k++) q.push(...rz(a)); return { values: q }; };
  const t: Record<string, { values: number[] }> = { hips: mk(0), spine: mk(0), leftUpperLeg: mk(-0.08), rightUpperLeg: mk(-0.12) };
  const piernas = [...t.leftUpperLeg.values, ...t.rightUpperLeg.values];
  const r = centrarMarcha((b) => t[b], () => undefined);
  assert.ok(Math.abs(r.piernasRad + 0.1) < 1e-3, `${r.piernasRad}`);
  assert.ok(Math.abs(rollMedio(t.hips.values) - 0.1) < 1e-3, "the hips carry the legs back under the body");
  assert.ok(Math.abs(rollMedio(t.spine.values) + 0.1) < 1e-3, "the spine rolls back: the torso stays upright");
  assert.deepEqual([...t.leftUpperLeg.values, ...t.rightUpperLeg.values], piernas);
});

// ---- the shipped loops on the mannequin (forward kinematics, no browser, no GPU) ----
const dir = new URL("../activos/animaciones/", import.meta.url);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cargar = (n: string) => { const b = readFileSync(new URL(`${n}.vrma`, dir)); return new Promise<any>((ok, mal) => loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, "", ok, mal)); };
const v3 = new THREE.Vector3();

/** Mean sideways place of each foot against the hips over one cycle (cm, the body faces +z, its left is +x), with or without the centring. */
async function lados(nombre: string, centrar: boolean): Promise<{ izq: number; der: number; media: number }> {
  const g = await cargar(nombre);
  const hb = g.parser.json.extensions.VRMC_vrm_animation.humanoid.humanBones, nodos = g.parser.json.nodes;
  const porNodo: Record<string, string> = {}; for (const [bone, { node }] of Object.entries<{ node: number }>(hb)) porNodo[nodos[node].name] = bone;
  g.scene.traverse((o: THREE.Object3D) => { if (porNodo[o.name]) o.name = porNodo[o.name]; });
  const clip: THREE.AnimationClip = g.animations[0];
  for (const t of clip.tracks) { const i = t.name.lastIndexOf("."); t.name = `${porNodo[t.name.slice(0, i)] ?? t.name.slice(0, i)}${t.name.slice(i)}`; }
  if (centrar) centrarMarcha((b) => clip.tracks.find((t) => t.name === `${b}.quaternion`), (b) => clip.tracks.find((t) => t.name === `${b}.position`));
  const huesos: Record<string, THREE.Object3D> = {}; g.scene.traverse((o: THREE.Object3D) => { huesos[o.name] = o; });
  const mixer = new THREE.AnimationMixer(g.scene), a = mixer.clipAction(clip); a.play();
  const N = 48; let si = 0, sd = 0;
  for (let k = 0; k < N; k++) {
    a.time = (clip.duration * k) / N; mixer.update(0); g.scene.updateMatrixWorld(true);
    huesos.hips.getWorldPosition(v3); const hx = v3.x;
    huesos.leftFoot.getWorldPosition(v3); si += v3.x - hx;
    huesos.rightFoot.getWorldPosition(v3); sd += v3.x - hx;
  }
  const izq = (100 * si) / N, der = (100 * sd) / N;
  return { izq, der, media: (izq + der) / 2 };
}

test("the brisk walk (the loop that carries the 2 m/s walk) walked on one side of its hips as shipped; centred, it is on the line like the other loops", async () => {
  const antes = await lados("brioso", false), despues = await lados("brioso", true);
  assert.ok(Math.abs(antes.media) > 10, `as shipped both feet are ${antes.media.toFixed(1)} cm to one side of the hips`);
  assert.ok(Math.abs(despues.media) < 6, `centred: ${despues.media.toFixed(1)} cm`);
});

test("every house gait loop has its feet within 6 cm of the hips' line once centred, and centring leaves the loops that were already straight as they were", async () => {
  for (const n of MARCHAS_CENTRADAS) {
    const d = await lados(n, true);
    assert.ok(Math.abs(d.media) < 6, `${n}: ${d.media.toFixed(1)} cm`);
  }
  for (const n of ["andar", "trotar", "correr"]) {
    const a = await lados(n, false), d = await lados(n, true);
    assert.ok(Math.abs(a.media - d.media) < 1, `${n} must not move: ${a.media.toFixed(2)} → ${d.media.toFixed(2)}`);
  }
});
