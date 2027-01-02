// EFX4: an explosion in four beats as an engine effect. The pure rules (render/explosion-politica.ts), the drawing (render/explosion.ts with a
// real three.js scene in Node), the page API (`view.efectos.explosion`) and the cable's `explota` end to end (features/explosion).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { EXPLOSIONES_MAX, PERFILES, REDUCIDO_FIN_MS, SACUDIDA_CERCA_M, TIEMPOS, alcanceDeSacudida, azar, estadoNuevo, explosion as estadoDe, perfilDeNivel, sacudidaPorDistancia, sitioValido, tamanoValido } from "../packages/render/src/explosion-politica.ts";
import { crearExplosiones } from "../packages/render/src/explosion.ts";
import type { EfectosVista } from "../packages/feature/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { crearDisparadores, leerDisparador, leerDisparadores, leerReceptor } from "../features/disparadores/server.ts";
import { ACCIONES } from "../features/disparadores/feature.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { fraseDeCable } from "../features/disparadores/cable-frase.ts";
import { herramientaDe, leerSalida, referenciasMalas } from "../features/disparadores/cable-decir.ts";
import { crearExplosion, lugarDe } from "../features/explosion/server.ts";
import { crearCliente as clienteExplosion } from "../features/explosion/client.ts";
import { explosion as decl, CERCA_M } from "../features/explosion/feature.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");

// ---------- the pure rules ----------
test("EFX4 beats: flash at 80 ms, fireball from 50 ms to 1.0 s, smoke from 0.3 s, fade over 0.5 s, gone at 1.5 s", () => {
  const e = (ms: number, sitio: "suelo" | "aire" = "suelo") => ({ ...estadoDe(sitio, ms) });
  assert.equal(TIEMPOS.flash, 80); assert.equal(TIEMPOS.fuegoCrece, 300); assert.equal(TIEMPOS.humoHasta, 1000); assert.equal(TIEMPOS.desvanece, 500); assert.equal(TIEMPOS.fin, 1500);
  const a0 = e(0);
  assert.equal(a0.viva, true); assert.ok(a0.flash > 0, "the flash starts at once"); assert.equal(a0.fuegoActivo, false); assert.equal(a0.humoActivo, false);
  assert.ok(e(79).flash > 0 && e(80).flash === 0, "the flash lasts 80 ms");
  const f100 = e(100), f300 = e(300), f700 = e(700);
  assert.equal(f100.fuegoActivo, true); assert.ok(f100.fuegoK > 0 && f100.fuegoK < 1, "the fireball is bursting");
  assert.ok(e(299).fuegoK < 1 && Math.abs(e(300).fuegoK - 1) < 1e-9, "it reaches full size at 0.3 s");
  assert.equal(f300.fuegoM, 1); assert.ok(f700.fuegoM > 0 && f700.fuegoM < 1, "then it burns out until 1.0 s");
  assert.equal(e(999).fuegoActivo, true); assert.equal(e(1000).fuegoActivo, false, "no fireball from 1.0 s");
  assert.equal(e(299).humoActivo, false); assert.equal(e(301).humoActivo, true, "the smoke takes over at 0.3 s");
  assert.equal(e(1000).alfa, 1); assert.ok(e(1250).alfa > 0.4 && e(1250).alfa < 0.6, "halfway through the fade"); assert.ok(e(1499).alfa < 0.01);
  assert.equal(e(1500).viva, false); assert.equal(e(9999).viva, false); assert.equal(e(-5).viva, false); assert.equal(estadoDe("suelo", Number.NaN).viva, false, "a clock that is not a number is nothing");
  // the ring: a shock ring on the ground lasts 520 ms, the air ring 420 ms
  assert.equal(e(500, "suelo").anilloActivo, true); assert.equal(e(530, "suelo").anilloActivo, false);
  assert.equal(e(400, "aire").anilloActivo, true); assert.equal(e(430, "aire").anilloActivo, false);
  // chunks fly 700 ms
  assert.equal(e(699).trozosActivo, true); assert.equal(e(701).trozosActivo, false);
});

