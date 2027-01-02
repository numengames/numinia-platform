// GES2: the clips no free library has — the clap, sitting down on the floor, the floor sit held — are written by hand
// (tools/vrma/hacer-a-mano.mjs, our own CC0 work). Here: the files are exactly what the tables write, they are VRM animations of the
// house rig, the clap's palms meet four times, and the floor sit puts the pelvis on the floor and sinks nothing. No browser, no GPU.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { CLIPS, FPS, HUESOS, generar, leerPlantilla, posicionesEn } from "../tools/vrma/hacer-a-mano.mjs";
import type { Vec3 } from "../tools/vrma/hacer-a-mano.mjs";
import { datosAccesor, partirGlb } from "../tools/aligerar-activos.ts";
import { CLIPS_DE_MOVIMIENTOS, GESTOS, MOVIMIENTOS, POSTURA_MAX_S, SENTADO_EN_ASIENTO, movimiento } from "../features/gestos/movimientos.ts";

const plantilla = leerPlantilla();
const hechos = generar(plantilla);
const NOMBRES = ["aplaudir", "sentarse-suelo", "sentado-suelo", "lanzar", "voltereta"];
const LARGO_S: Record<string, number> = { aplaudir: 1.6, "sentarse-suelo": 1.5, "sentado-suelo": 3, lanzar: 22 / 30, voltereta: 0.9 };
const dist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const en = (n: string, k: number) => posicionesEn(plantilla, hechos[n].muestras, k);
const cuadros = (n: string): number[] => Array.from({ length: hechos[n].muestras.n + 1 }, (_, k) => k);

/** A .vrma read back the way a loader reads it: the JSON and every accessor decoded (meshopt-packed or not), as floats. */
function leerVrma(bytes: Uint8Array) {
  const { json, bin } = partirGlb(bytes);
  const flotantes = async (i: number): Promise<Float32Array> => new Float32Array((await datosAccesor(json, bin, i)).slice().buffer);
  return { json, bin, flotantes };
}
const deDisco = (n: string): Uint8Array => new Uint8Array(readFileSync(`activos/animaciones/${n}.vrma`));

test("GES2 the three hand-made clips decode to exactly what the tables write, and say they are our own CC0 work", async () => {
  assert.deepEqual(Object.keys(CLIPS).sort(), [...NOMBRES].sort());
  const conv = JSON.parse(readFileSync("activos/animaciones/conversion.json", "utf8")).clips;
  const catalogo = JSON.parse(readFileSync("activos/avatares/catalogo.json", "utf8")).animaciones;
  const lic = readFileSync("activos/animaciones/LICENCIAS.md", "utf8");
  for (const n of NOMBRES) {
    const disco = deDisco(n), a = leerVrma(disco), b = leerVrma(new Uint8Array(hechos[n].glb));
    assert.equal(a.json.accessors.length, b.json.accessors.length, n);
    for (let i = 0; i < b.json.accessors.length; i++) {
      const x = await datosAccesor(a.json, a.bin, i), y = await datosAccesor(b.json, b.bin, i);
      // never assert.equal on the bytes: a failure would print the whole array
      assert.ok(Buffer.from(x).equals(Buffer.from(y)), `${n}.vrma accessor ${i} is not what tools/vrma/hacer-a-mano.mjs writes: rerun it, then node tools/avatares-catalogo.ts (never edit the file)`);
    }
    assert.deepEqual(a.json.animations, b.json.animations, `${n}: the same channels and samplers`);
    assert.equal(conv[n].sha256, createHash("sha256").update(hechos[n].glb).digest("hex"), `${n}: conversion.json is out of date: rerun tools/vrma/hacer-a-mano.mjs`);
    assert.equal(conv[n].propio?.licencia, "CC0-1.0", `${n}: our own work, CC0`);
    assert.equal(catalogo[n].sha256, createHash("sha256").update(disco).digest("hex"), `${n}: the catalogue is out of date: node tools/avatares-catalogo.ts`);
    assert.ok(lic.includes(`\`${n}.vrma\``), `LICENCIAS.md lists ${n}.vrma`);
  }
  assert.ok(lic.includes("tools/vrma/hacer-a-mano.mjs"), "LICENCIAS.md says who writes them");
});

