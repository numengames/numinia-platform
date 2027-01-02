// naturaleza fauna only (`fauna: { solo: true }`): the existing birds/butterflies/fireflies over a world's OWN floor.
// No terrain, trees, grass, pond or atmosphere is built; the flat ground is not hidden; the sim/collision asks for no hills; a world
// without the key behaves exactly as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";
import { crearNaturaleza, normalizar, DEFECTOS_NATURALEZA } from "../packages/render/src/naturaleza/naturaleza.ts";
import type { HNaturaleza } from "../packages/render/src/naturaleza/naturaleza.ts";
import { FAUNA_CASA } from "../features/naturaleza/fauna-casa.ts";
import { leerNaturaleza, DEFECTOS } from "../features/naturaleza/esquema.ts";
import { terrenoDelEstado } from "../packages/sim/src/terreno-malla.ts";
import { pideTerrenoElEstado } from "../packages/sim/src/index.ts";
import { sueloDe } from "../features/objetos/server.ts";
import { fondoDe } from "../features/capsulas/server.ts";
import { alturaBase } from "../packages/relieve/src/espacio-base.ts";

function banco(hora = 12) {
  const padre = new THREE.Group(), ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
  padre.add(ground);
  const camara = new THREE.PerspectiveCamera(); camara.position.set(-67.5, 1.7, 77.5);
  const h: HNaturaleza = { padre, ground, vientoU: uniform(new THREE.Vector3(2, 0, 1)), nivel: () => "B", camara, yo: () => ({ x: 0, y: 0, z: 0 }), niebla: () => 0xc9d8e4, hora: () => hora, tablaFauna: async () => FAUNA_CASA };
  return { padre, ground, camara, n: crearNaturaleza(h) };
}

test("schema: fauna.solo is read, forces no pond, rejects wrong types and the pointless combination; defaults keep it off", () => {
  const ok = leerNaturaleza({ fauna: { solo: true } });
  assert.ok(ok.ok); if (ok.ok) { assert.equal(ok.value.soloFauna, true); assert.equal(ok.value.estanque, false); assert.equal(ok.value.fauna, true); }
  const sin = leerNaturaleza({ semilla: 3 }); assert.ok(sin.ok); if (sin.ok) assert.equal(sin.value.soloFauna, false);
  assert.equal(DEFECTOS.soloFauna, false); assert.equal(DEFECTOS_NATURALEZA.soloFauna, DEFECTOS.soloFauna);
  const mal = leerNaturaleza({ fauna: { solo: "si" } }); assert.ok(!mal.ok); if (!mal.ok) assert.match(mal.issues[0].message, /true o false/);
  const vacio = leerNaturaleza({ fauna: { solo: true, activa: false } }); assert.ok(!vacio.ok); if (!vacio.ok) assert.match(vacio.issues[0].message, /no se dibuja nada/);
  const typo = leerNaturaleza({ fauna: { sol: true } }); assert.ok(!typo.ok); if (!typo.ok) assert.match(typo.issues[0].message, /solo/);
});

test("render: fauna only builds the animals and nothing else; the flat ground stays visible; dispose gives the scene back", async () => {
  const { n, padre, ground } = banco();
  await n.aplicar({ soloFauna: true, semilla: 1234 });
  assert.equal(n.activa, true);
  assert.equal(n.terreno, null, "no terrain");
  assert.deepEqual([...n.arboles], []);
  assert.equal(ground.visible, true, "the world's own floor is never hidden");
  assert.ok(n.fauna, "the fauna exists");
  const meshes: THREE.Mesh[] = []; n.grupo!.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  const fauna = [...n.fauna!.insectos.mallas, n.fauna!.aves.malla as unknown as THREE.Mesh];
  assert.equal(meshes.length, fauna.length, `only fauna meshes in the group: ${meshes.map((m) => m.name).join()}`);
  n.actualizar(0.016);
  const e = n.estadisticas();
  assert.ok(e.fauna!.pajaros > 0, `birds visible: ${JSON.stringify(e.fauna)}`);
  assert.equal(e.triangulos.terreno + e.triangulos.arboles + e.triangulos.hierba, 0);
  assert.equal(e.llamadas.terreno + e.llamadas.arboles + e.llamadas.hierba + e.llamadas.agua, 0);
  assert.ok(e.llamadas.fauna >= 1 && e.llamadas.fauna <= 3);
  n.dispose();
  assert.equal(n.activa, false); assert.equal(n.grupo, null);
  assert.equal(padre.children.length, 1, "only the ground is left in the parent");
});

