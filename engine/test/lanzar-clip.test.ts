// LAN1: the character's own over-arm throw clip (tools/vrma/hacer-a-mano.mjs, CC0). One move, `lanzar`, used by the capsules and by throwing what you hold.
// Headless: the move and its clip are registered, both throws name the same move, the page hands it to `lanzar.ts`, and the arm really goes back, up and over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { CLIPS, generar, leerPlantilla, posicionesEn } from "../tools/vrma/hacer-a-mano.mjs";
import { CLIPS_DE_MOVIMIENTOS, GESTOS, GRUPOS, MOVIMIENTOS, movimiento } from "../features/gestos/movimientos.ts";
import { GESTO_LANZAR as GESTO_COGIBLE } from "../apps/plaza/lanzar.ts";
import { GESTO_LANZAR as GESTO_CAPSULA, CARGA_MS } from "../apps/plaza/capsulas.ts";

test("LAN1 the throw is a move of the wheel with its own clip, and both throws play it", () => {
  const mv = movimiento("lanzar");
  assert.ok(mv, "the move exists");
  assert.deepEqual([...mv.clips], ["lanzar"]);
  assert.equal(mv.modo, "una");
  assert.ok(GESTOS.includes("lanzar"), "`hacer` accepts it: the server tells whoever is near");
  assert.ok(CLIPS_DE_MOVIMIENTOS.includes("lanzar") && existsSync("activos/animaciones/lanzar.vrma"));
  assert.ok(CLIPS.lanzar, "written by tools/vrma/hacer-a-mano.mjs");
  assert.ok(GRUPOS.some((g) => g.id === mv.grupo));
  for (const g of GRUPOS) assert.ok(MOVIMIENTOS.filter((x) => x.grupo === g.id).length <= 8, `${g.id}: at most eight on a ring`);
  assert.equal(GESTO_CAPSULA, "lanzar", "the capsules no longer borrow the spell");
  assert.equal(GESTO_COGIBLE, "lanzar", "what you hold is thrown with the same move");
  assert.ok(!MOVIMIENTOS.some((x) => x.id === "lanzar-hechizo" && x.clips.includes("lanzar")));
  // the capsule leaves when the arm lets go: the release key of the clip, 11 frames at 30 fps
  assert.ok(Math.abs(CARGA_MS - (11 / 30) * 1000) < 10, `CARGA_MS ${CARGA_MS} ms is the release of the clip`);
});

test("LAN1 the page hands the move to the throw of what you hold (not in a headset, not with reduced motion)", () => {
  const l = readFileSync("apps/plaza/lanzar.ts", "utf8"), main = readFileSync("apps/plaza/main.ts", "utf8");
  assert.match(l, /d\.gesto\(GESTO_LANZAR\)/);
  assert.match(l, /vrActivo\?\.\(\) \?\? false\) \|\| reducidoPagina\(\)/, "no move in a headset, none with reduced motion");
  assert.match(main, /import\("\.\/lanzar\.ts"\)[^\n]*gesto: \(id\) => session\.features\.send\("gestos", "hacer", \{ gesto: id \}\)/);
});

test("LAN1 the clip: the right hand goes back and above the shoulder, then over and ahead, then down across the front, and the feet never move", () => {
  const plantilla = leerPlantilla(), m = generar(plantilla).lanzar.muestras;
  const en = (k: number) => posicionesEn(plantilla, m, k);
  const quieto = en(0), armado = en(7), suelta = en(11), sigue = en(15), fin = en(m.n);
  // z is forward, x is the character's left: the right hand has x < 0
  assert.ok(armado.rightHand[1] > armado.rightUpperArm[1] + 0.15, "wind-up: the hand above the shoulder");
  assert.ok(armado.rightHand[2] < armado.rightUpperArm[2] + 0.02, "wind-up: the hand not ahead of the shoulder");
  assert.ok(suelta.rightHand[2] - armado.rightHand[2] > 0.4, `release: the hand has travelled ${(suelta.rightHand[2] - armado.rightHand[2]).toFixed(2)} m forward`);
  assert.ok(suelta.rightHand[2] > suelta.rightUpperArm[2] + 0.35 && suelta.rightHand[1] > suelta.rightUpperArm[1], "release: the arm out ahead and up");
  assert.ok(sigue.rightHand[1] < suelta.rightHand[1] - 0.3, "follow-through: the hand sweeps down");
  assert.ok(Math.abs(fin.rightHand[1] - quieto.rightHand[1]) < 0.01, "ends standing like it began");
  // the left arm does not do the throwing: its hand never rises above the shoulder
  for (let k = 0; k <= m.n; k++) assert.ok(en(k).leftHand[1] < en(k).leftUpperArm[1] + 0.05, `frame ${k}: the free arm stays low`);
  for (let k = 0; k <= m.n; k++) { const p = en(k); assert.ok(Math.min(p.leftToes[1], p.rightToes[1]) > -0.01, `frame ${k}: nothing through the floor`); }
  // the hand is fastest around the release
  let mejor = 0, v = 0;
  for (let k = 1; k <= m.n; k++) { const a = en(k - 1).rightHand, b = en(k).rightHand, d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (d > v) { v = d; mejor = k; } }
  assert.ok(mejor >= 9 && mejor <= 13, `the hand is fastest at frame ${mejor}`);
});