test("GES2 the hand-made clips are valid VRM animations on the house rig: a rotation for every body bone, the hips' translation, the designed length", async () => {
  for (const n of NOMBRES) {
    const { json, flotantes } = leerVrma(deDisco(n));
    const vrma = json.extensions.VRMC_vrm_animation;
    assert.equal(vrma.specVersion, "1.0", n);
    assert.ok(json.extensionsUsed.includes("VRMC_vrm_animation"), n);
    assert.equal(json.animations.length, 1, n);
    const anim = json.animations[0], huesos = vrma.humanoid.humanBones as Record<string, { node: number }>;
    assert.equal(anim.channels.length, HUESOS.length + 1, `${n}: one rotation a bone and the hips' translation`);
    const hueso = new Map(Object.entries(huesos).map(([h, v]) => [v.node, h]));
    const rotados = new Set<string>();
    for (const c of anim.channels) {
      const h = hueso.get(c.target.node);
      assert.ok(h, `${n}: a channel on a node that is no humanoid bone`);
      const s = anim.samplers[c.sampler], t = await flotantes(s.input), v = await flotantes(s.output);
      assert.equal(s.interpolation, "LINEAR", n);
      assert.equal(t.length, Math.round(LARGO_S[n] * FPS) + 1, `${n}: a key at every frame`);
      assert.equal(t[0], 0, n);
      assert.ok(Math.abs(t[t.length - 1] - LARGO_S[n]) < 1e-5, `${n}: lasts ${LARGO_S[n]} s`);
      assert.ok(v.every(Number.isFinite), `${n}/${h}: a number that is not one`);
      if (c.target.path === "rotation") {
        rotados.add(h!);
        for (let i = 0; i < v.length; i += 4) assert.ok(Math.abs(Math.hypot(v[i], v[i + 1], v[i + 2], v[i + 3]) - 1) < 1e-3, `${n}/${h}: a rotation that is not a unit quaternion`);
      } else { assert.equal(c.target.path, "translation", n); assert.equal(h, "hips", n); }
    }
    assert.deepEqual([...rotados].sort(), [...HUESOS].sort(), n);
  }
});

test("GES2 the clap: the arms rise, the palms meet four times (the wrists a hand's thickness apart) and part again, the arms fall; feet and hips stay put", () => {
  const todos = cuadros("aplaudir"), hueco = todos.map((k) => { const p = en("aplaudir", k); return dist(p.leftHand, p.rightHand); });
  const ultimo = todos.length - 1;
  const choques = todos.filter((k) => k > 0 && k < ultimo && hueco[k] <= hueco[k - 1] && hueco[k] < hueco[k + 1] && hueco[k] < 0.06);
  assert.equal(choques.length, 4, `the palms meet at frames ${choques}`);
  for (const k of choques) assert.ok(hueco[k] <= 0.03, `frame ${k}: the wrists are ${hueco[k]} m apart (a palm is not touching the other)`);
  for (let i = 1; i < choques.length; i++) {
    const s = (choques[i] - choques[i - 1]) / FPS;
    assert.ok(s >= 0.2 && s <= 0.4, `a clap every ${s} s`);
    assert.ok(Math.max(...hueco.slice(choques[i - 1], choques[i] + 1)) >= 0.15, "between two claps the hands part");
  }
  assert.ok(hueco[0] > 0.4 && hueco[ultimo] > 0.4, "the arms start and end down at the sides");
  // in front of the chest, between the chest and the head
  const p = en("aplaudir", choques[0]);
  assert.ok(p.leftHand[2] - p.chest[2] > 0.15 && p.leftHand[2] - p.chest[2] < 0.45, "the hands are in front of the chest");
  assert.ok(p.leftHand[1] > p.chest[1] && p.leftHand[1] < p.head[1], "at chest height");
  // not a dance: nothing travels
  const p0 = en("aplaudir", 0);
  for (const k of todos) {
    const q = en("aplaudir", k);
    assert.ok(dist(q.leftFoot, p0.leftFoot) < 0.005 && dist(q.rightFoot, p0.rightFoot) < 0.005 && dist(q.hips, p0.hips) < 0.005, `frame ${k}: the body moved`);
  }
});

