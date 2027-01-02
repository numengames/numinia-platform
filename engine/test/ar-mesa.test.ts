// AR7: the table's conductor, tested without a headset (fake hands, fake planes, fake `abrir`).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearMesaAR, matrizEnPunto, ANTIDOBLE_S, type TipoMesa } from "../packages/render/src/piezas/mesa/ar-mesa.ts";
import type { PlanoAR, V3 } from "../packages/render/src/ar-planos.ts";
import type { ManoAR } from "../packages/render/src/ar.ts";

const suelo = (l: number): PlanoAR => ({ id: "s", clase: "suelo", certeza: "dispositivo", confirmado: false, origen: [0, 0, 0], normal: [0, 1, 0], altura: 0, ancho: 2 * l, largo: 2 * l, area: 4 * l * l,
  poligono: [[-l, 0, -l], [l, 0, -l], [l, 0, l], [-l, 0, l]] as V3[], ejes: { x: [1, 0, 0], z: [0, 0, 1] } });
const pared: PlanoAR = { id: "p", clase: "pared", certeza: "dispositivo", confirmado: false, origen: [0, 1, -3], normal: [0, 0, 1], altura: 1, ancho: 6, largo: 3, area: 18,
  poligono: [[-3, 0, -3], [3, 0, -3], [3, 2, -3], [-3, 2, -3]] as V3[], ejes: { x: [1, 0, 0], z: [0, 1, 0] } };

function montar(tipos: TipoMesa[] = ["estanque", "diana"], abre = true) {
  const dichas: string[] = [], abiertas: { tipo: string; m: THREE.Matrix4; radio?: number }[] = [];
  const mesa = crearMesaAR({ tipos, ingles: true, anunciar: (s) => dichas.push(s), abrir: async (tipo, m, _cam, radio) => { abiertas.push({ tipo, m: m.clone(), radio }); return abre; } });
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld(true);
  mesa.update(0.016, cam); // places the table
  return { mesa, cam, dichas, abiertas };
}
const mano = (p: THREE.Vector3, cerrada: boolean, lado = "right"): ManoAR => ({ lado, grip: new THREE.Matrix4().setPosition(p), mano: true, pinza: p.clone(), cerrada });
const piezaPos = (mesa: ReturnType<typeof montar>["mesa"], t: TipoMesa) => { const g = mesa.root.getObjectByName(`pieza-${t}`)!; return g.position.clone(); };

/** Grab the capsule, move away and let go at speed `vel`; returns after the throw event. */
function tirar(mesa: ReturnType<typeof montar>["mesa"], t: TipoMesa, vel: THREE.Vector3): void {
  const p = piezaPos(mesa, t);
  mesa.mandos!([mano(p, false)], 0);
  mesa.mandos!([mano(p, true)], 20);
  for (let i = 1; i <= 6; i++) mesa.mandos!([mano(p.clone().addScaledVector(vel, i * 0.02), true)], 20 + i * 20);
  mesa.mandos!([mano(p.clone().addScaledVector(vel, 0.14), false)], 160);
}
const correr = (mesa: ReturnType<typeof montar>["mesa"], cam: THREE.Camera, s: number) => { for (let i = 0; i < s * 60; i++) mesa.update(1 / 60, cam); };
const espera = () => new Promise((r) => setTimeout(r, 0));

test("pointing without pressing announces once and a second ray press confirms a floor hit", () => {
  const { mesa, cam, dichas, abiertas } = montar();
  const origen = cam.position.clone(), dir = piezaPos(mesa, "estanque").sub(origen).normalize();
  const h = { ...mano(origen, false), apunta: dir };
  mesa.mandos!([h], 0); mesa.mandos!([h], 16);
  assert.deepEqual(dichas, ["Fishing"]);
  mesa.superficie(new THREE.Matrix4().makeTranslation(0, 0, -2), cam, false);
  mesa.pulsar({ origen, dir }, cam);
  mesa.pulsar({ origen, dir: new THREE.Vector3(0, -1, 0) }, cam);
  assert.equal(abiertas.length, 1);
});

test("neither a large table nor unlabelled horizontal geometry opens a pond on impact", () => {
  for (const clase of ["mesa", "horizontal"] as const) {
    const { mesa, cam, abiertas } = montar();
    mesa.planos!([{ ...suelo(5), clase }]);
    tirar(mesa, "estanque", new THREE.Vector3(0, 0.5, -3));
    correr(mesa, cam, 2);
    assert.equal(abiertas.length, 0);
  }
});

test("matrizEnPunto puts the normal on the y axis", () => {
  const m = matrizEnPunto(new THREE.Vector3(1, 2, 3), new THREE.Vector3(0, 0, 1));
  assert.deepEqual([m.elements[4], m.elements[5], m.elements[6]].map((x) => Math.round(x)), [0, 0, 1]);
  assert.deepEqual([m.elements[12], m.elements[13], m.elements[14]], [1, 2, 3]);
});

