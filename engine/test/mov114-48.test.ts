// Flowing data and electricity materials: the declaration rules, tier limits, reduced motion, isolation from unmarked materials,
// release, and the real route (the view's own glTF loading path).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { DETALLE, HZ_MAX, HZ_PASO, PERIODO_S, TOPE_POR_MODELO, leerFlujo } from "../packages/render/src/flujo-politica.ts";
import { relojFlujo, vestirFlujo } from "../packages/render/src/flujo.ts";
import { entornoFlujo, vestirSiMarcado } from "../packages/render/src/flujo-marca.ts";
import { materialAvatar } from "../packages/render/src/avatar-material.ts";
import { crearHerramientas } from "../packages/render/src/vista/herramientas-modelos.ts";
import { liberarModelo } from "../packages/render/src/modelos-cache.ts";
import type { Nivel } from "../packages/render/src/calidad.ts";

const env = (nivel: Nivel, reducido = false) => ({ nivel: () => nivel, reducido: () => reducido });
const malla = (m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(), m);
const marcado = (flujo: unknown = "datos") => Object.assign(new THREE.MeshStandardMaterial(), { userData: { flujo } });
const emisivo = (m: unknown) => (m as THREE.MeshStandardNodeMaterial).emissiveNode;

test("declaration: names, objects and JSON text; invalid ones are ignored; values are clamped", () => {
  assert.equal(leerFlujo("datos")!.tipo, "datos");
  assert.equal(leerFlujo('{"tipo":"electricidad","color":"#ff0000"}')!.color, 0xff0000);
  for (const malo of [undefined, null, 3, "agua", "{", {}, { tipo: "fuego" }]) assert.equal(leerFlujo(malo), null);
  const f = leerFlujo({ tipo: "datos", velocidad: 99, paso: 0.1, intensidad: -1, eje: "w", color: "red" })!;
  assert.deepEqual([f.hz, f.paso, f.intensidad, f.eje, f.color], [HZ_MAX, 0.1, 0, "y", 0x40d8ff]);
  const k = leerFlujo({ tipo: "datos", velocidad: 0.77, paso: 1.3 })!.hz * PERIODO_S;
  assert.ok(Math.abs(k - Math.round(k)) < 1e-9 && HZ_PASO * PERIODO_S === 1, "whole cycles per clock period: no jump at the wrap");
});

test("only marked lit materials change; shared materials stay shared; colour, maps and repaint clones keep their look", () => {
  const map = new THREE.Texture(), m = marcado(), plano = new THREE.MeshStandardMaterial(), sinLuz = Object.assign(new THREE.MeshBasicMaterial(), { userData: { flujo: "datos" } });
  m.map = map; m.color.set(0x336699);
  const raiz = new THREE.Group().add(malla(m), malla(m), malla(plano), malla(sinLuz));
  assert.equal(vestirFlujo(raiz, env("A")), 1);
  const [a, b, c, d] = raiz.children.map((x) => (x as THREE.Mesh).material as THREE.MeshStandardNodeMaterial);
  assert.equal(a, b); assert.equal(c as unknown, plano); assert.equal(d as unknown, sinLuz);
  assert.ok(a !== (m as unknown) && a.map === map && a.color.getHex() === 0x336699 && emisivo(a));
  assert.ok(emisivo(a.clone()), "a painted copy keeps flowing");
});

test("tier limits, and reduced motion and tier D stand still", () => {
  for (const nivel of ["A", "B", "C", "D"] as const) {
    const raiz = new THREE.Group().add(...Array.from({ length: 12 }, () => malla(marcado("electricidad"))));
    assert.equal(vestirFlujo(raiz, env(nivel)), TOPE_POR_MODELO[nivel]);
    assert.equal(relojFlujo(env(nivel), 3000), DETALLE[nivel].animado ? 3 : 0);
    assert.equal(relojFlujo(env(nivel, true), 3000), 0);
  }
  assert.equal(relojFlujo(env("A"), (PERIODO_S + 1) * 1000), 1);
});

test("avatar materials keep the declaration, and the twin is released with the model", async () => {
  const raiz = new THREE.Group().add(malla(materialAvatar(marcado("electricidad"))));
  await vestirSiMarcado(raiz);
  const n = (raiz.children[0] as THREE.Mesh).material as THREE.Material;
  assert.equal(n.type, "MeshLambertNodeMaterial");
  let fuera = 0; n.addEventListener("dispose", () => fuera++);
  liberarModelo([raiz], []);
  assert.equal(fuera, 1);
});

/** A .glb with one triangle drawn twice: one marked material, one plain. */
function glb(): ArrayBuffer {
  const bin = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
  const json = Buffer.from(JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }, { attributes: { POSITION: 0 }, material: 1 }] }],
    materials: [{ extras: { flujo: { tipo: "electricidad", velocidad: 1 } } }, {}],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: bin.length }], buffers: [{ byteLength: bin.length }],
  }));
  const j = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const cab = (...v: number[]) => Buffer.from(new Uint32Array(v).buffer);
  return new Uint8Array(Buffer.concat([cab(0x46546c67, 2, 28 + j.length + bin.length), cab(j.length, 0x4e4f534a), j, cab(bin.length, 0x004e4942), bin])).buffer;
}

test("real route: the view's model loader dresses a .glb that declares `flujo`, and only that material", async () => {
  entornoFlujo.nivel = () => "C";
  const gltf = await (await crearHerramientas({ nivel: () => "A", leer: async () => glb() })()).load("/a/x.glb");
  const mats: THREE.Material[] = [];
  gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) mats.push((o as THREE.Mesh).material as THREE.Material); });
  assert.deepEqual(mats.map((m) => !!emisivo(m)), [true, false]);
});
