// The height of the wrist watch is a setting (`controles.alturaRelojVR`, 5…10 cm, 8 by default). Pinned here: the setting as data, the
// clamp, where the real createVR puts the disc, and that whoever touches nothing gets the 8 cm the watch always had.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { ALTO_RELOJ_M, ALTO_SOBRE_MUNECA_M, acotarAltoReloj, createReloj, type ManoMenu } from "../packages/render/src/muneca.ts";
import { normalDorsoLocal } from "../packages/render/src/muneca-gesto.ts";
import { createVR } from "../packages/render/src/vr.ts";
import { siguienteValor, textoValor } from "../packages/render/src/menu-vr.ts";
import { AJUSTES_MOTOR } from "../packages/client/src/ajustes-motor.ts";
import { AJUSTES_VR } from "../apps/plaza/xr-menu.ts";

const ctxFalso: unknown = new Proxy(function () {}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : ctxFalso), apply: () => ctxFalso, set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctxFalso }) };

const OJO = new THREE.Vector3(0, 1.6, 0), MIRA = new THREE.Vector3(0, 0, -1), MUNECA = new THREE.Vector3(-0.12, 1.35, -0.4);
/** The left wrist with its back towards the eyes: the pose that raises the watch, with a tracked hand or a controller. */
function mano(esMano: boolean): ManoMenu {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...normalDorsoLocal("izq", esMano)), OJO.clone().sub(MUNECA).normalize());
  return { posicion: MUNECA.clone(), rotacion: q, esMano, lado: "izq" };
}
const cerca = (a: number, b: number, msg = "") => assert.ok(Math.abs(a - b) < 1e-6, `${msg} ${a} ≠ ${b}`);
type AjusteNumero = { grupo: string; tipo: string; min: number; max: number; paso: number; unidad: string; defecto: number; requiere: string[]; nombre: { en: string; es: string }; describe: { en: string; es: string } };
const ajuste = AJUSTES_MOTOR.find((x) => x.id === "alturaRelojVR") as unknown as AjusteNumero;

test("the setting is data: 5…10 cm in steps of 1, 8 by default, VR only, both languages; its range is the watch's own", () => {
  assert.ok(ajuste, "controles.alturaRelojVR exists");
  assert.deepEqual([ajuste.grupo, ajuste.tipo, ajuste.min, ajuste.max, ajuste.paso, ajuste.unidad, ajuste.defecto, ajuste.requiere], ["controles", "numero", 5, 10, 1, "cm", 8, ["xrVr"]]);
  for (const t of [ajuste.nombre, ajuste.describe]) assert.ok(t.en.length > 3 && t.es.length > 3 && t.en !== t.es);
  assert.deepEqual([ajuste.min / 100, ajuste.max / 100], [ALTO_RELOJ_M.min, ALTO_RELOJ_M.max]);
});

test("acotarAltoReloj: inside 5…10 cm; what is not a finite number is the 8 cm of always", () => {
  assert.deepEqual([0.05, 0.08, 0.1, 0, 1].map(acotarAltoReloj), [0.05, 0.08, 0.1, 0.05, 0.1]);
  for (const v of [NaN, Infinity, -Infinity, undefined as never]) assert.equal(acotarAltoReloj(v), 0.08, String(v));
});

for (const esMano of [true, false]) test(`the disc sits at 8 cm untouched, and at 5 and 10 when asked (${esMano ? "hand" : "controller"})`, () => {
  let t = 1000;
  const reloj = createReloj({ scene: new THREE.Scene(), ahora: () => t }), m = mano(esMano);
  const alto = () => { for (let i = 0; i < 20; i++) { t += 50; reloj.update(OJO, MIRA, m, null); } assert.ok(reloj.visible, "the watch is out"); return reloj.malla.position.distanceTo(MUNECA); };
  cerca(alto(), 0.08, "nobody touched it");
  for (const cm of [5, 10, 8]) { reloj.altoM = cm / 100; cerca(alto(), cm / 100, `${cm} cm`); }
});

test("nobody touches the settings: the default, applied as the page applies it, is exactly today's height", () => {
  assert.equal(ALTO_SOBRE_MUNECA_M, 0.08);
  assert.equal(ajuste.defecto / 100, ALTO_SOBRE_MUNECA_M);
  const pagina = readFileSync(new URL("../apps/plaza/menu-ajustes.ts", import.meta.url), "utf8");
  assert.match(pagina, /alAplicar\("controles\.alturaRelojVR", \(v\) => \{ view\.vr\.altoRelojM = Number\(v\) \/ 100; \}\)/);
});

test("createVR: the property reaches the watch inside a session, live, and the default needs no call", async () => {
  const sesion = Object.assign(new EventTarget(), { inputSources: [], visibilityState: "visible", frameRate: 100, end: async () => {} });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { xr: { isSessionSupported: async () => true, requestSession: async () => sesion } } });
  const cam = new THREE.PerspectiveCamera(); cam.position.copy(OJO); cam.updateMatrixWorld(true);
  const renderer = { xr: { enabled: false, setReferenceSpaceType() {}, setFoveation() {}, setFramebufferScaleFactor() {}, setSession: async () => {}, getCamera: () => cam, updateCamera() {} }, info: {} } as never;
  const m = mano(true);
  const manos = { cargar: async () => {}, montar() {}, update() {}, raiz: () => new THREE.Group(), entrada: () => null,
    muneca: (lado: string, p: THREE.Vector3, q: THREE.Quaternion) => { if (lado !== "izq") return null; p.copy(m.posicion); q.copy(m.rotacion); return { esMano: true }; } };
  const prev = performance.now; let t = 1000;
  (performance as { now: () => number }).now = () => t;
  try {
    const vr = createVR({ renderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), manos: manos as never });
    assert.equal(vr.altoRelojM, 0.08);
    await vr.enter();
    const alto = () => { for (let i = 0; i < 120; i++) { t += 10; vr.update({ x: 0, z: 0 }, 0.01); } assert.ok(vr.reloj.visible, "the watch is out"); return vr.reloj.malla.position.distanceTo(MUNECA); };
    cerca(alto(), 0.08, "untouched");
    vr.altoRelojM = 0.05; cerca(alto(), 0.05, "5 cm, live");
    vr.altoRelojM = 0.3; assert.equal(vr.altoRelojM, 0.1, "never past 10 cm");
  } finally { (performance as { now: () => number }).now = prev; }
});

test("the wrist menu offers it right after the watch's hand; − and + move one centimetre and stop at the ends", () => {
  assert.equal(AJUSTES_VR[AJUSTES_VR.indexOf("controles.vrManoMenu") + 1], "controles.alturaRelojVR");
  const fila = (valor: number) => ({ ...ajuste, valor });
  assert.equal(textoValor(fila(8)), "8 cm");
  assert.deepEqual([siguienteValor(fila(8), -1), siguienteValor(fila(8), 1), siguienteValor(fila(5), -1), siguienteValor(fila(10), 1)], [7, 9, 5, 10]);
});
