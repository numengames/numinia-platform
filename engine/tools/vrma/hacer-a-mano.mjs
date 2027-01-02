// tools/vrma/hacer-a-mano.mjs — the clips no free library ships, written by hand: named poses (joint angles) → .vrma (VRMC_vrm_animation 1.0).
// Own work of the engine, CC0 1.0 (activos/animaciones/LICENCIAS.md). No browser, no GPU, no capture: a few named poses, a list of keys that says
// which pose at which frame, an easing between keys and a hand-written GLB. The skeleton (bone names, offsets, humanoid map) is read from a house
// clip, so these clips share the rig of all the others.
//
//   aplaudir        clap: the arms rise, the palms meet four times, the arms fall            1.6 s, played once
//   sentarse-suelo  stand → squat → cross-legged on the floor, hips at the ground             1.5 s, played once
//   sentado-suelo   the floor sit held: slow breathing                                         3.0 s, looped (the last frame is the first)
//   lanzar          over-arm throw with the right arm: wind-up, release at 0.37 s, follow-through   0.73 s, played once
//   voltereta       forward roll in place: crouch, one tucked turn of the hips, stand            0.9 s, played once
//
// Usage: node tools/vrma/hacer-a-mano.mjs [--sin-escribir] [--out activos/animaciones]
//   --sin-escribir   measure and print only: no .vrma and no conversion.json written
// What it writes: <clip>.vrma (meshopt-packed, like every house clip) and the clip's entry in conversion.json. Never hand-edit the .vrma: change
// the tables below, rerun, then `node tools/avatares-catalogo.ts` (test/clips-a-mano.test.ts pins the files to the tables). Rerun it after
// tools/vrma/convertir.mjs too: the converter rewrites conversion.json without the clips it did not make. Docs: docs/extender/clips-a-mano.md.
//
// Reading the tables. Angles are degrees. A body bone is [x, y, z] = three.js Euler «XYZ»; only the left side is written and the right side is its
// mirror image (y and z flip) unless it is written too. A left arm is [azimuth, elevation, twist, elbow, roll, hand]: the upper arm swings forward
// (azimuth, negative) and down (elevation, negative) of the T-pose, twists on its own axis, the elbow bends (negative = forearm forward), the forearm
// rolls, the hand leans to the thumb side. A left leg is [flex, abduction, rotation, knee]. `tr` is where the hips are (metres, toes on y = 0).
// The numbers were solved once against the house rig (palms in contact, knees and ankles on the floor) and are kept here as plain tables.
//
// Two rules the sampler adds so that a table cannot put a foot through the floor (both are measured by the test):
//   planta [a, b]  the feet stay flat on the marks where they stood at frame a, and the hips follow the legs (a squat without sliding or sinking)
//   suelo          after that, if any toe or ankle is lower than where it stands at frame 0, the hips are lifted by that much (never lowered)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = fileURLToPath(new URL("../..", import.meta.url));
export const FPS = 30;
const RAD = Math.PI / 180;

// ---- quaternions [x, y, z, w], no dependencies ----------------------------------------------------------------------------------
const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
const eje = (i, grados) => { const q = [0, 0, 0, Math.cos((grados * RAD) / 2)]; q[i] = Math.sin((grados * RAD) / 2); return q; };
/** three.js `Euler(x, y, z, orden)` (degrees) as a quaternion: the axis rotations multiplied in the order written («YZX» = Ry·Rz·Rx). */
export const euler = (x, y, z, orden = "XYZ") => { const g = { X: x, Y: y, Z: z }; return [...orden].reduce((q, c) => mul(q, eje("XYZ".indexOf(c), g[c])), [0, 0, 0, 1]); };
const rota = (q, v) => { // q · v · q⁻¹
  const t = [2 * (q[1] * v[2] - q[2] * v[1]), 2 * (q[2] * v[0] - q[0] * v[2]), 2 * (q[0] * v[1] - q[1] * v[0])];
  return [v[0] + q[3] * t[0] + (q[1] * t[2] - q[2] * t[1]), v[1] + q[3] * t[1] + (q[2] * t[0] - q[0] * t[2]), v[2] + q[3] * t[2] + (q[0] * t[1] - q[1] * t[0])];
};
const slerp = (a, b, t) => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1; d *= s; // the short way round
  let k0, k1;
  if (d > 0.9995) { k0 = 1 - t; k1 = t; } else { const th = Math.acos(d), sn = Math.sin(th); k0 = Math.sin((1 - t) * th) / sn; k1 = Math.sin(t * th) / sn; }
  const q = [0, 1, 2, 3].map((i) => k0 * a[i] + k1 * s * b[i]);
  const n = Math.hypot(...q);
  return q.map((v) => v / n);
};
const lerp = (a, b, t) => a + (b - a) * t;