test("root is at the identity and the table shows only the available types", () => {
  const { mesa } = montar(["diana"]);
  assert.ok(mesa.root.matrix.equals(new THREE.Matrix4()));
  assert.ok(mesa.root.getObjectByName("pieza-diana"));
  assert.equal(mesa.root.getObjectByName("pieza-estanque"), undefined);
});

test("throw at the floor opens the pond with the floor's normal on y", async () => {
  const { mesa, cam, abiertas } = montar();
  mesa.planos!([suelo(5), pared]);
  tirar(mesa, "estanque", new THREE.Vector3(0, 0.5, -3));
  correr(mesa, cam, 2); await espera();
  assert.equal(abiertas.length, 1);
  assert.equal(abiertas[0].tipo, "estanque");
  assert.ok(Math.abs(abiertas[0].m.elements[5] - 1) < 1e-6);
});

test("pond thrown at a wall, and dartboard at the floor, open nothing and say why", async () => {
  const { mesa, cam, abiertas, dichas } = montar();
  mesa.planos!([suelo(5), pared]);
  tirar(mesa, "estanque", new THREE.Vector3(0, 2.5, -6)); // flat throw to the wall
  correr(mesa, cam, 2); await espera();
  assert.equal(abiertas.length, 0);
  assert.ok(dichas.some((s) => /floor/.test(s)), dichas.join("|"));
  tirar(mesa, "diana", new THREE.Vector3(0, -2, -0.5)); // drop to the floor
  correr(mesa, cam, 2); await espera();
  assert.equal(abiertas.length, 0);
  assert.ok(dichas.some((s) => /wall/.test(s)));
});

test("pond preview and placement use the available radius, capped at 1.6 m", async () => {
  for (const [half, x, radio] of [[4, 0, 1.6], [1, 0.3, 0.7], [0.4, 0, 0.4], [0.39, 0, 0], [0, 0, 0.4]]) {
    const { mesa, cam, abiertas } = montar();
    if (half) mesa.planos!([suelo(half)]);
    mesa.superficie(matrizEnPunto(new THREE.Vector3(x, 0, 0), new THREE.Vector3(0, 1, 0)), cam, false);
    mesa.elegir("estanque");
    const aro = mesa.root.getObjectByName("huella-ar")!;
    assert.ok(aro.visible && Math.abs(aro.scale.x - (radio || 0.4)) < 1e-6);
    mesa.confirmar(); await espera();
    assert.equal(abiertas.length, radio ? 1 : 0);
    if (radio) assert.equal(abiertas[0].radio, aro.scale.x);
  }
});

test("dartboard uses the wall normal; a thrown pond shrinks on a compact floor", async () => {
  const a = montar();
  a.mesa.planos!([suelo(5), pared]);
  tirar(a.mesa, "diana", new THREE.Vector3(0, 2.8, -6));
  correr(a.mesa, a.cam, 2); await espera();
  assert.equal(a.abiertas.length, 1);
  assert.ok(Math.abs(a.abiertas[0].m.elements[6] - 1) < 1e-6);
  const b = montar();
  b.mesa.planos!([suelo(1.4)]);
  tirar(b.mesa, "estanque", new THREE.Vector3(0, -2, -0.5));
  correr(b.mesa, b.cam, 2); await espera();
  assert.equal(b.abiertas.length, 1);
  assert.ok(b.abiertas[0].radio! >= 0.4 && b.abiertas[0].radio! < 1.6);
});

test("no planes: a throw opens nothing and offers Place", async () => {
  const { mesa, cam, abiertas, dichas } = montar();
  tirar(mesa, "estanque", new THREE.Vector3(0, 0, -2));
  correr(mesa, cam, 2.5); await espera();
  assert.equal(abiertas.length, 0);
  assert.ok(dichas.some((s) => /Place/.test(s)));
});

test("Place without a gesture: elegir + hit-test + confirmar opens; cancelar restores", async () => {
  const { mesa, cam, abiertas } = montar();
  mesa.superficie(new THREE.Matrix4().setPosition(1, 0, -2), cam, false); // floor hit, y up
  mesa.elegir("estanque");
  mesa.cancelar();
  mesa.confirmar();
  assert.equal(abiertas.length, 0);
  mesa.elegir("estanque"); mesa.confirmar(); await espera();
  assert.equal(abiertas.length, 1);
  assert.deepEqual([abiertas[0].m.elements[12], abiertas[0].m.elements[14]], [1, -2]);
  // the table is back: it can be used again
  mesa.elegir("diana");
  mesa.superficie(matrizEnPunto(new THREE.Vector3(0, 1, -3), new THREE.Vector3(0, 0, 1)), cam, false);
  mesa.confirmar(); await espera();
  assert.equal(abiertas.length, 2);
});

test("Place: a wrong surface is refused with a hint", async () => {
  const { mesa, cam, abiertas, dichas } = montar();
  mesa.superficie(matrizEnPunto(new THREE.Vector3(0, 1, -3), new THREE.Vector3(0, 0, 1)), cam, false); // a wall
  mesa.elegir("estanque"); mesa.confirmar(); await espera();
  assert.equal(abiertas.length, 0);
  assert.ok(dichas.some((s) => /floor/.test(s)));
});