test("EFX4 reduced motion: no flash, no ring, no smoke, no chunks — the fireball stands still at full size and only fades, shorter", () => {
  for (let ms = 0; ms < REDUCIDO_FIN_MS; ms += 20) {
    const s = estadoDe("suelo", ms, true);
    assert.equal(s.viva, true, `${ms}`); assert.equal(s.flash, 0); assert.equal(s.anilloActivo, false); assert.equal(s.humoActivo, false); assert.equal(s.trozosActivo, false);
    assert.equal(s.fuegoK, 1, "not bursting: it does not move"); assert.equal(s.fuegoM, 1);
  }
  assert.equal(estadoDe("suelo", 0, true).alfa, 1); assert.ok(estadoDe("suelo", REDUCIDO_FIN_MS - 10, true).alfa < 0.2);
  assert.equal(estadoDe("suelo", REDUCIDO_FIN_MS, true).viva, false, "gone sooner than the 1.5 s of the full one");
  assert.ok(REDUCIDO_FIN_MS < TIEMPOS.fin);
});

test("EFX4 the evaluation writes into the object it is given (no allocation per frame) and is the same twice", () => {
  const fuera = estadoNuevo();
  const r = estadoDe("aire", 321, false, fuera);
  assert.equal(r, fuera, "same object back");
  assert.deepEqual({ ...fuera }, { ...estadoDe("aire", 321) });
  estadoDe("suelo", 5000, false, fuera);
  assert.equal(fuera.viva, false); assert.equal(fuera.alfa, 0); assert.equal(fuera.flash, 0, "an old state is wiped");
});

test("EFX4 distance rule for the shake: medium near, small at up to double, none beyond; it grows with the size; unknown places never shake", () => {
  assert.equal(sacudidaPorDistancia(0), "mediana"); assert.equal(sacudidaPorDistancia(SACUDIDA_CERCA_M), "mediana");
  assert.equal(sacudidaPorDistancia(SACUDIDA_CERCA_M + 0.1), "pequena"); assert.equal(sacudidaPorDistancia(SACUDIDA_CERCA_M * 2), "pequena");
  assert.equal(sacudidaPorDistancia(SACUDIDA_CERCA_M * 2 + 0.1), null, "from far: no shake");
  assert.equal(sacudidaPorDistancia(60), null);
  assert.ok(alcanceDeSacudida(3) > alcanceDeSacudida(1) && alcanceDeSacudida(0.5) < alcanceDeSacudida(1));
  assert.equal(sacudidaPorDistancia(20, 2), "mediana", "a bigger blast is felt from further");
  assert.equal(sacudidaPorDistancia(-1), null); assert.equal(sacudidaPorDistancia(Number.NaN), null); assert.equal(sacudidaPorDistancia(Infinity), null);
  assert.ok(alcanceDeSacudida(99) <= 36 && alcanceDeSacudida(0) >= 6);
});

test("EFX4 inputs are clamped, never refused: site, size and tier fall back to the plain ones", () => {
  assert.equal(sitioValido("aire"), "aire"); assert.equal(sitioValido("lava"), "suelo"); assert.equal(sitioValido(undefined), "suelo");
  assert.equal(tamanoValido(2), 2); assert.equal(tamanoValido(99), 3); assert.equal(tamanoValido(0), 0.5); assert.equal(tamanoValido("x"), 1); assert.equal(tamanoValido(undefined), 1);
  assert.equal(perfilDeNivel("zzz"), PERFILES.A); assert.equal(perfilDeNivel(undefined), PERFILES.A);
  assert.ok(PERFILES.D.fuego < PERFILES.A.fuego && PERFILES.D.humo < PERFILES.A.humo && PERFILES.D.trozos === 0, "an old phone draws less (and no chunks)");
  assert.ok(PERFILES.A.fuego >= PERFILES.B.fuego && PERFILES.B.fuego >= PERFILES.C.fuego && PERFILES.C.fuego >= PERFILES.D.fuego);
});

test("EFX4 the same seed gives the same variation, another gives another, always in [0, 1)", () => {
  assert.equal(azar(7, 3), azar(7, 3)); assert.notEqual(azar(7, 3), azar(8, 3)); assert.notEqual(azar(7, 3), azar(7, 4));
  for (let i = 0; i < 200; i++) { const v = azar(i * 13, i); assert.ok(v >= 0 && v < 1); }
});

