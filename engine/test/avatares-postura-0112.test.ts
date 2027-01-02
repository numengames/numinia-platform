// The low crawl and surface swim poses (render/avatares-postura.ts): weight, stroke, limb directions on real bones, and the avatar wiring.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import {
  POSTURA_BREVE_S, POSTURA_FUNDIDO_S, POSTURA_NADANDO, POSTURA_REPTANDO, cuerpoDePostura, miembrosDePostura, nuevaPostura, ponerPostura, posturaEnCurso, quitarPostura, seguirPostura,
  type HuesosGuardados,
} from "../packages/render/src/avatares-postura.ts";
import * as postura from "../packages/render/src/avatares-postura.ts";
import { createAvatares } from "../packages/render/src/avatares.ts";

const R = POSTURA_REPTANDO, N = POSTURA_NADANDO;
const andar = (modo: number | undefined, v: number, s: number, e = nuevaPostura(), reducido = false) => { for (let i = 0; i < Math.round(s * 60); i++) seguirPostura(e, modo, v, 1 / 60, reducido); return e; };

test("the pose eases in and out, and keeps the last mode while it leaves", () => {
  const e = nuevaPostura();
  seguirPostura(e, R, 0, POSTURA_FUNDIDO_S / 2, false);
  assert.ok(Math.abs(e.peso - 0.5) < 1e-9 && posturaEnCurso(e));
  andar(R, 0, 1, e);
  assert.equal(e.peso, 1);
  assert.ok(!posturaEnCurso(e));
  seguirPostura(e, 0, 1, POSTURA_FUNDIDO_S / 2, false);
  assert.deepEqual([e.peso, e.modo], [0.5, R]);
  andar(0, 1, 1, e);
  assert.deepEqual([e.peso, e.avance, e.fase], [0, 0, 0]);
});

test("limbs alternate while moving; a still body keeps its stroke phase and asks for no frames", () => {
  for (const modo of [R, N]) {
    const e = andar(modo, 1, 0.8);
    const g = miembrosDePostura(e), fase = e.fase;
    assert.notDeepEqual(g.izquierda.brazo, g.derecha.brazo);
    e.fase = (fase + 0.5) % 1;
    const h = miembrosDePostura(e);
    h.izquierda.brazo.forEach((x, i) => assert.ok(Math.abs(x - g.derecha.brazo[i]) < 1e-9, "half a cycle later the sides swap"));
    andar(modo, 0, 1, e);
    const quieta = miembrosDePostura(e), antes = e.fase;
    if (modo === R) assert.deepEqual(quieta.izquierda, quieta.derecha);
    else assert.deepEqual([quieta.izquierda.brazo, quieta.izquierda.antebrazo], [quieta.derecha.brazo, quieta.derecha.antebrazo], "treading: the hands together, the legs in turn (mov114-43)");
    andar(modo, 0, 1, e);
    assert.equal(e.fase, antes);
    assert.ok(!posturaEnCurso(e), "a still body asks for no frames");
  }
});

test("reduced motion: a short ease into one static pose, no cycle, and a short ease out", () => {
  for (const modo of [R, N]) {
    const e = andar(modo, 1.3, 1 / 60, nuevaPostura(), true);
    let antesPeso = e.peso;
    assert.ok(antesPeso > 0 && antesPeso < 0.1, "not a cut");
    for (let i = 1; i < Math.ceil(POSTURA_BREVE_S * 60); i++) { seguirPostura(e, modo, 1.3, 1 / 60, true); assert.ok(e.peso > antesPeso || e.peso === 1, "no way back"); antesPeso = e.peso; }
    andar(modo, 1.3, 1 / 60, e, true);
    assert.equal(e.peso, 1);
    assert.ok(!posturaEnCurso(e));
    const antes = JSON.stringify([miembrosDePostura(e), cuerpoDePostura(e, 0.9, 1, true)]);
    andar(modo, 1.3, 0.37, e, true);
    assert.equal(JSON.stringify([miembrosDePostura(e), cuerpoDePostura(e, 0.9, 1, true)]), antes);
    andar(0, 0, POSTURA_BREVE_S + 1 / 60, e, true);
    assert.equal(e.peso, 0);
  }
});

test("crawling lowers the hips; swimming lies flat when moving and floats at the water the page tells", () => {
  assert.ok(cuerpoDePostura(andar(R, 1, 1), 0.9, undefined, false).altura < 0.4);
  const quieto = cuerpoDePostura(andar(N, 0, 1), 0.9, 2, false), nada = cuerpoDePostura(andar(N, 1, 1), 0.9, 2, false);
  assert.ok(nada.inclinar > 1.2 && quieto.inclinar < 0.5);
  assert.ok(nada.altura > quieto.altura && nada.altura < 2 && quieto.altura > 1);
  assert.equal(cuerpoDePostura(andar(N, 1, 1), 0.9, undefined, false).altura, 0.9);
});

