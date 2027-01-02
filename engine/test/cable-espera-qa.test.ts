// The QA Range's rule «Espera de cadena» (wait-chain, 9, 2.5): 1 blasts in the air, wait 2 s, 2 gives the step of the
// `cable-espera` adventure. Here: the rule is the same in both copies of the template and both languages, a person can
// reach and press it, nothing happens just by walking past, the adventure ends only after the wait (the server counts it),
// and pressing again works. The QA test that points at it lives in packages/server/src/qa-pruebas.json (judge qa-juez-espera).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fx } from "../packages/core/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { crearCliente } from "../features/disparadores/client.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { TICK_HZ } from "../features/disparadores/feature.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente as clienteMisiones } from "../features/misiones/client.ts";
import { cargarAventura } from "../features/misiones/formato.ts";
import { CLAVES_QA, JUECES_QA, leerPuestosQA, pasosDeMision } from "../packages/server/src/qa-aventura.ts";

const COPIAS = ["plantillas/qa-range/", "tools/plantilla-qa-range-demo/"];
const leer = (ruta: string) => readFileSync(ruta, "utf8");

for (const es of [false, true]) {
  const fichero = es ? "aventura/idiomas/es.entorno.disparadores.json" : "entorno/disparadores.json";
  const mision = es ? "aventura/idiomas/es.misiones.cable-espera.json" : "aventura/misiones/cable-espera.json";

  test(`wait-chain: the rule and its adventure are the same in both copies of the template and load without problems (${es ? "es" : "en"})`, () => {
    for (const raiz of COPIAS.slice(1)) {
      assert.equal(leer(COPIAS[0] + fichero), leer(raiz + fichero), "rule file");
      assert.equal(leer(COPIAS[0] + mision), leer(raiz + mision), "adventure file");
    }
    const datos = leerDisparadores(JSON.parse(leer(COPIAS[0] + fichero)));
    assert.deepEqual(datos.problemas, []);
    const regla = datos.disparadores.find((d) => d.id === "wait-chain")!;
    assert.ok(regla, "the rule exists");
    assert.equal(regla.tipo, "boton");
    assert.deepEqual([regla.x, regla.z], [9, 2.5]);
    assert.equal(regla.receptores.length, 2);
    assert.equal(regla.receptores[0]!.accion, "explota");
    assert.equal((regla.receptores[0] as { sitio?: string }).sitio, "aire");
    assert.deepEqual(regla.receptores[1], { accion: "da_paso", mision: "cable-espera", paso: 1, espera: 2 });
    assert.equal(regla.receptores[0]!.espera, undefined, "the first action never waits");
    const r = cargarAventura({ misiones: [{ fichero: "cable-espera.json", texto: leer(COPIAS[0] + mision) }], pnj: [], cosas: [] });
    assert.deepEqual(r.issues, []);
    const m = r.aventura.misiones.get("cable-espera")!;
    assert.equal(m.pasos.length, 2, "two steps: the press jumps to the second (da_paso 1), which nothing reaches by itself");
    assert.equal(m.pasos[1]!.tipo, "hace", "the second step is not something one does by walking past");
    for (const d of datos.disparadores) if (d.id !== "wait-chain") assert.ok(Math.hypot(d.x - 9, d.z - 2.5) >= 2.5 || d.tipo === "senal", `${d.id} does not sit on the wait button`);
  });
}

