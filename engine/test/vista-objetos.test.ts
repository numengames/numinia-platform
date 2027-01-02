// The queue of the placed things' models (packages/render/src/vista/objetos.ts): order, four at a time, show and give back.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { MODELOS_OCIOSOS_MAX } from "../packages/render/src/modelos-cache.ts";
import { crearHorneado } from "../packages/render/src/vista/horneado.ts";
import { crearObjetos } from "../packages/render/src/vista/objetos.ts";
import type { Slot } from "../packages/render/src/vista/ranura.ts";

type Gltf = { scene: THREE.Object3D; animations: THREE.AnimationClip[] };
const tick = () => new Promise<void>((ok) => setImmediate(ok));

function banco() {
  const things = new Map<string, Slot>();
  const pedidos: string[] = [], llegadas = new Map<string, (g: Gltf) => void>(), mostrados: string[] = [];
  const liberadas: Set<THREE.BufferGeometry>[] = [];
  const distancia = (s: Slot) => s.want.x;
  const objetos = crearObjetos({
    things, horneado: crearHorneado({ distancia }),
    assetUrl: (m) => m, nivel: () => "A", verOcultos: () => false,
    distancia2: (s) => distancia(s) ** 2, lejosDeMi: distancia,
    getTools: async () => ({
      load: (url: string) => { pedidos.push(url); return new Promise<Gltf>((ok) => llegadas.set(url, ok)); },
      clone: (o: THREE.Object3D) => o.clone(), merge: (gs: THREE.BufferGeometry[]) => gs[0], fundirAnimado: () => null,
      quietoDe: Object.assign(() => null, { olvidar: () => undefined }),
    }) as never,
    precompilar: { preparar: (_objs, listo) => listo() },
    copiasDe: () => 1, xrPosible: () => false, sombrasPuestas: () => false,
    quitarTela: () => {}, alLiberar: (g) => { liberadas.push(g); },
    alMostrar: (key) => { mostrados.push(key); },
  });
  const poner = (key: string, x: number, sala = false): Slot => {
    const want = { model: key, x, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, animate: false, sala } as unknown as Slot["want"];
    const s: Slot = { group: new THREE.Group(), want, model: `${key}.glb`, loaded: false, failed: false };
    things.set(key, s); objetos.esperando.add(key); objetos.pumpPronto();
    return s;
  };
  const llega = async (url: string): Promise<void> => {
    const scene = new THREE.Group(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    llegadas.get(url)!({ scene, animations: [] });
    await tick();
  };
  return { things, objetos, pedidos, mostrados, liberadas, poner, llega };
}

test("the room downloads first, then the nearest, four at a time, and far things wait for the near ones", async () => {
  const b = banco();
  b.poner("lejos", 200); b.poner("e", 50); b.poner("d", 40); b.poner("c", 30); b.poner("b", 20); b.poner("sala", 70, true);
  await tick();
  assert.deepEqual(b.pedidos, ["sala", "b", "c", "d"]);
  assert.equal(b.objetos.enVuelo(), 4);
  await b.llega("sala");
  assert.deepEqual(b.pedidos, ["sala", "b", "c", "d", "e"]);
  for (const url of ["b", "c", "d"]) await b.llega(url);
  assert.ok(!b.pedidos.includes("lejos"), "a far thing does not start while a near one downloads");
  await b.llega("e");
  assert.equal(b.pedidos.at(-1), "lejos");
});

test("a loaded model is shown in its slot, and its memory is given back once nobody places it", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const b = banco(), keys = Array.from({ length: MODELOS_OCIOSOS_MAX + 1 }, (_, i) => `m${i}`);
  const slots = keys.map((k) => b.poner(k, 1));
  await tick();
  for (const k of keys) await b.llega(k);
  assert.deepEqual(b.mostrados, keys);
  assert.ok(slots.every((s) => s.loaded && s.horneado && s.group.children.length === 1 && s.usa === s.model));
  assert.equal(b.objetos.enVuelo(), 0);
  assert.equal(b.liberadas.length, 0);
  for (const [k, s] of [...b.things]) { b.objetos.soltarCopia(s); b.things.delete(k); }
  b.objetos.revisar();
  assert.equal(b.liberadas.length, 1, "one file over the limit of idle ones is let go at once");
  assert.ok(b.liberadas[0].size > 0);
});
