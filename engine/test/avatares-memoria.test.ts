// Avatars and worn things nobody uses any more give their graphics memory back (avatares.ts, puestos.ts). The
// renderer's own count goes down on the «dispose» event: that is what is counted here, without a GPU.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { soltarPlantilla } from "../packages/render/src/avatares-vrm.ts";
import { crearPlantillasPuestos, crearPuestos } from "../packages/render/src/puestos.ts";
import { MARGEN_MS } from "../packages/render/src/modelos-cache.ts";

function reloj() {
  let t = 0;
  const citas: { f: () => void; en: number }[] = [];
  return {
    ahora: () => t,
    despues: (f: () => void, ms: number) => { citas.push({ f, en: t + ms }); },
    pasar(ms: number) { t += ms; for (const c of citas.splice(0)) if (c.en <= t) c.f(); else citas.push(c); },
  };
}
const turno = () => new Promise((r) => setImmediate(r));

/** A model file: one mesh with its own geometry, material and texture, all counted while alive. */
function modelo(vivos: Set<object>) {
  const geo = new THREE.BoxGeometry(), tex = new THREE.Texture(), mat = new THREE.MeshLambertMaterial({ map: tex });
  for (const x of [geo, tex, mat] as { addEventListener(t: "dispose", f: () => void): void }[]) { vivos.add(x); x.addEventListener("dispose", () => vivos.delete(x)); }
  return new THREE.Group().add(new THREE.Mesh(geo, mat));
}

/** createAvatares with a fake loader: `vivos` per file index; `abrir` lets a held load finish. */
function montaje(o: { retenida?: boolean; porDefectoMundo?: number } = {}) {
  const r = reloj(), descargas: number[] = [], vivos = new Map<number, Set<object>>(), sueltas: number[] = [], copias: number[] = [];
  let abrir = () => {};
  const puerta = o.retenida ? new Promise<void>((ok) => { abrir = ok; }) : Promise.resolve();
  const m = {
    copiar: (p: { i: number }) => ({ i: p.i, raiz: new THREE.Group(), mixer: { stopAllAction() {} } }),
    soltar: (c: { i: number }) => { copias.push(c.i); },
    soltarPlantilla: (p: Parameters<typeof soltarPlantilla>[0] & { i: number }) => { sueltas.push(p.i); soltarPlantilla(p); },
    decidirAuto: () => null,
  };
  const carga = {
    modelo: async (url: string) => {
      const i = Number(url);
      descargas.push(i);
      await puerta;
      const v = new Set<object>(); vivos.set(i, v);
      return { i, vrm: { scene: modelo(v) }, clips: new Map(), cadera: 1 };
    },
    animacion: () => new Promise(() => {}),
  };
  const lleva = new Map<number | "yo", number>();
  const avs = createAvatares({
    world: new THREE.Group(), mobile: false, xr: () => false, reloj: r,
    catalogo: { modelos: [0, 1, 2, 3].map((i) => ({ nombre: `m${i}`, url: String(i) })), animaciones: {} },
    herramientas: async () => ({ m, carga }) as never,
    eleccion: (k) => lleva.get(k) ?? (k === "yo" ? undefined : o.porDefectoMundo),
  });
  const yo = new THREE.Object3D(), otros = new Map<number, THREE.Object3D>();
  let cuadro = 0;
  const pintar = async (ms = 600) => {
    r.pasar(ms);
    for (let k = 0; k < 3; k++) { avs.sync(yo, otros, false, (cuadro += 600)); await turno(); }
  };
  const entra = (id: number, modeloDe: number) => { otros.set(id, new THREE.Object3D()); lleva.set(id, modeloDe); };
  return { pintar, entra, otros, sale: (id: number) => otros.delete(id), lleva, descargas, vivos, sueltas, copias, abrir: () => abrir(), avs };
}

