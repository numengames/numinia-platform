import { test } from "node:test";
import assert from "node:assert/strict";
import * as botones from "../features/disparadores/client.ts";
import * as THREE from "three/webgpu";
import { createMarcasSuelo } from "../packages/render/src/marcas-suelo.ts";
import { readFileSync } from "node:fs";
import { fx } from "../packages/core/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { TICK_HZ } from "../features/disparadores/feature.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente as clienteMisiones } from "../features/misiones/client.ts";

const base = { x: 2, y: 1.01, z: 3, lado: 0.96, color: botones.COLOR_MARCA.listo };
const flash = { destello: botones.COLOR_MARCA.pulsado, ms: 300 };
type Cuadrado = THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

test("floor squares: lazy, pooled, shared and idle until a visible change", () => {
  const world = new THREE.Group(), m = createMarcasSuelo(world);
  m.poner("a", null); m.poner("a", flash);
  assert.equal(world.children.length, 0);
  assert.equal(m.busy(), false);
  m.poner("a", base); m.poner("b", { ...base, x: 4 });
  assert.equal(m.busy(), true);
  const [a, b] = world.children as Cuadrado[];
  assert.equal(a.geometry, b.geometry);
  assert.equal(a.material, b.material);
  assert.equal(a.material.transparent, false);
  assert.equal(a.material.polygonOffset, true);
  assert.equal(a.material.color.getHex(), base.color);
  assert.deepEqual(a.position.toArray(), [2, 1.01, 3]);
  assert.equal(a.scale.x, base.lado);
  m.update(); m.poner("a", { ...base });
  assert.equal(m.busy(), false);
  m.poner("a", null);
  assert.equal(m.busy(), true);
  assert.equal(world.children.length, 1);
  m.poner("c", { ...base, color: botones.COLOR_MARCA.gastado });
  assert.equal(world.children[1], a);
  assert.equal(a.material.color.getHex(), botones.COLOR_MARCA.gastado);
  assert.equal(b.material.color.getHex(), base.color);
});

test("a flash sleeps between its edges, restores the latest state and never follows a recycled mesh", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const world = new THREE.Group();
  let permitir = false;
  const m = createMarcasSuelo(world, () => permitir);
  m.poner("a", base); m.update();
  const a = world.children[0] as Cuadrado;
  m.poner("a", flash);
  assert.equal(m.busy(), false, "respect the screen flash policy");
  permitir = true;
  m.poner("a", flash);
  assert.equal(m.busy(), true);
  m.update();
  m.poner("a", { ...base, color: botones.COLOR_MARCA.espera });
  t.mock.timers.tick(299);
  assert.equal(a.material.color.getHex(), flash.destello);
  assert.equal(m.busy(), false);
  t.mock.timers.tick(1);
  assert.equal(a.material.color.getHex(), botones.COLOR_MARCA.espera);
  assert.equal(m.busy(), true);
  m.update(); assert.equal(m.busy(), false);
  m.poner("a", flash); m.poner("a", null); m.poner("b", base); m.update();
  t.mock.timers.tick(300);
  assert.equal(a.material.color.getHex(), base.color);
  assert.equal(m.busy(), false);
});

test("button squares: spent wins over waiting; the flash is not a persistent state", () => {
  assert.equal(typeof botones.estadoMarca, "function");
  assert.equal(botones.estadoMarca({ enEspera: false, agotado: false }), "listo");
  assert.equal(botones.estadoMarca({ enEspera: true, agotado: false }), "espera");
  assert.equal(botones.estadoMarca({ enEspera: false, agotado: true }), "gastado");
  assert.equal(botones.estadoMarca({ enEspera: true, agotado: true }), "gastado");
  assert.deepEqual(botones.COLOR_MARCA, { listo: 0x018ea1, pulsado: 0xffffff, espera: 0x0d5f6b, gastado: 0x8e857d });
});