test("No hit-test: manual spot by ray, nothing opens until confirmar", async () => {
  const { mesa, cam, abiertas, dichas } = montar();
  mesa.elegir("estanque");
  assert.ok(dichas.some((s) => /No detection/.test(s)));
  mesa.confirmar(); await espera();
  assert.equal(abiertas.length, 0); // nothing pointed at yet
  // Aim left of the round table: a ray through another pill selects it instead.
  mesa.pulsar({ origen: new THREE.Vector3(0, 1.5, 0), dir: new THREE.Vector3(-0.4, -0.6, -0.8).normalize() }, cam);
  await espera();
  assert.equal(abiertas.length, 0); // pointing is not confirming
  mesa.confirmar(); await espera();
  assert.equal(abiertas.length, 1);
  assert.equal(abiertas[0].tipo, "estanque");
});

test("a ray press right after a physical grab is dropped; a ray press on a capsule chooses it", () => {
  const { mesa, cam, dichas } = montar();
  const p = piezaPos(mesa, "estanque");
  mesa.mandos!([mano(p, false)], 0);
  mesa.mandos!([mano(p, true)], 20); // grabbed
  mesa.pulsar({ origen: new THREE.Vector3(0, 1.6, 0), dir: p.clone().sub(new THREE.Vector3(0, 1.6, 0)).normalize(), visor: true }, cam);
  mesa.mandos!([mano(p, false)], 40); // put down
  mesa.update(ANTIDOBLE_S + 0.1, cam);
  mesa.pulsar({ origen: new THREE.Vector3(0, 1.6, 0), dir: p.clone().sub(new THREE.Vector3(0, 1.6, 0)).normalize(), visor: true }, cam);
  assert.ok(dichas.includes("Fishing"), dichas.join("|"));
});

test("abrir that fails or throws returns to the table with a hint; fin releases and is idempotent", async () => {
  const f = montar(["estanque"], false);
  f.mesa.superficie(new THREE.Matrix4(), f.cam, false);
  f.mesa.elegir("estanque"); f.mesa.confirmar(); await espera();
  assert.equal(f.abiertas.length, 1);
  assert.ok(f.dichas.some((s) => /Could not open/.test(s)));
  f.mesa.elegir("estanque"); f.mesa.superficie(new THREE.Matrix4(), f.cam, false); f.mesa.confirmar(); await espera();
  assert.equal(f.abiertas.length, 2); // usable again
  f.mesa.fin(); f.mesa.fin();
  assert.equal(f.mesa.root.children.length, 0);
});

test("mundo: a horizontal table hit opens it (a pond would be refused there); a wall does not", async () => {
  const f = montar(["estanque", "diana", "mundo"]);
  f.mesa.superficie(matrizEnPunto(new THREE.Vector3(0, 0.8, -1), new THREE.Vector3(0, 1, 0)), f.cam, false);
  f.mesa.elegir("mundo"); f.mesa.confirmar(); await espera();
  assert.equal(f.abiertas.length, 1);
  assert.equal(f.abiertas[0].tipo, "mundo");
  f.mesa.superficie(matrizEnPunto(new THREE.Vector3(0, 1, -3), new THREE.Vector3(0, 0, 1)), f.cam, false);
  f.mesa.elegir("mundo"); f.mesa.confirmar(); await espera();
  assert.equal(f.abiertas.length, 1);
});

test("mundo: thrown at the floor it opens", async () => {
  const f = montar(["estanque", "diana", "mundo"]);
  f.mesa.planos!([suelo(5)]);
  tirar(f.mesa, "mundo", new THREE.Vector3(0, 0, -2));
  correr(f.mesa, f.cam, 3); await espera();
  assert.equal(f.abiertas.length, 1);
  assert.equal(f.abiertas[0].tipo, "mundo");
});

test("no hit-test, pond: a trigger ray (even level) gives a manual spot low enough for posaEstanque (eye − y ≥ 0.4), relative to the eye", async () => {
  for (const [oy, dy] of [[1.5, -0.6], [1.5, 0], [1.5, 0.4], [3, -0.2]]) {
    const { mesa, cam, abiertas } = montar();
    cam.position.set(1, oy, 2); cam.updateMatrixWorld(true);
    mesa.update(0.016, cam);
    mesa.elegir("estanque");
    mesa.pulsar({ origen: new THREE.Vector3(1, oy, 2), dir: new THREE.Vector3(0, dy, -1).normalize(), visor: true }, cam);
    mesa.confirmar(); await espera();
    assert.equal(abiertas.length, 1, `oy ${oy} dy ${dy}`);
    const e = abiertas[0].m.elements;
    assert.ok(oy - e[13] >= 0.4, `low enough: ${oy - e[13]}`);
    assert.ok(e[5] >= 0.9, "normal up");
    assert.ok(Math.hypot(e[12] - 1, e[14] - 2) <= 4.5, "near the person");
  }
});