// ---- the body, arm and leg models --------------------------------------------------------------------------------------------------
/** The bones a clip animates (the humanoid body without the fingers: the page puts its own relaxed hand on them, avatares-vrm.ts manosRelajadas). */
export const HUESOS = ["hips", "spine", "chest", "upperChest", "neck", "head",
  "leftShoulder", "leftUpperArm", "leftLowerArm", "leftHand", "rightShoulder", "rightUpperArm", "rightLowerArm", "rightHand",
  "leftUpperLeg", "leftLowerLeg", "leftFoot", "leftToes", "rightUpperLeg", "rightLowerLeg", "rightFoot", "rightToes"];
const reflejo = ([x, y, z]) => [x, -y, -z];
const brazoQ = (p, lado) => { const s = lado === "L" ? 1 : -1; return { UpperArm: euler(p[2], p[0] * s, p[1] * s, "YZX"), LowerArm: euler(p[4], p[3] * s, 0, "YXZ"), Hand: euler(0, 0, p[5] * s, "XYZ") }; };
const piernaQ = (p, lado) => { const s = lado === "L" ? 1 : -1; return { UpperLeg: euler(p[0], p[2] * s, p[1] * s, "XZY"), LowerLeg: euler(p[3], 0, 0, "XYZ") }; };

/** A pose written as the tables above → { rot: { bone: quaternion }, tr: hips }. Bones left out stay at the rig's rest (identity). */
export function pose(d) {
  const rot = {}, cuerpo = d.cuerpo ?? {};
  for (const [h, e] of Object.entries(cuerpo)) {
    rot[h] = euler(...e);
    if (h.startsWith("left") && !(`right${h.slice(4)}` in cuerpo)) rot[`right${h.slice(4)}`] = euler(...reflejo(e));
  }
  if (d.brazo) for (const [lado, pre] of [["L", "left"], ["R", "right"]]) for (const [k, q] of Object.entries(brazoQ(Array.isArray(d.brazo) ? d.brazo : d.brazo[lado], lado))) rot[pre + k] = q;
  if (d.pierna) for (const [lado, pre] of [["L", "left"], ["R", "right"]]) for (const [k, q] of Object.entries(piernaQ(Array.isArray(d.pierna) ? d.pierna : d.pierna[lado], lado))) rot[pre + k] = q;
  return { rot, tr: d.tr };
}