for (const fichero of ["entorno/disparadores.json", "aventura/idiomas/es.entorno.disparadores.json"]) {
  test(`QA buttons: only a confirmed press flashes its own square (${fichero})`, (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const datos = leerDisparadores(JSON.parse(readFileSync(`plantillas/qa-range/${fichero}`, "utf8")));
    assert.deepEqual(datos.problemas, []);
    const archivo = fichero.startsWith("entorno/") ? "misiones/cable-cubo.json" : "idiomas/es.misiones.cable-cubo.json";
    const texto = readFileSync(`plantillas/qa-range/aventura/${archivo}`, "utf8");
    const aventura = { misiones: [{ fichero: "cable-cubo.json", texto }], pnj: [], cosas: [] };
    const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, puede: () => false,
      features: [crearDisparadores(datos), ...crearMisiones({ aventura })] });
    const canal = inst.join(0), cliente = botones.crearCliente(), libro = clienteMisiones();
    const estado = () => libro.misiones.libro().find((m) => m.id === "cable-cubo")?.estado;
    const world = new THREE.Group(), marcas = createMarcasSuelo(world);
    const placed = new Set<string>();
    const s = new ClientSession(canal, { features: [...cliente.parts, ...libro.parts], view: {
      label() {}, bounce() {}, marcaSuelo: marcas.poner,
      place(key, o) { if (o) placed.add(key); else placed.delete(key); },
    } });
    const avanzar = (n = 3) => { for (let i = 0; i < n; i++) { canal.flush(); inst.tick(); canal.flush(); } };
    // Stand between the two groups so both are inside the state radius after the interest refresh.
    avanzar();
    inst.sim.tf.cols.x[s.entity] = fx(-20); inst.sim.tf.cols.z[s.entity] = fx(40); avanzar(TICK_HZ);
    const buttons = datos.disparadores.filter((d) => d.tipo === "boton");
    assert.deepEqual(placed, new Set(buttons.map((d) => `disparadores:${d.id}`)), "only cubes use the block model");
    assert.equal(world.children.length, buttons.length, "no marks for zones or signals");
    const color = (x: number, z = 7.5) => (world.children.find((m) => m.position.x === x && m.position.z === z) as Cuadrado).material.color.getHex();
    assert.equal(color(-50, 72), botones.COLOR_MARCA.listo, "a lock does not stop firing");
    assert.equal(color(-47, 72), botones.COLOR_MARCA.gastado, "an off switch dims the square");
    assert.equal(cliente.disparadores.lista().find(d => d.id === "cable-spark")?.agotado, false);
    assert.equal(color(5), botones.COLOR_MARCA.listo);
    inst.sim.tf.cols.x[s.entity] = fx(5); inst.sim.tf.cols.z[s.entity] = fx(7.5); avanzar();
    cliente.disparadores.pulsar("blast-air");
    assert.equal(color(5), botones.COLOR_MARCA.listo, "no optimistic flash");
    avanzar();
    assert.equal(color(5), flash.destello);
    assert.equal(color(9), botones.COLOR_MARCA.listo);
    t.mock.timers.tick(300);
    assert.equal(color(5), botones.COLOR_MARCA.espera);
    cliente.disparadores.pulsar("blast-air"); avanzar();
    assert.equal(color(5), botones.COLOR_MARCA.espera, "no flash on rejection");
    avanzar(3 * TICK_HZ);
    assert.equal(color(5), botones.COLOR_MARCA.listo);
    assert.equal(estado(), "activa", "the reusable button starts the test without build permission");
    inst.sim.tf.cols.x[s.entity] = fx(9); avanzar(TICK_HZ);
    assert.equal(estado(), "hecha", "a spent single-use button must not block later testers");
    cliente.disparadores.pulsar("cable-once"); avanzar();
    assert.equal(color(9), flash.destello);
    t.mock.timers.tick(300);
    assert.equal(color(9), botones.COLOR_MARCA.gastado);
  });
}
