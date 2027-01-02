// Video surfaces: the real cargarVideo with a fake <video>: flat, curved and one UV mesh of an object.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { cargarVideo, ponerGrafo, mallasConUV } from "../packages/render/src/medios.ts";
import type { Medio, Opciones } from "../packages/render/src/medios.ts";
import { geometriaCurva, proporcionUV } from "../packages/render/src/medios-superficie.ts";

const O: Opciones = { hidden: false, volume: 0, reach: "todos", radius: 8 };

function falsoVideo() {
  return {
    videoWidth: 1600, videoHeight: 900, duration: 10, currentTime: 0, paused: true, ended: false, muted: false, volume: 1,
    setAttribute() {}, removeAttribute() {}, load() {}, pause() { this.paused = true; }, play() { this.paused = false; return Promise.resolve(); },
    addEventListener(e: string, f: () => void) { if (e === "loadedmetadata") queueMicrotask(f); },
  };
}

async function montar() {
  const videos: ReturnType<typeof falsoVideo>[] = [];
  Object.assign(globalThis, { document: { createElement: () => { const v = falsoVideo(); videos.push(v); return v; } } });
  ponerGrafo(null);
  const medio = await cargarVideo("x.mp4", () => false, { trasGesto: () => {} });
  const grupo = new THREE.Group(); grupo.add(medio.obj);
  const pantalla = medio.obj.children[0] as THREE.Mesh;
  const cuadro = () => medio.actualizar(grupo, null, O);
  return { medio, grupo, pantalla, videos, cuadro };
}
const datos = (m: THREE.Mesh) => (m.material as THREE.Material).userData.pantalla as { encaje: THREE.Vector2; ver: { value: number }; muestra: { value: THREE.Texture } };
const gastado = (x: THREE.BufferGeometry | THREE.Material) => { const r = { si: false }; x.addEventListener("dispose" as never, () => { r.si = true; }); return r; };
const poner = (m: Medio, s: Parameters<NonNullable<Medio["superficie"]>>[0]) => m.superficie!(s);

/** Two meshes sharing one material and one geometry, as two copies of a model do; `Screen` is 2 m wide and 1 m high. */
function mueble() {
  const geo = new THREE.PlaneGeometry(1, 1), mat = new THREE.MeshStandardMaterial();
  const raiz = new THREE.Group(), cara = new THREE.Mesh(geo, mat), otra = new THREE.Mesh(geo, mat);
  cara.name = "Screen"; otra.name = "Side"; cara.scale.set(2, 1, 1);
  raiz.add(cara, otra);
  return { raiz, cara, otra, mat };
}

test("curve: the arc keeps the flat width, each side reads the right way, edges come forward when concave", () => {
  const g = geometriaCurva(90), p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
  let largo = 0;
  const delante = p.count / 2;
  for (let i = 2; i < delante; i += 2) largo += Math.hypot(p.getX(i) - p.getX(i - 2), p.getZ(i) - p.getZ(i - 2));
  assert.ok(Math.abs(largo - 1) < 1e-3);
  assert.ok(p.getZ(0) > 0 && geometriaCurva(-90).attributes.position!.getZ(0) < 0);
  assert.deepEqual([uv.getX(0), uv.getX(delante)], [0, 1]);
  // winding: the first face looks at +z, the second at -z
  const normal = (k: number) => {
    const [a, b, c] = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(p, g.index!.getX(k + j)));
    return b!.sub(a!).cross(c!.sub(a!)).z;
  };
  assert.ok(normal(0) > 0 && normal(g.index!.count / 2) < 0);
});

