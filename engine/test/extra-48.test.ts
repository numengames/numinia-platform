// A flowing material under a fabric: the real loader and the real fabric code (textures stubbed), change, restore, release.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearHerramientas } from "../packages/render/src/vista/herramientas-modelos.ts";
import { crearTelas } from "../packages/render/src/telas.ts";
import { liberarCopia, liberarModelo } from "../packages/render/src/modelos-cache.ts";

THREE.TextureLoader.prototype.loadAsync = async function () { return new THREE.Texture(); };

/** A .glb with one triangle drawn twice: one marked material, one plain. */
function glb(): ArrayBuffer {
  const bin = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
  const json = Buffer.from(JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }, { attributes: { POSITION: 0 }, material: 1 }] }],
    materials: [{ extras: { flujo: "electricidad" } }, {}],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: bin.length }], buffers: [{ byteLength: bin.length }],
  }));
  const j = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const cab = (...v: number[]) => Buffer.from(new Uint32Array(v).buffer);
  return new Uint8Array(Buffer.concat([cab(0x46546c67, 2, 28 + j.length + bin.length), cab(j.length, 0x4e4f534a), j, cab(bin.length, 0x004e4942), bin])).buffer;
}

const tela = (n: string) => ({ color: `${n}.webp`, normal: `${n}-n.webp`, metros: 1, rugosidad: 0.8, brillo: n === "terciopelo" ? 0.7 : 0 });
const flujo = (m: THREE.Material) => !!(m as THREE.MeshStandardNodeMaterial).emissiveNode;
const bajas = (m: THREE.Material) => { const c = { n: 0 }; m.addEventListener("dispose", () => c.n++); return c; };

test("fabric on a flowing material: keeps flowing, contaminates nothing, restores and releases", async () => {
  const tools = await crearHerramientas({ nivel: () => "A", leer: async () => glb() })();
  const { scene } = await tools.load("/a/x.glb");
  const copia = () => {
    const raiz = tools.clone(scene), mallas: THREE.Mesh[] = [];
    raiz.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.userData.propio = m.material; mallas.push(m); } }); // as pintar() does
    return { raiz, mallas };
  };
  const a = copia(), b = copia();
  const [marcada, lisa] = a.mallas, propio = marcada.material as THREE.Material, geo = marcada.geometry;
  const telas = crearTelas({ catalogo: async () => ({ lino: tela("lino"), terciopelo: tela("terciopelo") }), url: (f) => f, nivel: () => "A" });
  const vestir = (c: typeof a, i: number, id: string) => telas.poner(c.mallas[i], id, c.raiz, [1, 1, 1], id);

  await vestir(a, 0, "lino"); await vestir(a, 1, "lino"); await vestir(b, 0, "lino");
  const conFlujo = marcada.material as THREE.MeshStandardNodeMaterial, comun = lisa.material as THREE.MeshStandardMaterial;
  assert.ok(flujo(conFlujo) && conFlujo.map === comun.map && conFlujo.normalMap === comun.normalMap && conFlujo.roughness === 0.8);
  assert.ok(!flujo(comun) && comun.userData.flujo === undefined, "the shared fabric material is untouched");
  assert.equal(conFlujo.userData.flujo, "electricidad");
  assert.ok(!conFlujo.userData.junta && comun.userData.junta);
  assert.equal(b.mallas[0].material, conFlujo, "copies share one material per fabric");

  const viejo = bajas(conFlujo), comunBaja = bajas(comun), uv = marcada.geometry;
  let uvBajas = 0; uv.addEventListener("dispose", () => uvBajas++);
  await vestir(a, 0, "terciopelo");
  const otro = marcada.material as THREE.MeshPhysicalNodeMaterial;
  assert.ok(flujo(otro) && otro.type === "MeshPhysicalNodeMaterial" && otro.sheen === 0.7);
  assert.deepEqual([viejo.n, comunBaja.n, uvBajas], [0, 0, 1]); // others still wear linen

  telas.quitar(marcada); marcada.material = propio; // as pintar() does with no fabric and no colour
  assert.equal(marcada.geometry, geo);
  assert.ok(flujo(propio) && !(propio as THREE.MeshStandardMaterial).map, "the model's own material is as it was");

  telas.quitar(lisa); telas.quitar(b.mallas[0]);
  assert.deepEqual([viejo.n, comunBaja.n], [1, 1], "the last one to leave frees both");

  await vestir(a, 0, "lino"); // worn again: a fresh pair, then the model goes while dressed
  const nuevo = marcada.material as THREE.Material, nuevoBaja = bajas(nuevo);
  assert.ok(nuevo !== conFlujo && flujo(nuevo));
  liberarCopia(a.raiz, (m) => telas.quitar(m));
  assert.equal(marcada.material, propio);
  assert.equal(nuevoBaja.n, 1);
  await vestir(b, 0, "lino");
  const ultimo = bajas(b.mallas[0].material as THREE.Material);
  liberarModelo([scene], []);
  assert.equal(ultimo.n, 1, "releasing the model frees what it put over the fabric");
});
