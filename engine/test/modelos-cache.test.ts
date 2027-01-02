// Removed models give their graphics memory back (packages/render/src/modelos-cache.ts). The renderer's own count of
// geometries and textures goes down on their «dispose» event: that is what is counted here, without a GPU.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearRetencion, liberarCopia, liberarModelo, MARGEN_MS, MODELOS_OCIOSOS_MAX } from "../packages/render/src/modelos-cache.ts";
import { crearLotes } from "../packages/render/src/lotes.ts";

type Modelo = { escena: THREE.Group; geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial };

function montaje() {
  const vivos = new Set<object>();
  const contar = (x: THREE.BufferGeometry | THREE.Texture) => { vivos.add(x); (x as THREE.Texture).addEventListener("dispose", () => vivos.delete(x)); };
  let t = 0, descargas = 0;
  const relojes: { f: () => void; en: number }[] = [];
  const files = new Map<string, Modelo>(), cosas = new Map<string, string>();
  const lotes = crearLotes(new THREE.Group());
  const retencion = crearRetencion({
    claves: () => files.keys(),
    enUso: () => new Set(cosas.values()),
    soltar: (c) => { const m = files.get(c)!; files.delete(c); lotes.soltar(liberarModelo([m.escena], [])); },
    ahora: () => t, despues: (f, ms) => { relojes.push({ f, en: t + ms }); },
  });
  const cargar = (c: string): Modelo => {
    let m = files.get(c);
    if (m) return m;
    descargas++;
    const geo = new THREE.BoxGeometry(), tex = new THREE.Texture(), mat = new THREE.MeshStandardMaterial({ map: tex });
    contar(geo); contar(tex);
    m = { escena: new THREE.Group().add(new THREE.Mesh(geo, mat)) as THREE.Group, geo, mat };
    files.set(c, m);
    return m;
  };
  return {
    vivos, files, cosas, lotes, retencion, cargar,
    descargas: () => descargas,
    poner(k: string, c: string) { const soltar = retencion.retener(c); cargar(c); cosas.set(k, c); soltar(); },
    quitar(k: string) { cosas.delete(k); retencion.revisar(); },
    pasan(ms: number) { t += ms; for (let i; (i = relojes.findIndex((r) => r.en <= t)) >= 0;) relojes.splice(i, 1)[0].f(); },
  };
}

test("1: 50 models put and removed three times leave geometries and textures at the baseline", () => {
  const m = montaje();
  m.poner("fijo", "casa");
  const base = m.vivos.size;
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    for (let i = 0; i < 50; i++) m.poner(`c${i}`, `m${i}`);
    for (let i = 0; i < 50; i++) m.quitar(`c${i}`);
    assert.equal(m.vivos.size, base + 2 * MODELOS_OCIOSOS_MAX, "the idle ones are capped at once");
    m.pasan(MARGEN_MS);
    assert.equal(m.vivos.size, base);
  }
});

test("2: a model two things share stays while one is left, also drawn as a lote", () => {
  const m = montaje();
  m.poner("a", "banco"); m.poner("b", "banco");
  const { geo, mat } = m.cargar("banco");
  m.lotes.dibujar("banco||1", [{ geo, mat, sombra: false }], "#ff0000", [new THREE.Matrix4(), new THREE.Matrix4()]);
  m.quitar("a"); m.pasan(MARGEN_MS * 2);
  assert.equal(m.vivos.size, 2);
  assert.equal(m.lotes.raiz.children.length, 1);
  m.quitar("b"); m.pasan(MARGEN_MS);
  assert.equal(m.vivos.size, 0);
  assert.equal(m.lotes.raiz.children.length, 0);
});

test("2: a copy owns its painted material and its bone texture, not the model's geometry or textures", () => {
  const geo = new THREE.BoxGeometry(), propio = new THREE.MeshStandardMaterial({ map: new THREE.Texture() }), pintado = propio.clone();
  const malla = new THREE.SkinnedMesh(geo, pintado);
  malla.userData.propio = propio; malla.bind(new THREE.Skeleton([new THREE.Bone()]));
  const libres: string[] = [];
  geo.addEventListener("dispose", () => libres.push("geo")); propio.map!.addEventListener("dispose", () => libres.push("tex"));
  propio.addEventListener("dispose", () => libres.push("propio")); pintado.addEventListener("dispose", () => libres.push("pintado"));
  malla.skeleton.computeBoneTexture(); malla.skeleton.boneTexture!.addEventListener("dispose", () => libres.push("huesos"));
  liberarCopia(new THREE.Group().add(malla));
  assert.deepEqual(libres.sort(), ["huesos", "pintado"]);
});

test("3: taken off and put back within the margin, a model is not downloaded again", () => {
  const m = montaje();
  m.poner("a", "faro"); m.quitar("a"); m.pasan(MARGEN_MS - 1); m.poner("a", "faro");
  assert.equal(m.descargas(), 1);
  m.pasan(MARGEN_MS * 3);
  assert.equal(m.vivos.size, 2, "in use again: the old timer frees nothing");
});

test("4: removed while still loading, a model is kept until the load ends and then freed", () => {
  const m = montaje();
  const soltar = m.retencion.retener("torre");
  m.cargar("torre"); m.cosas.set("a", "torre"); m.quitar("a"); m.pasan(MARGEN_MS * 2);
  assert.equal(m.files.size, 1);
  soltar(); soltar(); m.pasan(MARGEN_MS);
  assert.equal(m.files.size, 0);
  assert.equal(m.vivos.size, 0);
});