// ---------- the drawing, with a real three.js scene ----------
function banco(o: { reducido?: boolean; xr?: boolean; yo?: { x: number; y: number; z: number } | null; nivel?: string } = {}) {
  const world = new THREE.Group(), cam = new THREE.PerspectiveCamera(60, 1, 0.1, 500); cam.position.set(0, 1.6, 10); cam.lookAt(0, 1, 0); cam.updateMatrixWorld(true);
  const sacudidas: string[] = [];
  const est = { reducido: o.reducido === true, xr: o.xr === true, yo: o.yo === undefined ? { x: 0, y: 0, z: 0 } : o.yo, nivel: o.nivel ?? "A" };
  const ex = crearExplosiones({ world, mira: () => cam, reducido: () => est.reducido, enXR: () => est.xr, yo: () => est.yo, nivel: () => est.nivel, sacudir: (t) => { sacudidas.push(t); } });
  const visibles = (): THREE.Object3D[] => { const v: THREE.Object3D[] = []; world.traverse((x) => { if ((x as THREE.Mesh).isMesh && x.visible) { let up: THREE.Object3D | null = x, ok = true; while (up) { if (!up.visible) ok = false; up = up.parent; } if (ok) v.push(x); } }); return v; };
  return { world, cam, ex, sacudidas, est, visibles };
}
const P = { x: 0, y: 0, z: 0 };
const ahora = () => performance.now();

test("EFX4 cold by default: nothing is built before the first explosion, nothing runs when none is alive", () => {
  const b = banco();
  assert.equal(b.world.children.length, 0, "no geometry, no group, no material until asked");
  assert.equal(b.ex.construidas(), 0); assert.equal(b.ex.ocupado(), false); assert.equal(b.ex.actualizar(ahora()), false);
  b.ex.explosion(P, "suelo", 1, ahora() - 3000);
  assert.equal(b.ex.construidas(), 0, "an explosion already over when asked builds nothing");
  b.ex.explosion({ x: Number.NaN, y: 0, z: 0 }); b.ex.explosion(null as unknown as typeof P);
  assert.equal(b.ex.vivas(), 0, "junk is ignored, never thrown");
});

test("EFX4 pool: four at once, the fifth reuses the oldest; a finished one is reused without building again", () => {
  const b = banco(); const t0 = ahora();
  for (let i = 0; i < EXPLOSIONES_MAX; i++) b.ex.explosion({ x: i, y: 0, z: 0 }, "suelo", 1, t0 - i * 10);
  assert.equal(b.ex.vivas(), EXPLOSIONES_MAX); assert.equal(b.ex.construidas(), EXPLOSIONES_MAX);
  const grupos = b.world.children.length;
  b.ex.explosion({ x: 9, y: 0, z: 0 }, "aire", 1, t0 + 50);
  assert.equal(b.ex.vivas(), EXPLOSIONES_MAX, "the oldest one went; still four"); assert.equal(b.ex.construidas(), EXPLOSIONES_MAX, "none built"); assert.equal(b.world.children.length, grupos, "no new group in the scene");
  // everything ends: after 1.5 s all are hidden and a new one reuses a built slot
  b.ex.actualizar(t0 + 3000);
  assert.equal(b.ex.vivas(), 0); assert.equal(b.ex.ocupado(), false); assert.equal(b.visibles().length, 0, "nothing drawn once all are over");
  b.ex.explosion(P, "suelo", 1, ahora());
  assert.equal(b.ex.construidas(), EXPLOSIONES_MAX, "reused"); assert.equal(b.ex.vivas(), 1);
  // the geometry is shared by every explosion: a handful of geometries, not a set per explosion
  const geos = new Set<THREE.BufferGeometry>(); b.world.traverse((x) => { if ((x as THREE.Mesh).isMesh) geos.add((x as THREE.Mesh).geometry); });
  assert.ok(geos.size <= 6, `shared geometry: ${geos.size}`);
});