// ---- the poses ---------------------------------------------------------------------------------------------------------------------
const BRAZO = {
  reposo: [-4, -79, 0, -9, 0, 0],              // hanging, the palms towards the thighs
  equilibrio: [-73, -33, 0, -20, 0, 0],        // forward and a little out, for balance while going down
  abierto: [-76, -57.8, -50.2, -96.5, -5.5, 26.4], // forearms forward, palms facing, wrists 20 cm apart at chest height
  cerrado: [-107.5, -56.5, -74.7, -87.3, 8.9, 27.2], // the same, the palms in contact (wrists 2.4 cm apart: the hand's thickness)
  muslos: [-12.6, -84.3, -14.8, -58.8, 81.3, 27.4],  // upper arms hanging, forearms forward, the hands flat on the thighs
};
/** Standing: a slight forward lean, the head level, the toes on the floor (hips 0.883 m above it). */
const DE_PIE = { tr: [0, 0.883, 0], cuerpo: { spine: [4, 0, 0], chest: [3, 0, 0], neck: [-3, 0, 0], head: [-4, 0, 0], leftUpperLeg: [0, 0, 3], leftFoot: [0, 0, -3] }, brazo: BRAZO.reposo };
const ABRE = { ...DE_PIE, brazo: BRAZO.abierto };
/** The clap itself: the chest gives a little with the hit. */
const CIERRA = { ...DE_PIE, cuerpo: { ...DE_PIE.cuerpo, spine: [5, 0, 0], chest: [5, 0, 0], head: [-6, 0, 0] }, brazo: BRAZO.cerrado };
/** Down to a squat, the ankles on the marks where they stood (0.131, 0.075, 0.083), the feet flat, the hips back and low, the arms forward. */
const CUCLILLAS = {
  tr: [0, 0.52, -0.08],
  cuerpo: { hips: [22, 0, 0], spine: [-5, 0, 0], chest: [-4, 0, 0], neck: [-5, 0, 0], head: [-7, 0, 0], leftFoot: [-39.1, -18.4, -0.8] },
  pierna: [-90.7, 17.5, 5.9, 108.6], brazo: BRAZO.equilibrio,
};
/** Half way down: the hips at 0.30 m, the knees wide, the feet slid half-way in along the floor and turned, flat. */
const MEDIO = {
  tr: [0, 0.30, -0.03],
  cuerpo: { hips: [15, 0, 0], spine: [-4, 0, 0], chest: [-3, 0, 0], neck: [-3, 0, 0], head: [-4, 0, 0], leftFoot: [-1.1, -49.9, 55], rightFoot: [-2.9, 47.3, -56.3] },
  pierna: { L: [-102, 35.7, 33.6, 135.8], R: [-107.1, 37, 33.1, 142.7] }, brazo: BRAZO.equilibrio,
};
/** Cross-legged on the floor: the hips 10.5 cm above it (the pelvis rests on it), the knees and the left foot on it, the right foot over the left shin,
 * the torso upright, the hands flat on the thighs. Not symmetric: both legs and both feet are written. */
const SENTADO = {
  tr: [0, 0.105, 0],
  cuerpo: { hips: [8, 0, 0], spine: [-3, 0, 0], chest: [-2, 0, 0], neck: [-1, 0, 0], head: [-2, 0, 0], leftFoot: [49.1, -7, 95], rightFoot: [42.5, -11.6, -91.5] },
  pierna: { L: [-92.1, 38.2, 86.4, 134.3], R: [-95.6, 36.8, 103, 139.4] }, brazo: BRAZO.muslos,
};
/** The in-breath of the held sit: the chest rises 2°, the head stays level. */
const INSPIRA = { ...SENTADO, tr: [0, 0.107, 0], cuerpo: { ...SENTADO.cuerpo, spine: [-2, 0, 0], chest: [0, 0, 0], head: [-3, 0, 0] } };

/** The over-arm throw (LAN1), the right arm throws, the left points the way. The throwing arm is written in the left-arm convention (the sampler mirrors it).
 * Wind-up: the shoulders turned and leaning back, the elbow high behind the ear. Release: the body swings round and forward, the arm straight and up, ahead.
 * Follow-through: the arm sweeps down across the front, the chest folds forward. */
const ARMADO = {
  ...DE_PIE,
  cuerpo: { ...DE_PIE.cuerpo, spine: [-12, -18, 0], chest: [-10, -14, 0], neck: [-3, 15, 0], head: [-4, 15, 0] },
  brazo: { L: [-73, -33, 0, -20, 0, 0], R: [55, 10, -70, -100, 0, 0] },
};
const SUELTA = {
  ...DE_PIE,
  cuerpo: { ...DE_PIE.cuerpo, spine: [14, 18, 0], chest: [10, 14, 0], neck: [-6, -10, 0], head: [-8, -10, 0] },
  brazo: { L: [-20, -70, 0, -30, 0, 0], R: [-60, 40, 0, -15, 0, 0] },
};
const SIGUE = {
  ...DE_PIE,
  cuerpo: { ...DE_PIE.cuerpo, spine: [24, 14, 0], chest: [16, 10, 0], neck: [-8, -6, 0], head: [-12, -6, 0] },
  brazo: { L: [-10, -75, 0, -15, 0, 0], R: [-90, -40, 0, -10, 0, 0] },
};