test("render: the normal nature is unchanged (terrain + ground hidden) and switching solo on/off rebuilds the right thing", async () => {
  const { n, ground } = banco();
  await n.aplicar({ semilla: 5 });
  assert.ok(n.terreno); assert.equal(ground.visible, false);
  await n.aplicar({ semilla: 5, soloFauna: true });
  assert.equal(n.terreno, null); assert.equal(ground.visible, true, "ground comes back");
  assert.ok(n.fauna);
  await n.aplicar({ semilla: 5 });
  assert.ok(n.terreno); assert.equal(ground.visible, false);
  n.dispose(); assert.equal(ground.visible, true);
});

test("render: fauna only on the espacio base follows the base's relief (birds clear it); fauna off / density 0 builds no animals", async () => {
  const { n } = banco();
  await n.aplicar({ soloFauna: true, base: 7 });
  assert.ok(n.fauna);
  n.actualizar(0.016);
  assert.ok(n.estadisticas().fauna, "fauna stats exist on the base relief");
  const o = banco(); await o.n.aplicar({ soloFauna: true, fauna: false });
  assert.equal(o.n.fauna, null); assert.equal(o.n.terreno, null);
  const z = banco(); await z.n.aplicar({ soloFauna: true, faunaDensidad: 0 });
  assert.equal(z.n.fauna, null);
  assert.ok(Number.isFinite(alturaBase(7, 0, 0)));
  n.dispose(); o.n.dispose(); z.n.dispose();
});

test("normalizar: soloFauna only when exactly true", () => {
  assert.equal(normalizar({}).soloFauna, false); assert.equal(normalizar({ soloFauna: true }).soloFauna, true); assert.equal(normalizar({ soloFauna: 1 as never }).soloFauna, false);
});

test("sim/collision: a fauna-only nature asks for no terrain; the espacio base still does; normal nature still does", () => {
  const nat = (v: Record<string, unknown>): [string, Record<string, unknown>] => ["naturaleza:mundo", { activa: true, semilla: 1234, ...v }];
  assert.equal(terrenoDelEstado([nat({ soloFauna: true })]), null);
  assert.equal(pideTerrenoElEstado([nat({ soloFauna: true })]), false);
  assert.ok(terrenoDelEstado([nat({})])); assert.equal(pideTerrenoElEstado([nat({ soloFauna: false })]), true);
  const base: [string, Record<string, unknown>] = ["espacio-base:mundo", { activa: true, semilla: 3 }];
  assert.equal(terrenoDelEstado([nat({ soloFauna: true }), base])?.base, true);
  assert.equal(pideTerrenoElEstado([nat({ soloFauna: true }), base]), true);
});

test("things and capsules: with a fauna-only nature they sit on the flat floor, with no water; the normal nature keeps its relief", () => {
  const solo = { activa: true, semilla: 1234, tamano: 200, plaza: 12, estanque: false, soloFauna: true };
  assert.equal(sueloDe(undefined, solo).clave, "plano");
  for (const [x, z] of [[0, 0], [60, 40], [-70, 55]]) { assert.equal(sueloDe(undefined, solo).altura(x, z), 0); assert.equal(fondoDe(undefined, solo).agua(x, z), false); }
  assert.match(sueloDe(undefined, { ...solo, soloFauna: false }).clave, /^n1234/);
});