test("EFX4 the picture follows the beats: flash first, fireball, black smoke later, ring on the ground or in the air, nothing at the end", () => {
  const b = banco(); const t0 = ahora();
  const draw = (ms: number) => { b.ex.actualizar(t0 + ms); return b.visibles().length; };
  b.ex.explosion(P, "suelo", 1, t0);
  const n0 = draw(10), n150 = draw(150), n600 = draw(600), n1400 = draw(1400), n1600 = draw(1600);
  assert.ok(n0 > 0, "something at once (the flash and the ring)"); assert.ok(n150 > n0 - 1, "the fireball joins");
  assert.ok(n600 > 0); assert.equal(n1600, 0, "gone at 1.5 s"); assert.ok(n1400 > 0 && n1400 < n600, "only smoke is left near the end");
  // the shapes are flat on the camera's side but behind the point: further from the viewer than the point itself
  const cara = b.world.children[0]!.children[0]!;
  const dPunto = b.cam.position.distanceTo(new THREE.Vector3(0, 0, 0)), dCara = b.cam.position.distanceTo(cara.getWorldPosition(new THREE.Vector3()));
  assert.ok(dCara > dPunto, `drawn behind the point (${dCara.toFixed(2)} > ${dPunto.toFixed(2)})`);
  // never writes depth, so a body in front of it is never covered by it
  b.world.traverse((x) => { const m = (x as THREE.Mesh).material as THREE.Material | undefined; if (m) assert.equal(m.depthWrite, false); });
  // ground vs air: the ground ring lies along the floor (its group is turned flat), the air ring faces the viewer (not turned flat)
  const anillos = (sitio: "suelo" | "aire"): string[] => {
    const bb = banco(); const u0 = ahora(); bb.ex.explosion({ x: 0, y: sitio === "aire" ? 3 : 0, z: 0 }, sitio, 1, u0); bb.ex.actualizar(u0 + 100);
    const k: string[] = [];
    bb.world.traverse((x) => { if ((x as THREE.Mesh).isMesh && (x as THREE.Mesh).geometry.type === "RingGeometry") { let ok = true, up: THREE.Object3D | null = x; while (up) { if (!up.visible) ok = false; up = up.parent; } if (ok) k.push(Math.abs(x.parent!.rotation.x + Math.PI / 2) < 1e-6 ? "suelo" : "aire"); } });
    return k;
  };
  const sue = anillos("suelo"), air = anillos("aire");
  assert.ok(sue.length > 0 && sue.every((k) => k === "suelo"), `ground: the ring lies on the floor (${sue})`);
  assert.ok(air.length > 0 && air.every((k) => k === "aire"), `air: a ring facing the viewer instead (${air})`);
});

test("EFX4 reduced motion in the drawing: no flash, no ring, no chunks, no shake — a still fireball that only fades, and it is gone sooner", () => {
  const b = banco({ reducido: true }); const t0 = ahora();
  b.ex.explosion(P, "suelo", 1, t0); b.ex.actualizar(t0 + 20);
  assert.deepEqual(b.sacudidas, [], "no shake with reduced motion");
  const tipos = new Set(b.visibles().map((m) => (m as THREE.Mesh).geometry.type));
  assert.ok(!tipos.has("RingGeometry") && !tipos.has("ShapeGeometry") && !tipos.has("BoxGeometry"), `only discs: ${[...tipos]}`);
  const a1 = (b.visibles()[0] as THREE.Mesh).scale.x; b.ex.actualizar(t0 + 200); assert.equal((b.visibles()[0] as THREE.Mesh).scale.x, a1, "still: it does not grow");
  b.ex.actualizar(t0 + REDUCIDO_FIN_MS + 5); assert.equal(b.ex.vivas(), 0); assert.equal(b.visibles().length, 0);
});

test("EFX4 shake through the one shake path, only for people near: near medium, a little farther small, far none; never in a headset or when the page does not know where it stands", () => {
  const cerca = banco({ yo: { x: 3, y: 0, z: 0 } }); cerca.ex.explosion(P, "suelo", 1, ahora()); assert.deepEqual(cerca.sacudidas, ["mediana"]);
  const medio = banco({ yo: { x: 18, y: 0, z: 0 } }); medio.ex.explosion(P, "suelo", 1, ahora()); assert.deepEqual(medio.sacudidas, ["pequena"]);
  const lejos = banco({ yo: { x: 60, y: 0, z: 0 } }); lejos.ex.explosion(P, "suelo", 1, ahora()); assert.deepEqual(lejos.sacudidas, [], "from far: nothing shakes");
  assert.equal(lejos.ex.vivas(), 1, "but the blast is still drawn for them");
  const grande = banco({ yo: { x: 30, y: 0, z: 0 } }); grande.ex.explosion(P, "suelo", 3, ahora()); assert.deepEqual(grande.sacudidas, ["mediana"], "a size-3 blast is felt from 30 m");
  const xr = banco({ xr: true }); xr.ex.explosion(P, "suelo", 1, ahora()); assert.deepEqual(xr.sacudidas, [], "no shake in a headset"); assert.equal(xr.ex.vivas(), 1);
  const nadie = banco({ yo: null }); nadie.ex.explosion(P, "suelo", 1, ahora()); assert.deepEqual(nadie.sacudidas, [], "unknown place: it cannot say it is near");
  const vertical = banco({ yo: { x: 0, y: 40, z: 0 } }); vertical.ex.explosion(P, "suelo", 1, ahora()); assert.deepEqual(vertical.sacudidas, [], "40 m up is far (the distance is 3D)");
});

