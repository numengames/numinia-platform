// ROD1 — the forward-roll clip: the roll plays its own hand-made clip (not «rodar»), as long as the time it holds the body, and the clip turns the hips once.
// Headless: the move names the clip, the clip is in the library, the hips make one even turn about the side axis, the body is tucked at the bottom, nothing goes
// through the floor and it begins and ends standing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { CLIPS, FPS, HUESOS, generar, leerPlantilla, posicionesEn } from "../tools/vrma/hacer-a-mano.mjs";
import { CLIP_VOLTERETA, CLIP_VOLTERETA_S } from "../features/voltereta/feature.ts";
import { MOV_VOLTERETA } from "../features/voltereta/client.ts";

test("ROD1 the roll plays its own clip, held for exactly the clip's length, and the old «rodar» stays the wheel's", () => {
  assert.deepEqual([...MOV_VOLTERETA.clips], [CLIP_VOLTERETA]);
  assert.equal(CLIP_VOLTERETA, "voltereta");
  assert.equal(MOV_VOLTERETA.hastaS, CLIP_VOLTERETA_S);
  assert.ok(CLIPS.voltereta && existsSync("activos/animaciones/voltereta.vrma") && existsSync("activos/animaciones/rodar.vrma"));
  assert.ok(Math.abs(CLIPS.voltereta.frames / FPS - CLIP_VOLTERETA_S) < 1e-9, "27 frames at 30 fps");
  const cat = JSON.parse(readFileSync("activos/avatares/catalogo-pagina.json", "utf8"));
  assert.ok(Math.abs(cat.animaciones.voltereta.duracion - CLIP_VOLTERETA_S) < 1e-6, "the page's catalogue knows it");
});

test("ROD1 the clip turns the hips one whole turn about the side axis, evenly, head forward, tucked, in place", () => {
  const pl = leerPlantilla(), m = generar(pl).voltereta.muestras;
  const en = (k: number) => posicionesEn(pl, m, k);
  // the hips' angle about x, unwrapped: the head-over-hips direction (up is +y, forward +z; a forward turn takes the head to +z then to -y)
  const ang = (k: number) => { const p = en(k); return Math.atan2(p.head[2] - p.hips[2], p.head[1] - p.hips[1]); };
  let total = 0, mayor = 0, menor = Infinity;
  const pasos: number[] = [];
  for (let k = 5; k <= 21; k++) { let d = ang(k) - ang(k - 1); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; pasos.push(d); total += d; mayor = Math.max(mayor, d); menor = Math.min(menor, d); }
  assert.ok(menor > 0, `always forward (smallest step ${menor.toFixed(2)} rad)`);
  assert.ok(total > 1.8 * Math.PI, `the head goes round: ${(total / Math.PI).toFixed(2)} π over frames 4–21`);
  assert.ok(mayor < 2.5 * menor + 0.3, `an even turn: steps ${menor.toFixed(2)}..${mayor.toFixed(2)} rad`);
  // upside down in the middle: the head lower than the hips
  assert.ok(en(12).head[1] < en(12).hips[1] - 0.2, "upside down half way");
  // tucked: the knees come up to the chest, the hands to the shins
  const p = en(11);
  assert.ok(Math.hypot(p.leftLowerLeg[0] - p.chest[0], p.leftLowerLeg[1] - p.chest[1], p.leftLowerLeg[2] - p.chest[2]) < 0.4, "knee near the chest");
  assert.ok(Math.hypot(p.leftHand[0] - p.leftLowerLeg[0], p.leftHand[1] - p.leftLowerLeg[1], p.leftHand[2] - p.leftLowerLeg[2]) < 0.3, "hand near the knee");
  // in place: the hips never leave 0.15 m of where they began (the server carries the body)
  for (let k = 0; k <= m.n; k++) { const h = en(k).hips; assert.ok(Math.abs(h[0]) < 0.01 && Math.abs(h[2]) < 0.15, `frame ${k}: the hips stay put`); }
  // stands at both ends, and nothing is through the floor on the way
  assert.ok(en(0).hips[1] > 0.85 && en(m.n).hips[1] > 0.85, "stands before and after");
  assert.ok(en(0).head[1] > 1.4 && en(m.n).head[1] > 1.4, "head up before and after");
  for (let k = 0; k <= m.n; k++) { const q = en(k); for (const h of HUESOS) assert.ok(q[h][1] > (/Foot$|Toes$/.test(h) ? -0.01 : 0.1), `frame ${k}: ${h} at ${q[h][1].toFixed(2)} m`); }
});
