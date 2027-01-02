// mov114 · extra 47: the world's switch of the reactive surroundings. Off: no chunk asked, nothing drawn; on: asked only with a
// surface to answer; off again: the mesh is freed. Real three.js objects in Node, no GPU.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { crearReactivoPerezoso } from "../packages/render/src/reactivo-cargador.ts";
import * as modulo from "../packages/render/src/reactivo.ts";
import { aFichero, porDefecto, validarEntorno } from "../features/entorno/esquema.ts";
import type { Nivel } from "../packages/render/src/calidad.ts";
import { uniform } from "three/tsl";
import { crearNaturalezaPerezosa } from "../packages/render/src/naturaleza/cargador.ts";
import { PASO_HUELLA_M } from "../packages/render/src/naturaleza/estela-hierba.ts";
import { entorno, ZONA } from "../features/entorno/feature.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { crearCliente } from "../features/entorno/client.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart, Msg } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { carpeta } from "./util/tmp.ts";

function escena() {
  const padre = new THREE.Group(), yo = { x: 0, y: 0, z: 0 };
  const s = { activo: false, quieto: false, nivel: "A" as Nivel, caminos: false, agua: false, pedidos: 0 };
  const r = crearReactivoPerezoso({
    padre, activo: () => s.activo, nivel: () => s.nivel, quieto: () => s.quieto, yo: () => yo,
    naturaleza: { estanque: null }, elementos: { aguaEn: () => (s.agua ? 0 : undefined), hayAgua: () => s.agua },
    caminos: { hay: () => s.caminos, sobre: () => (s.caminos ? 0x7fe8ff : null) },
  }, async () => { s.pedidos++; return modulo; });
  const andar = async (n: number) => { for (let i = 0; i < n; i++) { yo.x += modulo.PASO_ONDA_M; r.actualizar(1 / 60); await null; await null; } };
  return { r, padre, s, andar };
}

test("off: the chunk is never asked for and nothing is made", async () => {
  const e = escena();
  e.s.caminos = e.s.agua = true;
  await e.andar(10);
  assert.deepEqual([e.s.pedidos, e.padre.children.length, e.r.ocupado()], [0, 0, false]);
});

test("on: no surface, tier D or «reduce motion» ask for nothing; a surface fetches it once", async () => {
  const e = escena();
  e.s.activo = true;
  await e.andar(5);
  e.s.caminos = true; e.s.nivel = "D";
  await e.andar(5);
  e.s.nivel = "A"; e.s.quieto = true;
  await e.andar(5);
  assert.equal(e.s.pedidos, 0);
  e.s.quieto = false;
  await e.andar(10);
  assert.equal(e.s.pedidos, 1);
  assert.equal(e.padre.children.length, 1);
  assert.equal(e.r.ocupado(), true);
  e.s.quieto = true;
  await e.andar(2);
  assert.deepEqual([e.r.ocupado(), e.padre.children[0].visible], [false, false]);
});

test("switched off it frees the mesh; on again it works without asking again", async () => {
  const e = escena();
  e.s.activo = e.s.agua = true;
  await e.andar(5);
  const malla = e.padre.children[0] as THREE.InstancedMesh;
  let liberadas = 0;
  malla.geometry.addEventListener("dispose", () => liberadas++);
  (malla.material as THREE.Material).addEventListener("dispose", () => liberadas++);
  e.s.activo = false;
  await e.andar(1);
  assert.deepEqual([e.padre.children.length, liberadas, e.r.ocupado()], [0, 2, false]);
  e.s.activo = true;
  await e.andar(5);
  assert.deepEqual([e.s.pedidos, e.padre.children.length], [1, 1]);
});

test("the switch is read from entorno.json, off by default, and written back only when on", () => {
  assert.equal(porDefecto().reactivo, false);
  assert.equal("reactivo" in aFichero(porDefecto()), false);
  const r = validarEntorno({ reactivo: true });
  assert.ok(r.ok && r.value.reactivo === true && aFichero(r.value).reactivo === true);
  const malo = validarEntorno({ reactivo: "si" });
  assert.ok(!malo.ok && malo.issues.some((i) => i.path === "entorno.reactivo"));
});

/** One start of the server over the same data folder, with this world file; returns what the joining page's view is handed. */
async function arrancar(dir: string, mundo: unknown): Promise<Msg> {
  const storage = new FileStorage(dir), log: string[] = [], vistos: Msg[] = [];
  const inst = new Instance({ seed: 1, capacity: 4, k: 8, snapshotEvery: 2, features: [crearEntorno(mundo)], log: (l) => log.push(l), storage });
  const t = inst.join(0);
  new ClientSession(t, { features: [crearCliente().part as ClientPart], view: { label() {}, bounce() {}, entorno: (v) => vistos.push(v) } });
  for (let k = 0; k < 2; k++) { t.flush(); inst.tick(); t.flush(); }
  await storage.flush();
  assert.ok(log.some((l) => l.includes("1 claves de estado")) && !log.some((l) => l.includes("no cumplen")), log.join("\n")); // the saved entry did load
  return vistos.at(-1)!;
}

test("server → page → grass: the file switches the wake off and on again; data saved before the key still loads", async () => {
  const dir = carpeta("reactivo-");
  // saved by an engine without the field: same piece version (an optional field is additive, docs/COMPATIBILIDAD.md)
  const antes: Msg = { ...porDefecto() };
  delete antes.reactivo;
  const viejo = new FileStorage(dir);
  viejo.load(entorno.id);
  viejo.record(entorno.id, entorno.version, { op: "s", key: ZONA, value: antes });
  await viejo.flush();

  // the same wiring as createView (render/src/index.ts): the last environment applied drives the nature's switch
  let reactivoOn = false;
  const padre = new THREE.Group(), ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial()), yo = { x: 0, y: 0, z: 0 };
  padre.add(ground);
  const nat = crearNaturalezaPerezosa({ reactivo: () => reactivoOn, padre, ground, vientoU: uniform(new THREE.Vector3(2, 0, 1)), nivel: () => "B", camara: new THREE.PerspectiveCamera(), yo: () => yo, niebla: () => 0 });
  await nat.aplicar({ activa: true, fauna: false });
  const andar = () => { for (let i = 0; i < 4; i++) { yo.x += PASO_HUELLA_M; nat.actualizar(1 / 60); } };
  const llega = async (mundo: unknown) => { reactivoOn = (await arrancar(dir, mundo)).reactivo === true; };

  await llega({ reactivo: true });
  andar();
  assert.deepEqual([reactivoOn, nat.ocupado()], [true, true], "old data: the file's switch wins");
  await llega({});
  nat.actualizar(1 / 60);
  assert.deepEqual([reactivoOn, nat.ocupado()], [false, false], "one frame drops the footprints");
  andar();
  assert.equal(nat.ocupado(), false, "and walking makes none");
  await llega({ reactivo: true });
  andar();
  assert.deepEqual([reactivoOn, nat.ocupado()], [true, true], "on again");
  nat.dispose();
});