test("curved screen: same texture and file proportion, depth follows the width, flat comes back and the curve is freed", async () => {
  const { medio, grupo, pantalla, cuadro } = await montar();
  const plana = pantalla.geometry, mat = pantalla.material as THREE.MeshBasicMaterial, mapa = mat.map;
  grupo.scale.set(3, 3, 1);
  assert.deepEqual(poner(medio, { forma: "curva", arco: 60 }), { ok: true });
  cuadro();
  assert.notEqual(pantalla.geometry, plana);
  assert.equal(datos(pantalla).muestra.value, mapa);
  assert.ok(Math.abs(datos(pantalla).encaje.x - 1) < 1e-9 && Math.abs(datos(pantalla).encaje.y - 1) < 1e-9);
  assert.ok(Math.abs(pantalla.scale.z * grupo.scale.z - pantalla.scale.x * grupo.scale.x) < 1e-9, "x and z at the same scale: a circle");
  grupo.scale.set(3, 1.5, 1); cuadro(); // twice as wide as the file: bars at the sides, never stretched
  assert.ok(Math.abs(datos(pantalla).encaje.x - 0.5) < 1e-9);
  const geo = gastado(pantalla.geometry), m = gastado(pantalla.material as THREE.Material);
  assert.deepEqual(poner(medio, { forma: "curva", arco: 0 }), { ok: true });
  assert.ok(geo.si && m.si && pantalla.geometry === plana && pantalla.scale.z === 1);
  assert.equal(datos(pantalla).encaje.x, 0.5, "the flat file still fits the wider surface");
  grupo.scale.set(3, 3, 1); cuadro();
  assert.equal(pantalla.material, mat, "the original material returns at native aspect");
  assert.equal(poner(medio, { forma: "curva", arco: 270 }).ok, false);
  medio.soltar();
});

test("frameless file fits both axes without resizing the picking plane or affecting live shares", async () => {
  const { medio, pantalla, grupo, cuadro } = await montar();
  const plain = pantalla.material, geometry = pantalla.geometry;
  grupo.scale.set(2, 1, 1); cuadro();
  const fitted = pantalla.material;
  assert.deepEqual(datos(pantalla).encaje.toArray(), [0.5, 1]);
  grupo.scale.set(1, 2, 1); cuadro();
  assert.equal(pantalla.material, fitted);
  assert.deepEqual(datos(pantalla).encaje.toArray(), [1, 0.5]);
  medio.enVivo!({ getAudioTracks: () => [] } as unknown as MediaStream); cuadro();
  assert.equal(pantalla.material, plain);
  assert.equal(pantalla.children[0]!.visible, true);
  medio.enVivo!(null); cuadro();
  assert.deepEqual(datos(pantalla).encaje.toArray(), [1, 0.5]);
  grupo.scale.setScalar(1); cuadro();
  assert.equal(pantalla.material, plain); assert.equal(pantalla.geometry, geometry);
  medio.soltar();
});

test("mesh keeps its material when a newer file supersedes a pending replacement", async () => {
  const { medio, pantalla, videos, cuadro } = await montar();
  const { raiz, cara, mat } = mueble();
  poner(medio, { forma: "malla", raiz, malla: "Screen" }); cuadro();
  const assigned = cara.material, original = datos(cara).muestra.value;
  const first = medio.prepareFile!(1)!("first.mp4");
  const last = medio.prepareFile!(1)!("last.mp4");
  videos[0]!.videoWidth = 900;
  assert.deepEqual(await Promise.all([first, last]), [false, true]);
  cuadro();
  assert.equal(cara.material, assigned); assert.equal(videos.length, 1);
  assert.notEqual(datos(cara).muestra.value, original);
  assert.deepEqual(datos(cara).encaje.toArray(), [0.5, 1]);
  assert.equal((pantalla.material as THREE.Material).visible, false);
  const pending = medio.prepareFile!(1)!("gone.mp4");
  medio.soltar(); assert.equal(await pending, false); assert.equal(cara.material, mat);
});