/** The forward roll (ROD1), in place: the server carries the body, the clip only turns it. Crouch and lean (PREPARA), then the hips turn a full turn about the
 * side axis (x, positive = head forward) with the body tucked: chin in, back round, knees to the chest, forearms on the shins; it lands in the crouch again and
 * stands. The hips keys are 90° apart and linear, so the turn is even; the sampler (`piso`) keeps the back and head off the floor and the feet on it. */
const BRAZO_RODAR = [-62, -40, 0, -72, 0, 0];
const PREPARA = {
  tr: [0, 0.62, 0.05],
  cuerpo: { hips: [20, 0, 0], spine: [18, 0, 0], chest: [12, 0, 0], neck: [10, 0, 0], head: [10, 0, 0] },
  pierna: [-85, 8, 0, 100], brazo: [-70, -35, 0, -40, 0, 0],
};
const encoge = (grados, y = 0.5) => ({
  tr: [0, y, 0.05],
  cuerpo: { hips: [grados, 0, 0], spine: [38, 0, 0], chest: [28, 0, 0], neck: [24, 0, 0], head: [26, 0, 0], leftFoot: [30, 0, 0] },
  pierna: [-118, 10, 0, 142], brazo: BRAZO_RODAR,
});
/** Landing: the crouch of the start, the arms forward for balance (the hips turn is the start's plus a whole turn). */
const ATERRIZA = { ...PREPARA, cuerpo: { ...PREPARA.cuerpo, hips: [380, 0, 0] }, brazo: BRAZO.equilibrio };

/** Easing of the segment that ENDS at a key: «io» eases in and out, «in» speeds up into the key (the hands arrive at a clap), «out» leaves it fast and slows down, «lin» is even. */
const FORMA = { io: (t) => t * t * (3 - 2 * t), in: (t) => t * t, out: (t) => 1 - (1 - t) * (1 - t), lin: (t) => t };
/** Every clip: its length in frames (at 30 fps) and its keys [frame, pose, easing]. A clip that loops ends where it began.
 * `planta` and `suelo`: see the top of this file. */
export const CLIPS = {
  aplaudir: {
    describe: "clap: arms rise, four claps, arms fall", frames: 48,
    claves: [[0, DE_PIE], [9, ABRE, "io"], [13, CIERRA, "in"], [17, ABRE, "out"], [21, CIERRA, "in"], [25, ABRE, "out"], [29, CIERRA, "in"], [33, ABRE, "out"], [37, CIERRA, "in"], [41, ABRE, "out"], [48, DE_PIE, "io"]],
  },
  "sentarse-suelo": {
    describe: "sit down on the floor: stand, squat, half way, cross-legged", frames: 45, planta: [0, 14], suelo: true,
    claves: [[0, DE_PIE], [14, CUCLILLAS, "io"], [29, MEDIO, "io"], [45, SENTADO, "io"]],
  },
  "sentado-suelo": { describe: "the floor sit held: slow breathing (loop)", frames: 90, suelo: true, claves: [[0, SENTADO], [45, INSPIRA, "io"], [90, SENTADO, "io"]] },
  lanzar: { describe: "over-arm throw: wind-up, release, follow-through", frames: 22, claves: [[0, DE_PIE], [7, ARMADO, "io"], [11, SUELTA, "in"], [15, SIGUE, "out"], [22, DE_PIE, "io"]] },
  // 27 frames = 0.9 s, the time the roll is held (features/voltereta/client.ts); the turn runs frames 4–22 (0.6 s: the server's push gives 80 % of its 3 m by then)
  voltereta: {
    describe: "forward roll in place: crouch, one tucked turn about the hips, stand", frames: 27, piso: 0.12,
    claves: [[0, DE_PIE], [4, PREPARA, "io"], [9, encoge(110), "lin"], [13, encoge(200), "lin"], [17, encoge(290), "lin"], [22, ATERRIZA, "lin"], [27, DE_PIE, "io"]],
  },
};

