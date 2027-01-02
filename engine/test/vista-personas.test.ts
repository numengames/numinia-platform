// People of the 3D view (packages/render/src/vista/personas.ts and persona-quieta.ts): capsules, bodies of their own, picking, life and spin.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearPersonas, type ContextoPersonas } from "../packages/render/src/vista/personas.ts";
import { crearPersonaQuieta, nuevaVida, type ContextoPersonaQuieta } from "../packages/render/src/vista/persona-quieta.ts";
import type { Slot } from "../packages/render/src/vista/ranura.ts";
import type { Thing } from "../packages/render/src/index.ts";

function gente(cuerpo?: (id: number) => { sha: string; escala: number } | undefined) {
  const world = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(0, 1, 10);
  const puestos: [string, Thing | null][] = [];
  const pases: { self: boolean; ids: number[] }[] = [];
  const ctx: ContextoPersonas = {
    world, camera, lienzo: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 800 }) },
    yo: () => ({ x: 0, z: 10 }), cosas: () => [], cuerpoPropio: () => cuerpo,
    vrm: (self, others) => { pases.push({ self: !!self, ids: [...others.keys()] }); },
  };
  const vista = { place: (k: string, t: Thing | null) => { puestos.push([k, t]); } };
  return { g: crearPersonas(ctx), world, vista, puestos, pases };
}

test("the capsules follow the list, and a body of its own takes the capsule's place until it leaves", () => {
  let lleva = true;
  const b = gente((id) => (lleva && id === 7 ? { sha: "abc", escala: 2 } : undefined));
  b.g.colocar({ x: 0, z: 10 }, [{ id: 7, x: 1, z: 0 }, { id: 8, x: -1, z: 0 }]);
  b.g.vestir(true, 1000, b.vista);
  assert.equal(b.g.selfMesh.visible, true);
  assert.equal(b.g.others.get(7)!.layers.mask, 0);
  assert.deepEqual(b.pases.at(-1), { self: true, ids: [8] });
  assert.equal(b.puestos[0][0], "cuerpo:7");
  assert.deepEqual([b.puestos[0][1]!.model, b.puestos[0][1]!.y, b.puestos[0][1]!.sx], ["abc", 0, 2]);
  lleva = false;
  b.g.vestir(true, 1100, b.vista);
  assert.deepEqual(b.puestos.at(-1), ["cuerpo:7", null]);
  assert.equal(b.g.others.get(7)!.layers.mask, 1);
  b.g.colocar(null, [{ id: 8, x: -1, z: 0 }]);
  assert.deepEqual([...b.g.others.keys()], [8]);
  assert.equal(b.world.children.length, 2); // yours and the one left
});

test("a point of the screen finds the person standing there, and nobody elsewhere", () => {
  const b = gente();
  b.g.colocar(null, [{ id: 3, x: 0, z: 0 }]);
  const p = b.g.personaEnPantalla(3)!;
  assert.equal(p.m, 10);
  const centro = b.g.puntoEnPantalla(0, 0.85, 0)!;
  assert.equal(b.g.pickPerson(centro.x, centro.y), 3);
  assert.equal(b.g.pickPerson(10, 10), null);
  assert.equal(b.g.personaEnPantalla(4), null);
  assert.equal(b.g.puntoEnPantalla(0, 1, 50), null); // behind the camera
});

function quieta(mas: Partial<ContextoPersonaQuieta> = {}) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1, 5);
  const colocados: Slot[] = [];
  const q = crearPersonaQuieta({
    camera, enXR: () => false, yo: () => ({ x: 3, z: 0 }), distancia2: () => 9, colocar: (s) => { colocados.push(s); },
    llevado: () => false, retenido: () => false, saltando: () => false, quieto: () => false, verOcultos: () => false, ...mas,
  });
  q.mirar();
  return { q, colocados };
}
const cosa = (mas: Partial<Thing>): Thing => ({ model: "m", x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, animate: false, ...mas });
const ranura = (want: Thing): Slot => ({ group: new THREE.Group(), want, model: "m.glb", loaded: true, failed: false });

test("a thing that turns by itself turns while in front, and goes back where it was when it stops", () => {
  const b = quieta();
  const s = ranura(cosa({ gira: { eje: "y", vpm: 15 } }));
  assert.equal(b.q.girarCuadro("k", s, 1000, false), true);
  assert.ok(Math.abs(s.group.quaternion.y) > 0.5);
  assert.equal(b.q.girarCuadro("k", s, 1000, true), false); // «reduce motion»
  assert.deepEqual([s.girando, b.colocados.length], [false, 1]);
  const detras = ranura(cosa({ z: 40, gira: { eje: "y", vpm: 15 } }));
  assert.equal(b.q.girarCuadro("k", detras, 1000, false), false);
});

test("a living person turns toward you, and stands still while the builder holds it", () => {
  const want = cosa({ vida: { id: "alma", mira: 10, reposo: false, camina: false, atiende: true } as never });
  const s = ranura(want);
  s.vida = nuevaVida(want);
  assert.equal(quieta({ retenido: () => true }).q.vivir("k", s, 0.1, 1000, 9, true), false);
  assert.equal(s.vida.giro.yaw, 0);
  assert.equal(quieta().q.vivir("k", s, 0.1, 1000, 9, true), true);
  assert.notEqual(s.vida.giro.yaw, 0);
});