test("EFX4 lower tiers draw fewer pieces and no chunks", () => {
  const contar = (nivel: string): number => { const b = banco({ nivel }); const t0 = ahora(); b.ex.explosion(P, "suelo", 1, t0); b.ex.actualizar(t0 + 200); return b.visibles().length; };
  const a = contar("A"), c = contar("C"), d = contar("D");
  assert.ok(a > c && c > d, `A ${a} > C ${c} > D ${d}`);
  const bd = banco({ nivel: "D" }); const t0 = ahora(); bd.ex.explosion(P, "suelo", 1, t0); bd.ex.actualizar(t0 + 200);
  assert.ok(!bd.visibles().some((m) => (m as THREE.Mesh).geometry.type === "BoxGeometry"), "no chunks on tier D");
});

// ---------- the page API and the cable ----------
test("EFX4 the declaration meets the plug's rules and is in both lists; `view.efectos.explosion` is part of the effects API", () => {
  assert.deepEqual(decl.issues, []);
  assert.ok(funciones.some((x) => x.feature.id === "explosion"), "in features/servidor.ts"); assert.ok(paginas.some((x) => x.feature.id === "explosion"), "in features/cliente.ts");
  const api: EfectosVista = { sacudir() {}, marcaGolpe() {}, explosion(p, sitio, tam) { void p; void sitio; void tam; } };
  assert.equal(typeof api.explosion, "function");
  assert.ok((ACCIONES as readonly string[]).includes("explota"));
});

test("EFX4 cable validation: a Result with the reason, never a throw, and the clamps", () => {
  const ok = leerReceptor({ accion: "explota", x: 4, y: 0, z: 2 });
  assert.deepEqual(ok, { accion: "explota", objeto: "", x: 4, y: 0, z: 2, sitio: "suelo", tamano: 1 });
  assert.deepEqual(leerReceptor({ accion: "explota", objeto: "Barril", sitio: "aire", tamano: 99 }), { accion: "explota", objeto: "Barril", x: 0, y: 0, z: 0, sitio: "aire", tamano: 3 });
  assert.deepEqual(leerReceptor({ accion: "explota", x: 99999, z: -99999, y: 1000, tamano: 0.01 }), { accion: "explota", objeto: "", x: 2000, y: 500, z: -2000, sitio: "suelo", tamano: 0.5 });
  assert.match(String(leerReceptor({ accion: "explota" })), /explota: di dónde/);
  assert.match(String(leerReceptor({ accion: "explota" }, "en")), /explota: say where/);
  assert.match(String(leerReceptor({ accion: "explota", x: 1, z: 1, sitio: "lava" })), /«sitio» debe ser "suelo" o "aire", no «lava»/);
  assert.match(String(leerReceptor({ accion: "explota", x: 1, z: 1, tamano: "grande" })), /tamano/);
  for (const basura of [null, undefined, 0, "x", [], {}, { accion: "explota", x: {}, z: [], sitio: 5, tamano: {} }, { accion: "explota", objeto: 7 }, { accion: "explota", x: Number.NaN, z: 1 }]) {
    assert.doesNotThrow(() => leerReceptor(basura as never), JSON.stringify(basura));
  }
  // a whole line: a bad receiver drops the trigger and says which one and why
  assert.match(String(leerDisparador({ id: "b", tipo: "boton", x: 0, z: 0, receptores: [{ accion: "explota", x: 1, z: 1, sitio: "lava" }] })), /receptor 1: .*«sitio»/);
  const l = leerDisparadores({ disparadores: [{ id: "b", tipo: "boton", x: 0, z: 0, receptores: [{ accion: "explota", x: 1, z: 1 }] }, { id: "c", tipo: "boton", x: 0, z: 0, receptores: [{ accion: "explota" }] }] });
  assert.equal(l.disparadores.length, 1); assert.equal(l.problemas.length, 1);
  // the sentence the editor and the agents read, in both languages; the AI's tool offers it with a closed site list
  const frase = (r: Record<string, unknown>, idioma: string) => fraseDeCable({ nombre: "B", tipo: "boton", receptores: [r] }, idioma);
  assert.match(frase({ accion: "explota", x: 4, y: 0, z: 2 }, "es"), /hace explotar \(4, 0, 2\)/);
  assert.match(frase({ accion: "explota", objeto: "Barril" }, "es"), /hace explotar “Barril”/);
  assert.match(frase({ accion: "explota", objeto: "Barril" }, "en"), /it makes “Barril” explode/);
  const h = herramientaDe({ objetos: ["Barril"], movedores: [], misiones: [], sonidos: [], aqui: null }) as unknown as { input_schema: { properties: { receptores: { items: { anyOf: { properties: Record<string, unknown> }[] } } } } };
  const vs = h.input_schema.properties.receptores.items.anyOf.filter((v) => JSON.stringify(v.properties.accion).includes("explota"));
  assert.equal(vs.length, 2, "the AI may name a thing or a point"); assert.ok(vs.every((v) => "sitio" in v.properties && "tamano" in v.properties));
  const s = leerSalida({ tipo: "boton", nombre: "B", receptores: [{ accion: "explota", x: 1, z: 2, sitio: "aire" }, { accion: "explota", objeto: "Barril", tamano: 2 }] });
  assert.equal(s.ok, true);
  assert.equal(leerSalida({ tipo: "boton", receptores: [{ accion: "explota", x: 1, z: 2, color: "rojo" }] }).ok, false, "a key the action does not have is refused");
  assert.match(String(referenciasMalas([{ accion: "explota", objeto: "Nada" }], { objetos: new Set(["Barril"]), movedores: new Set(), misiones: new Set(), sonidos: new Set() })), /Nada/);
  assert.equal(referenciasMalas([{ accion: "explota", objeto: "Barril" }, { accion: "explota" }], { objetos: new Set(["Barril"]), movedores: new Set(), misiones: new Set(), sonidos: new Set() }), null);
});