// ---- the skeleton of the house, forward kinematics ---------------------------------------------------------------------------------------
/** The rig of a house clip: its nodes, scenes and the humanoid map (only the JSON chunk is read). */
export function leerPlantilla(ruta = join(RAIZ, "activos/animaciones/quieto.vrma")) {
  const b = readFileSync(ruta);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${ruta} is not a GLB`);
  const largo = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + largo).toString("utf8"));
  return { nodes: json.nodes, scenes: json.scenes ?? [{ nodes: [0] }], vrma: json.extensions.VRMC_vrm_animation };
}
/** Where every humanoid bone is (metres, world) for a pose { bone: quaternion } with the hips at `tr`. */
export function posiciones(plantilla, rot, tr) {
  const hb = plantilla.vrma.humanoid.humanBones, nodo = Object.fromEntries(Object.entries(hb).map(([h, v]) => [v.node, h]));
  const pos = {}, hijos = (i) => plantilla.nodes[i].children ?? [];
  const bajar = (i, qp, pp) => {
    const h = nodo[i], t = plantilla.nodes[i].translation ?? [0, 0, 0], r = rota(qp, t);
    const p = i === hb.hips.node ? tr : [pp[0] + r[0], pp[1] + r[1], pp[2] + r[2]];
    const q = h && rot[h] ? mul(qp, rot[h]) : qp;
    if (h) pos[h] = p;
    for (const c of hijos(i)) bajar(c, q, p);
  };
  bajar(hb.hips.node, [0, 0, 0, 1], [0, 0, 0]);
  return pos;
}

// ---- sampling ----------------------------------------------------------------------------------------------------------------------
const LADOS = ["left", "right"];
/** The clip at 30 fps: { n, tiempos, rot: { bone: Float32Array(4 (n+1)) }, tr: Float32Array(3 (n+1)) }. */
export function muestrear(clip, plantilla = leerPlantilla()) {
  const n = clip.frames, claves = clip.claves.map(([f, p, e]) => ({ f, ...pose(p), e: e ?? "io" }));
  const cuadros = [];
  let i = 0;
  for (let k = 0; k <= n; k++) {
    while (i < claves.length - 2 && k > claves[i + 1].f) i++;
    const a = claves[i], b = claves[i + 1], s = FORMA[b.e]((k - a.f) / (b.f - a.f));
    const rot = {};
    for (const h of HUESOS) rot[h] = slerp(a.rot[h] ?? [0, 0, 0, 1], b.rot[h] ?? [0, 0, 0, 1], s);
    cuadros.push({ rot, tr: [0, 1, 2].map((j) => lerp(a.tr[j], b.tr[j], s)) });
  }
  const p0 = posiciones(plantilla, cuadros[0].rot, cuadros[0].tr);
  // planta: the feet stay flat on the marks of the first frame of the range; the hips are where the legs put them
  if (clip.planta) {
    const [f0, f1] = clip.planta, base = cuadros[f0], marca = {}, plano = {};
    const mundoPie = (rot, lado) => mul(mul(mul(rot.hips, rot[`${lado}UpperLeg`]), rot[`${lado}LowerLeg`]), rot[`${lado}Foot`]);
    const pf0 = posiciones(plantilla, base.rot, base.tr);
    for (const l of LADOS) { marca[l] = pf0[`${l}Foot`]; plano[l] = mundoPie(base.rot, l); }
    for (let k = f0; k <= f1; k++) {
      const c = cuadros[k];
      for (const l of LADOS) c.rot[`${l}Foot`] = mul(conj(mul(mul(c.rot.hips, c.rot[`${l}UpperLeg`]), c.rot[`${l}LowerLeg`])), plano[l]);
      const sin = posiciones(plantilla, c.rot, [0, 0, 0]);
      c.tr = [0, 1, 2].map((j) => (marca.left[j] - sin.leftFoot[j] + marca.right[j] - sin.rightFoot[j]) / 2);
    }
  }
  // suelo: nothing below where the toes and the ankles stand at frame 0
  if (clip.suelo) {
    const dedo0 = Math.min(p0.leftToes[1], p0.rightToes[1]), tobillo0 = Math.min(p0.leftFoot[1], p0.rightFoot[1]);
    for (const c of cuadros) {
      const p = posiciones(plantilla, c.rot, c.tr);
      const falta = Math.max(0, dedo0 - Math.min(p.leftToes[1], p.rightToes[1]), tobillo0 - Math.min(p.leftFoot[1], p.rightFoot[1]));
      c.tr[1] += falta;
    }
  }
  // piso: a body turning over: no bone lower than `piso` metres (the thickness of the back and the head) and the feet and toes not through the floor.
  // The hips are only lifted, never lowered, so a frame that stands is left as it is (ROD1).
  if (clip.piso) {
    for (const c of cuadros) {
      const p = posiciones(plantilla, c.rot, c.tr);
      let falta = 0;
      for (const [h, v] of Object.entries(p)) falta = Math.max(falta, (/Foot$|Toes$/.test(h) ? 0 : clip.piso) - v[1]);
      c.tr[1] += Math.max(0, falta);
    }
  }
  const rot = Object.fromEntries(HUESOS.map((h) => [h, new Float32Array(4 * (n + 1))]));
  const tr = new Float32Array(3 * (n + 1));
  cuadros.forEach((c, k) => {
    for (const h of HUESOS) {
      const q = c.rot[h].slice();
      if (k > 0) { const o = rot[h].subarray(4 * (k - 1), 4 * k); if (o[0] * q[0] + o[1] * q[1] + o[2] * q[2] + o[3] * q[3] < 0) for (let j = 0; j < 4; j++) q[j] = -q[j]; } // one side of the double cover: no flips
      rot[h].set(q, 4 * k);
    }
    tr.set(c.tr, 3 * k);
  });
  return { n, tiempos: Float32Array.from({ length: n + 1 }, (_, k) => k / FPS), rot, tr };
}
/** Where every bone is at frame `k` of a sampled clip. */
export function posicionesEn(plantilla, m, k) {
  return posiciones(plantilla, Object.fromEntries(HUESOS.map((h) => [h, Array.from(m.rot[h].subarray(4 * k, 4 * k + 4))])), Array.from(m.tr.subarray(3 * k, 3 * k + 3)));
}

// ---- the file ----------------------------------------------------------------------------------------------------------------------
/** A .vrma (GLB, VRMC_vrm_animation 1.0): one rotation track per body bone and the hips' translation, linear, every frame. */
export function escribirVrma(plantilla, nombre, m) {
  const trozos = [], vistas = [], accesores = [], canales = [], muestreadores = [];
  let desplazamiento = 0;
  const poner = (f32, tipo, compuesto, conRango) => {
    const bytes = Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
    vistas.push({ buffer: 0, byteOffset: desplazamiento, byteLength: bytes.length });
    const a = { bufferView: vistas.length - 1, componentType: 5126, count: f32.length / compuesto, type: tipo };
    if (conRango) { a.min = [Math.min(...f32)]; a.max = [Math.max(...f32)]; }
    accesores.push(a); trozos.push(bytes); desplazamiento += bytes.length;
    return accesores.length - 1;
  };
  const tIn = poner(m.tiempos, "SCALAR", 1, true);
  const pista = (nodo, out, path) => { muestreadores.push({ input: tIn, output: out, interpolation: "LINEAR" }); canales.push({ sampler: muestreadores.length - 1, target: { node: nodo, path } }); };
  const hb = plantilla.vrma.humanoid.humanBones;
  for (const h of HUESOS) pista(hb[h].node, poner(m.rot[h], "VEC4", 4, false), "rotation");
  pista(hb.hips.node, poner(m.tr, "VEC3", 3, false), "translation");
  const json = {
    asset: { version: "2.0", generator: "numinia-engine tools/vrma/hacer-a-mano.mjs" },
    scene: 0, scenes: plantilla.scenes, nodes: plantilla.nodes,
    animations: [{ name: nombre, channels: canales, samplers: muestreadores }],
    bufferViews: vistas, accessors: accesores, buffers: [{ byteLength: desplazamiento }],
    extensionsUsed: ["VRMC_vrm_animation"], extensions: { VRMC_vrm_animation: plantilla.vrma },
  };
  const js = Buffer.from(JSON.stringify(json)), jsonChunk = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(trozos), binChunk = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4, 0)]);
  const cab = Buffer.alloc(12); cab.writeUInt32LE(0x46546c67, 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
  const c1 = Buffer.alloc(8); c1.writeUInt32LE(jsonChunk.length, 0); c1.writeUInt32LE(0x4e4f534a, 4);
  const c2 = Buffer.alloc(8); c2.writeUInt32LE(binChunk.length, 0); c2.writeUInt32LE(0x004e4942, 4);
  return { glb: Buffer.concat([cab, c1, jsonChunk, c2, binChunk]), pistas: canales.length };
}

/** Every clip of the table made in memory: { name: { glb, duracion, frames, pistas, minToeY, minAnkleY, muestras } }. */
export function generar(plantilla = leerPlantilla()) {
  const out = {};
  for (const [nombre, clip] of Object.entries(CLIPS)) {
    const m = muestrear(clip, plantilla), { glb, pistas } = escribirVrma(plantilla, nombre, m);
    let minDedo = Infinity, minTobillo = Infinity;
    for (let k = 0; k <= m.n; k++) { const p = posicionesEn(plantilla, m, k); minDedo = Math.min(minDedo, p.leftToes[1], p.rightToes[1]); minTobillo = Math.min(minTobillo, p.leftFoot[1], p.rightFoot[1]); }
    const mm = (x) => Math.round(x * 1000) / 1000;
    out[nombre] = { glb, duracion: m.n / FPS, frames: m.n + 1, pistas, minToeY: mm(minDedo), minAnkleY: mm(minTobillo), muestras: m };
  }
  return out;
}

// ---- main ----
if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const dir = join(RAIZ, arg("--out", "activos/animaciones"));
  const hechos = generar();
  const ruta = join(dir, "conversion.json");
  const conv = existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")) : { clips: {} };
  // Every house clip is meshopt-packed (lossless, tools/aligerar-activos.ts; test/aligerar-activos.test.ts checks it): the file written is the
  // packed one, conversion.json keeps what the generator made (like the converter's entries do) and the test compares what a reader decodes.
  const { aligerar } = await import("../aligerar-activos.ts");
  for (const [nombre, c] of Object.entries(hechos)) {
    const sha = createHash("sha256").update(c.glb).digest("hex");
    const ligero = (await aligerar(new Uint8Array(c.glb))).bytes ?? new Uint8Array(c.glb);
    console.log(JSON.stringify({ clip: nombre, bytes: c.glb.length, empaquetado: ligero.length, duracion: c.duracion, frames: c.frames, pistas: c.pistas, minToeY: c.minToeY, minAnkleY: c.minAnkleY, sha256: sha.slice(0, 12) }));
    if (process.argv.includes("--sin-escribir")) continue;
    writeFileSync(join(dir, `${nombre}.vrma`), ligero);
    conv.clips[nombre] = {
      from: "hand-made", duration: c.duracion, frames: c.frames, tracks: c.pistas, bytes: c.glb.length,
      speedMs: 0, speedPerHipHeight: 0, minToeY: c.minToeY, sha256: sha,
      propio: { licencia: "CC0-1.0", generador: "tools/vrma/hacer-a-mano.mjs" },
    };
  }
  if (!process.argv.includes("--sin-escribir")) writeFileSync(ruta, JSON.stringify(conv, null, 1) + "\n");
}
