// t_35fb6bba (Quest QA 2026-12-12 12:49): «el menú solo te tiene que salir en una mano», «si mira hacia abajo a veces sí y luego se para».
// Observed on the Quest: walking with a pinch stopped when looking down; the watch showed on both wrists; it showed «muy arriba».
// Hypotheses these tests pin (not verdicts on the player): (1) looking at the walking hand raised the watch on it and the watch busies the
// hand; (2) a hand dipped to point straight down has no flat heading and stopped the walk. A fake session drives createManos (no browser).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { createManos, ANDAR_MS } from "../packages/render/src/manos.ts";
import { ALTO_SOBRE_MUNECA_M } from "../packages/render/src/muneca.ts";
import { codigo } from "./util/fuente.ts";

const VR = readFileSync(new URL("../packages/render/src/vr.ts", import.meta.url), "utf8");

function montar() {
  const scene = new THREE.Scene();
  const grupos = [0, 1].map(() => new THREE.Group());
  const manos = [0, 1].map(() => new THREE.Group());
  const renderer = { xr: { getController: (i: number) => grupos[i], getControllerGrip: () => new THREE.Group(), getHand: (i: number) => manos[i] } };
  const m = createManos({ renderer: renderer as never, objetos: () => [], paneles: () => [] } as never);
  m.montar(scene);
  const conectar = (i: number, handedness: "left" | "right") => {
    grupos[i].dispatchEvent({ type: "connected", data: { handedness, gamepad: { buttons: [], axes: [] }, hand: {}, targetRayMode: "tracked-pointer" } } as never);
    grupos[i].rotation.set(0, Math.PI, 0); // pointing +Z: nothing there, a pinch is «in the air»
  };
  return { m, grupos, conectar };
}
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("the watch has one wrist: no code path hands it to the other wrist", () => {
  assert.doesNotMatch(codigo("packages/render/src/vr.ts"), /munecaQueMiras/, "the «whichever wrist you look at» swap is gone");
  assert.equal((VR.match(/muneca\?\.\(LADO_RELOJ/g) ?? []).length, 1, "one place reads the wrist, and it reads the setting's hand");
  assert.doesNotMatch(codigo("packages/render/src/vr.ts"), /muneca\?\.\(otro/, "the other wrist is never measured for the watch");
});

test("the walking hand never raises the watch: vr.ts asks manos.pellizcaEnAire before reading the wrist", () => {
  assert.match(VR, /pellizcaEnAire\?\.\(LADO_RELOJ\)/);
  const usos = VR.match(/munecaDelReloj\(/g) ?? [];
  assert.equal(usos.length, 2, "used by the VR frame and the AR frame");
});

test("pellizcaEnAire: true while a hand pinches in the air, false before and after", async () => {
  const f = montar(); f.conectar(0, "left"); f.conectar(1, "right");
  f.m.update(null);
  assert.equal(f.m.pellizcaEnAire("izq"), false);
  f.grupos[0].dispatchEvent({ type: "selectstart" } as never);
  assert.equal(f.m.pellizcaEnAire("izq"), true);
  assert.equal(f.m.pellizcaEnAire("der"), false, "only that hand");
  f.grupos[0].dispatchEvent({ type: "selectend" } as never);
  assert.equal(f.m.pellizcaEnAire("izq"), false);
});

test("andar: a hand that dips to point straight down keeps the last good heading during the pinch (it used to stop)", async () => {
  const f = montar(); f.conectar(0, "left"); f.conectar(1, "right");
  f.m.update(null); f.grupos[1].dispatchEvent({ type: "selectstart" } as never);
  await esperar(ANDAR_MS + 40); f.m.update(null);
  const antes = f.m.andar(null);
  assert.ok(antes && antes[1] > 0.9, "walks the way it points");
  f.grupos[1].rotation.set(-Math.PI / 2, 0, 0); // now the hand points down: -Z becomes -Y, nothing flat left
  f.m.update(null);
  assert.deepEqual(f.m.andar(null), antes, "keeps walking the same way instead of stopping");
  f.grupos[1].dispatchEvent({ type: "selectend" } as never);
  f.grupos[1].rotation.set(-Math.PI / 2, 0, 0);
  f.grupos[1].dispatchEvent({ type: "selectstart" } as never);
  await esperar(ANDAR_MS + 40); f.m.update(null);
  assert.equal(f.m.andar(null), null, "a NEW pinch pointing straight down has no heading and does not walk");
  f.grupos[1].dispatchEvent({ type: "selectend" } as never);
});

test("the watch floats within a fingertip's reach of the wrist (≤ 10 cm; was 12 cm, «sale muy arriba»)", () => {
  assert.ok(ALTO_SOBRE_MUNECA_M <= 0.1 && ALTO_SOBRE_MUNECA_M >= 0.05, String(ALTO_SOBRE_MUNECA_M));
});