/** A normalized humanoid in its T pose (identity bones): arms along ±x, legs down; `espejo` -1 = a VRM 0.x rig. */
function esqueleto(espejo: 1 | -1) {
  const raiz = new THREE.Group(), huesos = new Map<string, THREE.Object3D>();
  const hueso = (nombre: string, padre: THREE.Object3D, x: number, y: number) => { const o = new THREE.Object3D(); o.position.set(x, y, 0); padre.add(o); huesos.set(nombre, o); return o; };
  const cabeza = hueso("neck", raiz, 0, 1.4); hueso("head", cabeza, 0, 0.1);
  for (const [n, s] of [["left", espejo], ["right", -espejo]] as const) {
    hueso(`${n}Hand`, hueso(`${n}LowerArm`, hueso(`${n}UpperArm`, raiz, s * 0.2, 1.3), s * 0.3, 0), s * 0.3, 0);
    hueso(`${n}Foot`, hueso(`${n}LowerLeg`, hueso(`${n}UpperLeg`, raiz, s * 0.1, 0.9), 0, -0.45), 0, -0.45);
  }
  return { raiz, huesos, getNormalizedBoneNode: (n: string) => huesos.get(n) ?? null };
}

test("on the bones: each segment points where the pose says, on both rig versions, and leaving restores the clip's bones", () => {
  for (const espejo of [1, -1] as const) for (const modo of [R, N]) {
    const h = esqueleto(espejo), e = andar(modo, 1, 0.7), guardados: HuesosGuardados = [];
    ponerPostura(h, e, espejo, guardados);
    h.raiz.updateMatrixWorld(true);
    const g = miembrosDePostura(e);
    for (const [n, x, m] of [["left", espejo, g.izquierda], ["right", -espejo, g.derecha]] as const) {
      for (const [de, a, d] of [["UpperArm", "LowerArm", m.brazo], ["LowerArm", "Hand", m.antebrazo], ["UpperLeg", "LowerLeg", m.muslo], ["LowerLeg", "Foot", m.pierna]] as const) {
        const va = h.huesos.get(n + a)!.getWorldPosition(new THREE.Vector3()).sub(h.huesos.get(n + de)!.getWorldPosition(new THREE.Vector3())).normalize();
        const quiere = new THREE.Vector3(x * d[0], d[1], espejo * d[2]).normalize();
        assert.ok(va.distanceTo(quiere) < 1e-6, `${modo} ${espejo} ${n}${de}: ${va.toArray()} vs ${quiere.toArray()}`);
      }
    }
    quitarPostura(guardados);
    assert.ok([...h.huesos.values()].every((b) => b.quaternion.angleTo(new THREE.Quaternion()) < 1e-6));
  }
});

test("the avatar crawls and swims from the mode callback, over deep water is no fall, and stands back up clean", async () => {
  const h = esqueleto(1), raiz = h.raiz;
  const accion = { setLoop() {}, reset() {}, setEffectiveWeight() {}, setEffectiveTimeScale() {}, getEffectiveTimeScale: () => 1, play() {}, stop() {}, crossFadeFrom() {}, fadeOut() {} };
  const m = {
    ...postura, quitarApoyos() {}, COSTURA_S: 0.25, coser() {}, descoser() {}, olvidarCostura() {}, ponerCostura() { return false; }, pasadoElBorde() { return false; },
    copiar: () => ({ raiz, humanoid: { ...h, update() {} }, boca: [], plantilla: { vrm: { meta: { metaVersion: "1" } } }, mixer: { clipAction: () => accion, update() {}, stopAllAction() {} } }),
    clipDe: () => null, soltar() {}, soltarPlantilla() {}, decidirAuto: () => null, nuevoAjuste: () => ({ marcha: 0, suela: 0, cuerpo: 0, caida: 0, inclinar: 0, ladear: 0, manos: 0, vAntes: 0, rumboAntes: 0, listo: true }),
    ajustarMarcha() {}, manosRelajadas() {}, suelaMasBaja: () => null,
  };
  let modo = 0, reducido = false;
  const avs = createAvatares({
    world: new THREE.Group(), mobile: false, xr: () => false, modo: () => modo, agua: () => 3, reducido: () => reducido,
    catalogo: { modelos: [{ nombre: "m", url: "0" }], animaciones: { quieto: { url: "q", pasoPorCadera: 0 } } },
    herramientas: async () => ({ m, carga: { modelo: async () => ({ cadera: 0.9, caderaMin: new Map() }), animacion: async () => ({}) } }) as never,
  });
  const yo = new THREE.Object3D();
  yo.position.set(0, 0.85, 0);
  let t = 0;
  const pasar = async (s: number) => { for (let i = 0; i < Math.round(s * 20); i++) { avs.sync(yo, new Map(), false, (t += 50)); await new Promise((r) => setImmediate(r)); } };
  await pasar(1);
  const yDePie = raiz.position.y;
  const cadera = () => { raiz.updateMatrixWorld(true); return new THREE.Vector3(0, 0.9, 0).applyMatrix4(raiz.matrixWorld); };
  modo = R; await pasar(1);
  assert.equal(avs.stats().lista[0].postura, R);
  assert.ok(raiz.rotation.x > 1.3 && cadera().y < 0.4, `hips low: ${cadera().y}`);
  assert.ok(Math.abs(cadera().z) < 1e-6, "tipped about the hips, not the feet");
  modo = N; await pasar(1); // the floor is far below: still no jump or fall
  assert.equal(avs.stats().lista[0].estado, "quieto");
  assert.ok(cadera().y > 2 && cadera().y < 3, `floats under the surface: ${cadera().y}`);
  assert.ok(!avs.busy(), "a still swimmer asks for no frames");
  modo = 0; await pasar(1);
  assert.equal(avs.stats().lista[0].postura, undefined);
  assert.deepEqual([raiz.rotation.x, raiz.position.y], [0, yDePie]);
  assert.ok([...h.huesos.values()].every((b) => b.quaternion.angleTo(new THREE.Quaternion()) < 1e-6), "the bones are the clip's again");
});