test("EFX4 lugarDe: a thing by id or by exact name gives its own place; a point gives itself; a missing thing gives null; never throws", () => {
  const cosas = new Map<string, Record<string, unknown>>([["o1", { nombre: "Barril", x: 5, y: 1, z: -3 }], ["o2", { nombre: "Caja", x: 7, y: 0, z: 7 }]]);
  const r = { keys: () => [...cosas.keys()], get: (k: string) => cosas.get(k) as never };
  assert.deepEqual(lugarDe({ objeto: "Barril", x: 0, y: 0, z: 0 } as never, r), { punto: { x: 5, y: 1, z: -3 }, nombre: "Barril" });
  assert.deepEqual(lugarDe({ objeto: "o2" } as never, r), { punto: { x: 7, y: 0, z: 7 }, nombre: "Caja" });
  assert.deepEqual(lugarDe({ objeto: "", x: 4, y: 0, z: 2 } as never, r), { punto: { x: 4, y: 0, z: 2 }, nombre: "" });
  assert.equal(lugarDe({ objeto: "Nada" } as never, r), null);
  assert.doesNotThrow(() => lugarDe({} as never, r)); assert.doesNotThrow(() => lugarDe({ x: "x" } as never, r));
});

const BOTON = { id: "boom", nombre: "Botón", tipo: "boton", x: 12, z: 0, cooldown: 1, receptores: [{ accion: "explota", x: 14, y: 0, z: 0, sitio: "aire", tamano: 2 }] };
const BOTON_COSA = { id: "barril", nombre: "Botón barril", tipo: "boton", x: 12, z: 0, cooldown: 1, receptores: [{ accion: "explota", objeto: "Barril" }] };