test("GES2 the floor sit: it goes down in 1.5 s to cross-legged with the pelvis ~10 cm over the floor, nothing goes under it, the hold loops without a jump", () => {
  const baja = cuadros("sentarse-suelo"), queda = cuadros("sentado-suelo");
  const caderas = (n: string, k: number): number => en(n, k).hips[1];
  assert.ok(Math.abs(caderas("sentarse-suelo", 0) - 0.883) < 0.005, "it starts standing");
  assert.ok(caderas("sentarse-suelo", baja.length - 1) > 0.09 && caderas("sentarse-suelo", baja.length - 1) < 0.12, "and ends with the pelvis on the floor");
  for (const k of baja.slice(1)) assert.ok(caderas("sentarse-suelo", k) <= caderas("sentarse-suelo", k - 1) + 0.002, `frame ${k}: going down never goes up`);
  for (const n of ["sentarse-suelo", "sentado-suelo"]) {
    let dedo = Infinity, tobillo = Infinity, rodilla = Infinity, cadera = Infinity;
    for (const k of cuadros(n)) {
      const p = en(n, k);
      dedo = Math.min(dedo, p.leftToes[1], p.rightToes[1]); tobillo = Math.min(tobillo, p.leftFoot[1], p.rightFoot[1]);
      rodilla = Math.min(rodilla, p.leftLowerLeg[1], p.rightLowerLeg[1]); cadera = Math.min(cadera, p.hips[1]);
    }
    assert.ok(dedo > -0.002, `${n}: a toe ${dedo} m under the floor`);
    assert.ok(tobillo > 0.075 - 0.002, `${n}: an ankle ${tobillo} m up, under where it stands`);
    assert.ok(rodilla > 0.05, `${n}: a knee ${rodilla} m up`);
    assert.ok(cadera > 0.09, `${n}: the pelvis ${cadera} m up (it would sink into the floor)`);
  }
  // the hold breathes (the pelvis moves 2 mm), is not the chair pose (the pelvis 0.5 m up), starts where the way down ended and ends where it began
  const alturas = queda.map((k) => caderas("sentado-suelo", k));
  assert.ok(Math.min(...alturas) > 0.09 && Math.max(...alturas) < 0.12 && Math.max(...alturas) - Math.min(...alturas) > 0.001, `the hold: pelvis ${Math.min(...alturas)}–${Math.max(...alturas)} m`);
  const fin = en("sentarse-suelo", baja.length - 1), ini = en("sentado-suelo", 0), cierre = en("sentado-suelo", queda.length - 1);
  for (const h of Object.keys(fin)) assert.ok(dist(fin[h], ini[h]) < 0.002, `${h}: the way down ends ${dist(fin[h], ini[h])} m from where the hold begins`);
  for (const h of Object.keys(ini)) assert.ok(dist(cierre[h], ini[h]) < 1e-6, `${h}: the loop does not close`);
  // cross-legged: the knees out wide at the sides, the feet tucked in front of the pelvis, the hands on the thighs, the head up
  assert.ok(Math.abs(ini.leftLowerLeg[0]) > 0.25 && Math.abs(ini.rightLowerLeg[0]) > 0.25, "knees wide");
  assert.ok(ini.leftFoot[2] > 0.2 && ini.rightFoot[2] > 0.2, "feet in front");
  assert.ok(ini.head[1] > 0.7 && ini.head[1] < 0.85, `head ${ini.head[1]} m up`);
});

test("GES2 the wheel: «Aplaudir» is a one-shot reaction like the other one-shots, «Sentarse» is the floor sit, the seat of a world keeps the chair", () => {
  const ap = movimiento("aplaudir")!, saludar = movimiento("saludar")!, sentarse = movimiento("sentarse")!;
  assert.ok(ap, "the wheel has «Aplaudir»");
  assert.deepEqual([ap.nombre, ap.grupo, ap.modo, [...ap.clips], ap.viva], ["Aplaudir", "reacciones", "una", ["aplaudir"], true]);
  assert.equal(ap.hastaS, saludar.hastaS, "the same ceiling as every other one-shot");
  assert.ok(ap.hastaS > LARGO_S.aplaudir, "never cut before the clap ends");
  assert.ok(ap.describe.length > 10 && ap.etiqueta.length > 0, "a description for the screen reader and a word for a capsule that has no VRM to clap with");
  assert.ok(!ap.apoya && !ap.suelo && !ap.sujeto, "a clap stands where it stands");
  assert.ok(GESTOS.includes("aplaudir"), "the closed list `hacer` accepts has it: an agent or a button reaches it without the wheel");
  // the floor sit: the clips that go down and hold, the floor rule (rest by the lowest point of the body), a calm posture held as long as the others
  assert.deepEqual([...sentarse.clips], ["sentarse-suelo", "sentado-suelo"]);
  assert.deepEqual([sentarse.grupo, sentarse.modo, sentarse.viva, sentarse.suelo, sentarse.apoya, sentarse.hastaS], ["social", "bucle", false, true, undefined, POSTURA_MAX_S]);
  assert.ok(sentarse.describe.includes("suelo"), "its description says where it sits");
  // the seat of a world: its own chair pose, planted by the feet, held by the seat; not on the wheel and not a gesture
  assert.deepEqual([...SENTADO_EN_ASIENTO.clips], ["sentarse", "sentado"]);
  assert.equal(SENTADO_EN_ASIENTO.apoya, true);
  assert.ok(!SENTADO_EN_ASIENTO.suelo, "a chair is not the floor");
  assert.ok(!GESTOS.includes(SENTADO_EN_ASIENTO.id) && !MOVIMIENTOS.some((x) => x.id === SENTADO_EN_ASIENTO.id), "nobody asks for the chair pose with `hacer`: only a seat does");
  for (const c of CLIPS_DE_MOVIMIENTOS) assert.ok(existsSync(`activos/animaciones/${c}.vrma`), `${c}.vrma is in the house library`);
  assert.ok(["aplaudir", "sentarse-suelo", "sentado-suelo", "sentarse", "sentado"].every((c) => CLIPS_DE_MOVIMIENTOS.includes(c)));
});