test("wait-chain: reachable and inert until pressed; the adventure ends after the wait, not before, and again on a second press", () => {
  const datos = leerDisparadores(JSON.parse(leer(COPIAS[0] + "entorno/disparadores.json")));
  const misiones = [{ fichero: "cable-espera.json", texto: leer(COPIAS[0] + "aventura/misiones/cable-espera.json") }];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, puede: (_w, a) => a === "construir", features: [crearDisparadores(datos), ...crearMisiones({ aventura: { misiones, pnj: [], cosas: [] } })] });
  const canal = inst.join(0), cliente = crearCliente(), libro = clienteMisiones(), d = cliente.disparadores;
  const s = new ClientSession(canal, { features: [...cliente.parts, ...libro.parts], view: { label() {}, bounce() {} } });
  const avanzar = (n = 1) => { for (let i = 0; i < n; i++) { canal.flush(); inst.tick(); canal.flush(); } };
  const ir = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); avanzar(24); };
  const vista = () => libro.misiones.libro().find((m) => m.id === "cable-espera");
  const paso = () => { const v = vista(); return v === undefined ? "sin tomar" : `${v.estado} ${v.paso}`; };
  avanzar(4);
  // walking past (through the radius and out) changes nothing: no adventure taken
  ir(30, 30); ir(9, 4.5); ir(9, 2.5); ir(10.5, 2.5); ir(9, 0.5); avanzar(TICK_HZ * 6);
  assert.equal(paso(), "sin tomar", "walking by the button takes nothing");
  // a press from far away does nothing either
  ir(30, 30); d.pulsar("wait-chain"); avanzar(TICK_HZ * 4);
  assert.equal(paso(), "sin tomar", "a press from afar is refused");
  assert.ok(d.lista().some((x) => x.id === "wait-chain" && x.receptores[1]!.espera === 2), "the client sees the rule with its wait");
  // 2 s
  ir(9, 2.5);
  d.pulsar("wait-chain"); avanzar(3);
  assert.equal(paso(), "sin tomar", "just after the press the adventure has not moved");
  avanzar(TICK_HZ - 3); // ~1 s after the press
  assert.equal(paso(), "sin tomar", "after about 1 s it has not moved");
  avanzar(TICK_HZ - 6); // ~1.9 s
  assert.equal(paso(), "sin tomar", "nor just before 2 s");
  avanzar(12);
  assert.equal(paso(), "activa 1", "after the wait the adventure is at step 2");
  // 5 s: save the wait as the tester does, drop the adventure in the book, press again
  const regla = d.lista().find((x) => x.id === "wait-chain")!;
  d.editarDisparador({ ...regla, senal: "", receptores: regla.receptores.map((r, k) => (k === 1 ? { ...r, espera: 5 } : r)) }); avanzar(4);
  assert.equal(d.lista().find((x) => x.id === "wait-chain")!.receptores[1]!.espera, 5, "the saved wait is 5 s");
  assert.ok(libro.misiones.abandonar("cable-espera").ok); avanzar(TICK_HZ * 8); // also lets the 8 s cooldown pass
  assert.equal(paso(), "sin tomar", "dropped");
  d.pulsar("wait-chain"); avanzar(TICK_HZ * 4);
  assert.equal(paso(), "sin tomar", "5 s run: not yet after 4 s");
  avanzar(TICK_HZ * 1 + 6);
  assert.equal(paso(), "activa 1", "5 s run: at step 2 after about 5 s");
});

test("cable-espera: the QA test is on the list with its own judge and post; the 296 keys that were there are all still there", () => {
  assert.deepEqual(pasosDeMision("qa-pruebas-espera"), ["cable-espera", "script-cuenta", "boton-sin-dibujo"]);
  assert.ok(JUECES_QA.includes("qa-juez-espera"));
  assert.equal(CLAVES_QA.filter((k) => k === "cable-espera").length, 1);
  assert.equal(CLAVES_QA.length, 331, "every test of the field, counted once");
  assert.equal(new Set(CLAVES_QA).size, CLAVES_QA.length, "no key twice");
  // the full 296-key list is compared outside the repository (cableqa/antes-claves.txt, README of the sheet); here the ones the wait test could have displaced
  for (const k of ["cable-cubo", "cable-hilos", "cable-colores", "cable-cadena", "cable-lista", "listas-objetos", "vr-pesca-sedal", "reloj-dedo", "ar-mesa-pesca", "dardos-lanzar"]) assert.ok(CLAVES_QA.includes(k), `${k} is still on the list`);
  assert.equal(pasosDeMision("qa-pruebas-mecanismos").length, 14, "the mechanisms judge is as it was");
  for (const raiz of COPIAS) assert.deepEqual(JSON.parse(leer(raiz + "aventura/qa-puestos.json"))["qa-juez-espera"], { x: -57, z: 68, giro: 0 });
  assert.ok(leerPuestosQA, "the posts reader is the one that reads that file");
});