test("mesh: only the chosen one changes, its shared material is untouched and it gets it back", async () => {
  const { medio, pantalla, cuadro } = await montar();
  const { raiz, cara, otra, mat } = mueble();
  const liberado = gastado(mat), geoLiberada = gastado(cara.geometry);
  assert.deepEqual(mallasConUV(raiz), ["Screen", "Side"]);
  assert.equal(proporcionUV((raiz.updateWorldMatrix(true, true), cara)), 2);
  assert.deepEqual(poner(medio, { forma: "malla", raiz, malla: "Screen" }), { ok: true });
  cuadro();
  assert.notEqual(cara.material, mat);
  assert.equal(otra.material, mat);
  assert.equal((pantalla.material as THREE.Material).visible, false);
  assert.ok(Math.abs(datos(cara).encaje.x - 16 / 9 / 2) < 1e-9, "16:9 inside 2:1, bars at the sides");
  cara.scale.set(1, 1, 1); cuadro();
  assert.ok(Math.abs(datos(cara).encaje.y - 9 / 16) < 1e-9, "rescaled object: fitted again");
  const propio = gastado(cara.material as THREE.Material);
  poner(medio, { forma: "plana" });
  assert.ok(cara.material === mat && propio.si && !liberado.si && !geoLiberada.si);
  assert.equal((pantalla.material as THREE.Material).visible, true);
  medio.soltar();
});

test("mesh: refused choices change nothing; one screen per mesh; a removed model sends the screen back to flat", async () => {
  const a = await montar(), b = await montar();
  const { raiz, cara, mat } = mueble();
  const sinUV = new THREE.Mesh(new THREE.BufferGeometry(), mat); sinUV.name = "Bare"; raiz.add(sinUV);
  const instancias = new THREE.InstancedMesh(cara.geometry, mat, 2); instancias.name = "Many"; raiz.add(instancias);
  poner(a.medio, { forma: "curva", arco: 30 });
  const curva = a.pantalla.geometry;
  for (const malla of ["Nothing", "Bare", "Many"]) assert.equal(poner(a.medio, { forma: "malla", raiz, malla }).ok, false, malla);
  assert.equal(a.pantalla.geometry, curva);
  assert.equal(poner(a.medio, { forma: "malla", raiz, malla: "Screen" }).ok, true);
  assert.notEqual(a.pantalla.geometry, curva, "the curve is freed when the target changes");
  assert.equal(poner(b.medio, { forma: "malla", raiz, malla: "Screen" }).ok, false);
  raiz.remove(cara); a.cuadro();
  assert.ok(cara.material === mat && (a.pantalla.material as THREE.Material).visible);
  raiz.add(cara);
  assert.equal(poner(b.medio, { forma: "malla", raiz, malla: "Screen" }).ok, true);
  b.medio.soltar();
  assert.equal(cara.material, mat);
  a.medio.soltar();
});

test("live share on curve and mesh: its own texture and proportion; a web page draws the screen flat meanwhile", async () => {
  const { medio, pantalla, videos, cuadro } = await montar();
  const plana = pantalla.geometry, mapa = (pantalla.material as THREE.MeshBasicMaterial).map!;
  const { raiz, cara, mat } = mueble();
  poner(medio, { forma: "malla", raiz, malla: "Screen" });
  medio.enVivo!({ getAudioTracks: () => [] } as unknown as MediaStream);
  const vivo = videos[1]!;
  vivo.videoWidth = 0; vivo.videoHeight = 0; cuadro();
  assert.equal(datos(cara).ver.value, 0, "black until the picture has a size");
  vivo.videoWidth = 400; vivo.videoHeight = 400; cuadro();
  const primera = datos(cara).muestra.value;
  assert.notEqual(primera, mapa);
  assert.ok(Math.abs(datos(cara).encaje.x - 0.5) < 1e-9);
  assert.equal(pantalla.children[0]!.visible, false, "no second plane while the object shows it");
  vivo.videoWidth = 800; cuadro();
  assert.notEqual(datos(cara).muestra.value, primera);
  medio.enVivo!(null);
  assert.equal(datos(cara).muestra.value, mapa);
  poner(medio, { forma: "curva", arco: 45 });
  assert.equal(cara.material, mat);
  medio.monitor!.tapar(true);
  assert.equal(pantalla.geometry, plana);
  assert.equal((pantalla.material as THREE.Material).visible, false);
  medio.monitor!.tapar(false);
  assert.notEqual(pantalla.geometry, plana, "the chosen surface comes back");
  const geo = gastado(pantalla.geometry), base = gastado(plana);
  medio.soltar();
  assert.ok(geo.si && base.si);
});
