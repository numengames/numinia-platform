// New helper: what crearCartel builds, how it repaints and what it releases.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearCartel, crearLienzo } from "../packages/render/src/lienzo-cartel.ts";

const g = {};
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => g }) };

test("a painted canvas has the asked size and an sRGB texture", () => {
  const { lienzo, textura } = crearLienzo(256, 96);
  assert.deepEqual([lienzo.width, lienzo.height], [256, 96]);
  assert.equal(textura.image, lienzo);
  assert.equal(textura.colorSpace, THREE.SRGBColorSpace);
});

test("a sign repaints into its texture and releases texture, material and geometry", () => {
  const c = crearCartel(512, 128, 0.4, 0.1, { transparent: true, depthTest: false });
  assert.equal(c.material.map, c.textura);
  assert.deepEqual([c.material.transparent, c.material.depthTest], [true, false]);
  assert.equal(c.malla.material, c.material);
  const forma = (c.malla.geometry as THREE.PlaneGeometry).parameters;
  assert.deepEqual([forma.width, forma.height], [0.4, 0.1]);
  const version = c.textura.version;
  let pintado: unknown = null;
  c.repintar((x) => { pintado = x; });
  assert.equal(pintado, g);
  assert.ok(c.textura.version > version);
  const sueltos: string[] = [];
  c.textura.addEventListener("dispose", () => sueltos.push("textura"));
  c.material.addEventListener("dispose", () => sueltos.push("material"));
  c.malla.geometry.addEventListener("dispose", () => sueltos.push("geometria"));
  c.soltar();
  assert.deepEqual(sueltos, ["textura", "material", "geometria"]);
});