test("1: once everyone wearing a file left and the margin passed, it is freed; the default stays", async () => {
  const t = montaje({ porDefectoMundo: undefined });
  t.entra(1, 1); t.entra(2, 1);
  await t.pintar();
  assert.equal(t.vivos.get(1)!.size, 3);
  t.sale(1); t.sale(2); t.lleva.set("yo", 2);
  await t.pintar();
  await t.pintar(MARGEN_MS);
  assert.deepEqual(t.sueltas, [1]);
  assert.equal(t.vivos.get(1)!.size, 0);
  assert.equal(t.vivos.get(0)!.size, 3, "the catalogue's default, which nobody wears now");
  assert.ok(t.copias.includes(1), "its pooled copies too");
});

test("1: the world's own default avatar stays as well", async () => {
  const t = montaje({ porDefectoMundo: 3 });
  t.entra(1, 1);
  await t.pintar();
  t.entra(2, 3); await t.pintar(); // loaded through someone who chose it
  t.sale(1); t.sale(2); await t.pintar(); await t.pintar(MARGEN_MS);
  assert.deepEqual(t.sueltas, [1]);
});

test("2: a file someone else still wears, near or far, is kept", async () => {
  const t = montaje();
  t.entra(1, 1); t.entra(2, 1);
  await t.pintar();
  t.sale(1); await t.pintar(); await t.pintar(MARGEN_MS * 2);
  assert.deepEqual(t.sueltas, []);
  // out of VRM reach (drawn as a capsule), still here
  t.otros.get(2)!.position.set(10_000, 0, 0);
  await t.pintar(); await t.pintar(MARGEN_MS * 2);
  assert.deepEqual(t.sueltas, []);
});

test("3: back within the margin, no new download; after it, loaded again", async () => {
  const t = montaje();
  t.entra(1, 1); await t.pintar();
  t.sale(1); await t.pintar(); await t.pintar(MARGEN_MS / 2);
  t.entra(1, 1); await t.pintar();
  assert.equal(t.descargas.filter((i) => i === 1).length, 1);
  t.sale(1); await t.pintar(); await t.pintar(MARGEN_MS);
  t.entra(1, 1); await t.pintar();
  assert.equal(t.descargas.filter((i) => i === 1).length, 2);
  assert.equal(t.vivos.get(1)!.size, 3);
  assert.equal(t.avs.stats().modelos.fallidos, 0);
});

test("4: leaving while it loads retains nothing and the load ends well", async () => {
  const t = montaje({ retenida: true });
  t.entra(1, 1); await t.pintar();
  t.sale(1); await t.pintar(); await t.pintar(MARGEN_MS * 2);
  t.abrir(); await t.pintar(); await t.pintar(MARGEN_MS);
  assert.deepEqual(t.sueltas, [1]);
  assert.equal(t.vivos.get(1)!.size, 0);
  assert.equal(t.avs.stats().errores, 0);
  assert.equal(t.avs.cargas().pendientes, 0, "only the clips of the fake loader never arrive");
});

test("5: the files of worn things are freed the same way", async () => {
  const r = reloj(), vivos = new Set<object>();
  let descargas = 0;
  const plantillas = crearPlantillasPuestos(async () => { descargas++; return modelo(vivos); }, () => puestos.modelos(), r);
  const puestos = crearPuestos({ world: new THREE.Group(), quitado: () => plantillas.revisar(), cargar: (m) => plantillas.pedir(m).then((x) => x.clone()),
    cuerpo: () => null, visible: () => true, hueso: () => null, rumbo: () => 0 });
  const poner = async (q: number) => { puestos.poner(q, { model: "a", donde: "mano" }); await turno(); };
  await poner(1); await poner(2);
  puestos.poner(1, null); r.pasar(MARGEN_MS * 2);
  assert.equal(vivos.size, 3, "the other wearer keeps it");
  puestos.poner(2, null); r.pasar(MARGEN_MS / 2); await poner(2);
  assert.equal(descargas, 1);
  puestos.poner(2, null); r.pasar(MARGEN_MS);
  assert.equal(vivos.size, 0);
  await poner(1);
  assert.equal(descargas, 2);
  // taken off while it loads
  puestos.poner(1, null); r.pasar(MARGEN_MS);
  puestos.poner(3, { model: "a", donde: "mano" }); puestos.poner(3, null); await turno(); r.pasar(MARGEN_MS);
  assert.equal(vivos.size, 0);
});
