import { test } from "node:test";
import assert from "node:assert/strict";
import * as cables from "../features/disparadores/hilos.ts";

const a = { x: 0, y: 1, z: 0 }, b = { x: 4, y: 3, z: 0 };
test("wire: quadratic control uses horizontal distance and caps the lift", () => {
  assert.deepEqual(cables.control(a, b), { x: 2, y: 4.4, z: 0 });
  assert.deepEqual(cables.control(a, { ...b, x: 40 }), { x: 20, y: 6.4, z: 0 });
});

const boton = { ...a, id: "uno", tipo: "boton" as const, receptores: [{ accion: "explota", ...b }, { accion: "suena", sonido: "golpe" }] };
const zona = { ...boton, id: "dos", tipo: "zona" as const, receptores: [{ accion: "muestra", objeto: "puerta" }] };
test("wire: only while building; only the chosen trigger is thick and opaque, untargeted actions are badges", () => {
  const ds = [boton, zona];
  const plano = cables.crearPlano();
  assert.deepEqual(plano.lista(ds, false, "uno"), []);
  const hs = plano.lista(ds, true, "uno", (id) => id === "puerta" ? b : null);
  assert.deepEqual(hs.map(h => [h.id, h.estilo.numero, h.opacidad, h.elegido]), [["uno", 1, 1, true], ["uno", 2, 1, true], ["dos", 1, 0.3, false]]);
  assert.deepEqual(hs[0].origen, { ...a, y: 1.9 });
  assert.deepEqual(hs[0].curva.at(-1), b);
  assert.equal(hs[0].curva[22].x, 3.52);
  assert.deepEqual(hs[1].curva, []);
  assert.deepEqual(hs[2].origen, { ...a, y: 1.5 });
  assert.deepEqual(hs[2].curva.at(-1), b);
  const sin = plano.lista(ds, true, "");
  assert.ok(sin.every(h => h.opacidad === 0.3 && !h.elegido));
  assert.equal(hs[0].curva, sin[0].curva);
  assert.equal(plano.lista(ds, true, ""), sin, "identical state does not request another draw");
});
test("wire: signal, named explosion before coordinates, mover, exit, local eye and disabled style", () => {
  const senal = { ...boton, tipo: "senal" as const, receptores: [{ accion: "explota", objeto: "perdido", ...b }, { accion: "mueve", objeto: "ascensor" }] };
  const plano = cables.crearPlano();
  const hs = plano.lista([senal, { ...zona, alSalir: [{ accion: "teletransporta", ...a }] }], true, "uno",
    (id, accion) => id === "ascensor" && accion === "mueve" ? b : null,
    (d, r, numero) => ({ numero, color: "#8FC46B", visible: r.accion !== "muestra", apagado: d.id === "uno" }));
  assert.deepEqual(hs[0].origen, a);
  assert.equal(hs[0].curva.length, 0);
  assert.equal(hs[1].estilo.apagado, true);
  assert.deepEqual(hs[1].curva.at(-1), b);
  assert.equal(hs.length, 3);
  assert.deepEqual(hs[2].curva.at(-1), a);
});

import { crearCliente } from "../features/disparadores/client.ts";
import type { ClientApi, Msg } from "../packages/feature/src/index.ts";
import * as THREE from "three/webgpu";

test("wire: only a server confirmation for the selected wire starts the pulse", () => {
  const { parts, disparadores } = crearCliente();
  const eventos = new Map<string, (m: Msg) => void>(), llamadas: (string | undefined)[] = [];
  const destellos: string[] = [];
  parts[0].setup({ on: (k: string, f: (m: Msg) => void) => eventos.set(k, f), state: { onChange() {}, get: (id: string) => id === boton.id ? boton : zona },
    view: { bounce() {}, marcaSuelo: (id: string) => destellos.push(id), hilos: (_: unknown, id?: string) => llamadas.push(id) } } as unknown as ClientApi);
  const disparar = (disparador: string) => eventos.get("disparado")!({ disparador });
  disparar("uno");
  disparadores.verHilos(cables.crearPlano().lista([boton], true, "uno"));
  disparar("dos");
  assert.deepEqual(llamadas, [undefined]);
  disparar("uno");
  disparadores.verHilos([]);
  disparar("uno");
  assert.deepEqual(llamadas, [undefined, "uno", undefined]);
  assert.deepEqual(destellos, Array(3).fill("disparadores:uno"));
});