function mundo(lista: unknown[]) {
  const log: string[] = [];
  const leido = leerDisparadores({ disparadores: lista });
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearObjetos(), crearDisparadores({ disparadores: leido.disparadores }), crearExplosion()], log: (l) => log.push(l), identitySign: sign, puede: (_w, accion) => accion === "construir" });
  const pages = Array.from({ length: 3 }, (_, i) => {
    const t = inst.join(i), d = clienteDisparadores(), x = clienteExplosion(), o = clienteObjetos();
    const pedidas: { p: { x: number; y: number; z: number }; sitio?: string; tam?: number }[] = [];
    const s = new ClientSession(t, { identity: keeper(), features: [...d.parts, x.part, o.part], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }), efectos: { sacudir() {}, marcaGolpe() {}, explosion: (p, sitio, tam) => { pedidas.push({ p, sitio, tam }); } } } });
    return { t, s, d: d.disparadores, x: x.estado, o: o.constructor, pedidas };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  return { inst, pages, pump, place, log };
}
const eventos = (s: ClientSession, f: string, ev: string) => s.features.log.filter((l) => l.feature === f && l.event === ev);

test("EFX4 end to end: a button makes it explode for people NEAR the blast only; their view is asked once, with the site and size; the sentence reaches the live region", () => {
  const { pages: [a, b, c], pump, place, log } = mundo([BOTON]);
  pump(3);
  place(a.s.entity, 12.5, 0.5); place(b.s.entity, 30, 0); place(c.s.entity, 400, 400); pump(4);
  assert.ok(a.s.features.use("disparadores", "boom").ok); pump(4);
  assert.equal(a.pedidas.length, 1, "the presser's page draws it"); assert.deepEqual(a.pedidas[0], { p: { x: 14, y: 0, z: 0, sitio: "aire", tamano: 2, texto: "Una explosión" }, sitio: "aire", tam: 2 });
  assert.equal(b.pedidas.length, 1, "someone 16 m from the blast sees it too (within 40 m)");
  assert.equal(c.pedidas.length, 0, "someone 400 m away is never told: area of interest, not everyone");
  assert.equal(c.x.oidas, 0); assert.equal(eventos(c.s, "explosion", "explota").length, 0);
  assert.equal(eventos(a.s, "disparadores", "accion").length, 0, "the cable's own action stays on the server");
  const ev = eventos(a.s, "explosion", "explota"); assert.equal(ev.length, 1); assert.equal(ev[0]!.msg.texto, "Una explosión");
  assert.ok(CERCA_M === 40);
  assert.ok(!log.some((l) => /nadie hace «explota»/.test(l)), "someone answers the cable's `explota`: " + log.join("\n"));
  // the cooldown says «todavía no»: a second press at once is refused and nothing blows up again
  assert.ok(a.s.features.use("disparadores", "boom").ok); pump(2); assert.equal(a.pedidas.length, 1);
});

test("EFX4 end to end: the cable names a THING and it blows up where that thing stands, with its name in the sentence; a thing that is not there is logged and nothing is drawn", () => {
  const { pages: [a, b], pump, place, log } = mundo([BOTON_COSA, { ...BOTON_COSA, id: "nada", receptores: [{ accion: "explota", objeto: "Fantasma" }] }]);
  pump(3); place(a.s.entity, 0, 0); place(b.s.entity, 1, 0); pump(3);
  assert.ok(a.o.colocar("bloque").ok); pump(4);
  const id = [...a.s.features.stateOf("objetos").keys()][0]!;
  assert.ok(id, "the page holds the thing the builder placed");
  a.s.features.send("objetos", "nombrar", { id, nombre: "Barril", decorado: false }); pump(2);
  a.s.features.send("objetos", "mover", { id, x: 3, y: 0, z: -2, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }); pump(3);
  const c = [...a.s.features.stateOf("objetos")].find(([, v]) => v.nombre === "Barril")![1];
  place(a.s.entity, 12.5, 0.5); place(b.s.entity, 3, -2); pump(4);
  assert.ok(a.s.features.use("disparadores", "barril").ok); pump(4);
  assert.equal(a.pedidas.length, 1); assert.equal(Math.round(a.pedidas[0]!.p.x * 10) / 10, Math.round(Number(c.x) * 10) / 10); assert.equal(Math.round(a.pedidas[0]!.p.z * 10) / 10, Math.round(Number(c.z) * 10) / 10);
  assert.match(String(eventos(a.s, "explosion", "explota").at(-1)?.msg.texto), /Una explosión en Barril/);
  assert.equal(b.pedidas.length, 1, "someone next to it is told too");
  assert.ok(a.s.features.use("disparadores", "nada").ok); pump(4);
  assert.equal(a.pedidas.length, 1, "no thing, no blast");
  assert.ok(log.some((l) => /el cable pide explotar «Fantasma» y no hay tal objeto/.test(l)), log.join("\n"));
});