test("wire: lazy, bounded, sleeps at rest and after 300 ms, clears on close", async () => {
  const { crearHilos } = await import("../packages/render/src/hilos-cable.ts");
  const world = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  const vista = crearHilos({ world, camera });
  vista.update(0);
  assert.equal(world.children.length, 0);
  const hs = cables.crearPlano().lista([boton, zona], true, "uno");
  vista.poner(hs);
  assert.ok(vista.busy());
  vista.update(1);
  assert.equal(vista.lista().length, 3);
  assert.ok(world.children.length > 0);
  assert.ok(!vista.busy());
  vista.poner(hs, "uno");
  vista.update(10);
  vista.update(160);
  assert.ok(vista.busy());
  vista.update(310);
  assert.ok(!vista.busy());
  const muchos = Array.from({ length: 70 }, (_, i) => ({ ...hs[0], id: String(i), origen: { ...a, x: i } })).reverse();
  vista.poner(muchos);
  vista.update(400);
  assert.equal(vista.lista().length, 64);
  assert.ok(!vista.lista().some(h => h.id === "69"));
  camera.position.x = 70;
  vista.update(410);
  assert.ok(!vista.lista().some(h => h.id === "0"));
  vista.poner([]);
  vista.update(500);
  assert.equal(world.children.length, 0);
  assert.ok(!vista.busy());
  vista.dispose();
});

import { abrirHilos, type FuentesHilos } from "../apps/plaza/hilos-constructor.ts";
import type { HiloCable } from "../packages/feature/src/index.ts";

test("wire: drawer keyboard focus and cube picking select one source, closing detaches both listeners", () => {
  const eventos = new Map<string, (e: unknown) => void>();
  const panel = {
    addEventListener(tipo: string, fn: (e: unknown) => void) { eventos.set(tipo, fn); },
    removeEventListener(tipo: string) { eventos.delete(tipo); },
  } as unknown as HTMLElement;
  let vistos: readonly HiloCable[] = [], suscripciones = 0;
  const alCambiar = () => { suscripciones++; return () => { suscripciones--; return true; }; };
  const fuentes: FuentesHilos = {
    disparadores: { lista: () => [boton, zona].map(d => ({ ...d, nombre: d.id, radio: 2, alcance: 2, frase: "", cooldown: 0, unSoloUso: false, usos: 0, enEspera: false, agotado: false })),
      verHilos: lista => { vistos = lista; }, alCambiar },
    movedores: { uno: () => null, alCambiar }, persona: () => null,
  };
  const ui = abrirHilos(fuentes, () => [{ id: "o1", nombre: "puerta", ...b }], panel);
  assert.deepEqual(vistos[2].curva.at(-1), b);
  assert.ok(!vistos.some(h => h.elegido));
  eventos.get("focusin")!({ target: { closest: () => ({ dataset: { cable: "dos" } }) } });
  assert.deepEqual(vistos.filter(h => h.elegido).map(h => h.id), ["dos"]);
  ui.cerrarCajon();
  assert.ok(!vistos.some(h => h.elegido));
  assert.ok(ui.tocar("disparadores:uno"));
  assert.ok(vistos[0].elegido);
  assert.equal(ui.tocar("objetos:uno"), false);
  assert.ok(!vistos.some(h => h.elegido));
  ui.cerrar();
  assert.deepEqual([vistos.length, suscripciones, eventos.size], [0, 0, 0]);
});
