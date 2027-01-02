// C4 of the floating screens: the VR menu is movable. It declares an `asa` (the shared handle, vr-pintura.ts `pintarAsa`) in its header,
// vr.ts's one drag manager moves it, it is no longer «still», and the 2 m auto-close is measured from where it stands NOW.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { MENU, LIENZO, CABECERA, ID_ASA, ID_CERRAR, ID_SALIR, cajaAsa, cajaCerrar, cajaSalir, cajasLista, zonaDe, colocarMenu, demasiadoLejos, limitarMenu, MENU_LIMITE_M } from "../packages/render/src/menu-vr.ts";
import { createMenuInvocado, type Proveedor } from "../packages/render/src/menu-invocado.ts";
import { crearGestorArrastre, ARRASTRE, type ManoGestor } from "../packages/render/src/panel-movible.ts";
import type { Panel } from "../packages/render/src/manos.ts";

// a canvas the panel can draw on without a browser; it records the sentences written (the handle's one included)
const dichos: string[] = [];
const lienzoFalso = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : k === "fillText" ? (s: string) => { dichos.push(s); } : k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : () => undefined), set: () => true }) });
(globalThis as { document?: unknown }).document ??= { createElement: lienzoFalso };

function menuDePrueba() {
  const reloj = { t: 1000 }, hecho = { pulsados: 0, cerrado: 0 };
  const m = createMenuInvocado({ scene: new THREE.Scene(), ahora: () => reloj.t, salir: () => {}, alCerrar: () => { hecho.cerrado++; }, alPulsar: () => { hecho.pulsados++; } });
  const proveedor: Proveedor = { contenido: () => ({ tipo: "lista", vacio: "nada", filas: [] }), desactivadas: () => new Set() };
  m.proveedor(proveedor);
  return { m, reloj, hecho, ojo: new THREE.Vector3(0, 1.6, 0), mira: new THREE.Vector3(0, 0, -1) };
}
const mueve = (p: Panel, a: { x: number; y: number; z: number }, ojo: THREE.Vector3) => { p.asa!.agarra!(true, "der"); p.asa!.poner(a, ojo); };
const suelta = (p: Panel, ojo: THREE.Vector3) => { p.asa!.agarra!(false, "der"); p.asa!.poner(p.asa!.pos(), ojo); };

test("the handle's box sits in the header between the title and «Salir de VR», touches nothing, and is what the ray hits there", () => {
  const a = cajaAsa();
  assert.equal(a.id, ID_ASA);
  assert.equal(a.h, 84, "the design height of the shared handle");
  assert.ok(a.x >= 280, "clear of «Menú» and the clock");
  assert.ok(a.y >= 0 && a.y + a.h <= CABECERA.h, "inside the header, above its line");
  assert.ok(a.x + a.w <= cajaSalir().x - 8, "clear of «Salir de VR»");
  assert.ok(a.w >= 500, "wide enough to grab and to write the sentence");
  for (const c of [cajaCerrar(), cajaSalir(), ...cajasLista()]) {
    assert.ok(a.x + a.w <= c.x || c.x + c.w <= a.x || a.y + a.h <= c.y || c.y + c.h <= a.y, `does not overlap box ${c.id}`);
  }
  const cen = (r: { x: number; y: number; w: number; h: number }): [number, number] => [(r.x + r.w / 2) / LIENZO.w, 1 - (r.y + r.h / 2) / LIENZO.h];
  assert.equal(zonaDe(...cen(a)), ID_ASA);
  assert.equal(zonaDe(...cen(cajaCerrar())), ID_CERRAR); assert.equal(zonaDe(...cen(cajaSalir())), ID_SALIR);
  assert.ok(![1, 2, 10, 11, 12, 13, 14, 15, 16, 17].includes(ID_ASA), "its id is its own");
});

test("the menu's Panel declares an asa on the handle's row, only while open", () => {
  const { m, ojo, mira } = menuDePrueba();
  assert.deepEqual(m.paneles(), []);
  m.abrir(ojo, mira);
  const p = m.paneles()[0];
  assert.ok(p.asa, "declares an asa");
  assert.equal(p.asa!.fila, ID_ASA);
  const cen = cajaAsa();
  assert.equal(p.fila(new THREE.Vector2((cen.x + cen.w / 2) / LIENZO.w, 1 - (cen.y + cen.h / 2) / LIENZO.h)), ID_ASA, "fila() reports the handle's row where the ray is on it");
  assert.equal(m.abierto && m.zonaMundo(ID_ASA) !== null, true, "the handle has a place in the world (for the e2e)");
  const q = p.asa!.pos(), real = m.malla.position;
  assert.ok(Math.abs(q.x - real.x) < 1e-9 && Math.abs(q.y - real.y) < 1e-9 && Math.abs(q.z - real.z) < 1e-9, "asa.pos() is where the panel is");
});

test("pressing the handle's row does nothing (it is held, not pressed): no click sound, no close", () => {
  const { m, ojo, mira, hecho } = menuDePrueba();
  m.abrir(ojo, mira);
  m.paneles()[0].pulsar!(ID_ASA);
  assert.equal(hecho.pulsados, 0); assert.equal(m.abierto, true);
});

test("the handle is painted by the shared pintarAsa, in the page's language, and again when held", () => {
  const { m, ojo, mira } = menuDePrueba();
  dichos.length = 0;
  m.abrir(ojo, mira);
  assert.ok(dichos.includes("Agarra y mueve"), "resting: the shared sentence");
  const p = m.paneles()[0], antes = m.estado().pinturas;
  p.asa!.agarra!(true, "der");
  assert.ok(dichos.includes("Suelta donde quieras"), "held: the shared sentence for being held");
  assert.equal(m.estado().agarrado, "der"); assert.ok(m.estado().pinturas > antes, "repainted when taken");
  p.asa!.agarra!(false, "der"); assert.equal(m.estado().agarrado, null);
});

test("moved: it goes where it is put, faces the head, and stays there while the player moves (no lock, no following)", () => {
  const { m, ojo, mira } = menuDePrueba();
  m.abrir(ojo, mira);
  const p = m.paneles()[0], q0 = m.malla.position.clone();
  mueve(p, { x: 0.9, y: 1.3, z: -1.3 }, ojo);
  const q1 = m.malla.position.clone();
  assert.ok(q1.distanceTo(q0) > 0.5, "it left where it was summoned");
  assert.ok(Math.abs(q1.x - 0.9) < 1e-9 && Math.abs(q1.y - 1.3) < 1e-9 && Math.abs(q1.z + 1.3) < 1e-9, "exactly where it was put (inside the ring)");
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(m.malla.quaternion), haciaOjo = ojo.clone().sub(q1).normalize();
  assert.ok(n.dot(haciaOjo) > 0.999, "faces the head");
  suelta(p, ojo);
  assert.equal(m.estado().movidas, 1, "one move counted; the settling pose after letting go is not one");
  m.update(new THREE.Vector3(0.3, 1.6, 0.1)); m.update(new THREE.Vector3(-0.2, 1.7, -0.2));
  assert.ok(m.malla.position.equals(q1), "it stays where it was let go");
  assert.equal(m.abierto, true);
});

test("the 2 m auto-close is measured from where the menu stands NOW, not from where it was summoned", () => {
  const { m, ojo, mira } = menuDePrueba();
  m.abrir(ojo, mira);
  const sitio0 = colocarMenu(ojo, mira)!;
  const p = m.paneles()[0];
  mueve(p, { x: 1.3, y: 1.3, z: -1.2 }, ojo); suelta(p, ojo);
  // an eye spot 2.3 m from where it was summoned but 1.3 m from where it is now
  const lejosDelViejo = new THREE.Vector3(2.3, 1.6, -0.5);
  assert.ok(demasiadoLejos(lejosDelViejo, sitio0), "(from the summoning spot that eye is too far)");
  m.update(lejosDelViejo);
  assert.equal(m.abierto, true, "…but the menu is 1.3 m from it now: it stays");
  // an eye spot close to where it was summoned but more than 2 m from where it is now
  const lejosDelNuevo = new THREE.Vector3(-1.0, 1.6, -0.4);
  assert.ok(!demasiadoLejos(lejosDelNuevo, sitio0), "(from the summoning spot that eye is near)");
  const dNuevo = m.malla.position.distanceTo(lejosDelNuevo);
  assert.ok(dNuevo > MENU.cierraM, `${dNuevo.toFixed(2)} m from where it is now`);
  m.update(lejosDelNuevo);
  assert.equal(m.abierto, false, "…so it closes");
});

test("while a hand holds it, it never closes by distance; after letting go it is inside the close distance", () => {
  const { m, ojo, mira } = menuDePrueba();
  m.abrir(ojo, mira);
  const p = m.paneles()[0];
  p.asa!.agarra!(true, "izq");
  m.update(new THREE.Vector3(0, 1.6, 5)); // far away, but held
  assert.equal(m.abierto, true);
  // put as far as the hand can reach (ring edge, low): the stored place is inside the close distance
  p.asa!.poner({ x: 0, y: 0.5, z: -5 }, ojo);
  p.asa!.agarra!(false, "izq"); p.asa!.poner(p.asa!.pos(), ojo);
  const d = m.malla.position.distanceTo(ojo);
  assert.ok(d <= MENU_LIMITE_M + 1e-9 && d < MENU.cierraM, `${d.toFixed(3)} m`);
  m.update(ojo); assert.equal(m.abierto, true, "a menu put as far as allowed does not close by itself");
});

test("limitarMenu: inside the ring and 1.8 m in a straight line; a nearer spot is left alone", () => {
  const ojo = { x: 0, y: 1.6, z: 0 };
  const dentro = { x: 0.4, y: 1.4, z: -1.0 };
  assert.deepEqual(limitarMenu(dentro, ojo), dentro);
  const lejos = limitarMenu({ x: 0, y: 0.5, z: -9 }, ojo);
  assert.ok(Math.hypot(lejos.x - ojo.x, lejos.y - ojo.y, lejos.z - ojo.z) <= MENU_LIMITE_M + 1e-9);
  assert.ok(Math.abs(lejos.y - (ojo.y - ARRASTRE.bajoM)) < 1e-9, "the height is the ring's lowest, kept");
  assert.ok(Math.abs(lejos.x) < 1e-9 && lejos.z < 0, "same direction");
  assert.ok(Math.hypot(lejos.x, lejos.z) >= ARRASTRE.minM);
  const cerca = limitarMenu({ x: 0.01, y: 1.6, z: 0.01 }, ojo);
  assert.ok(Math.hypot(cerca.x - ojo.x, cerca.z - ojo.z) >= ARRASTRE.minM - 1e-9, "not inside the head");
  for (let i = 0; i < 200; i++) {
    const a = (i * 2.39996) % (2 * Math.PI), r = 0.1 + (i % 17) * 0.6, y = 0.2 + (i % 11) * 0.3;
    const q = limitarMenu({ x: Math.cos(a) * r, y, z: Math.sin(a) * r }, ojo);
    assert.ok(!demasiadoLejos(ojo, q), `case ${i}: never beyond the close distance`);
  }
});

test("end to end with vr.ts's drag manager: ray + trigger on the handle takes it, the hand moves it, letting go leaves it; a hand on the body takes nothing", () => {
  const { m, ojo, mira } = menuDePrueba();
  m.abrir(ojo, mira);
  const p = m.paneles()[0], g = crearGestorArrastre<Panel>();
  const pos0 = m.malla.position.clone();
  const mano = (o: Partial<ManoGestor<Panel>>): ManoGestor<Panel> => ({ lado: "der", gatillo: false, rayo: { origen: { x: 0.3, y: 1.2, z: 0 }, dir: { x: 0, y: 0, z: -1 } }, apunta: null, ...o });
  const lista = () => [{ clave: p, asa: p.asa! }];
  // trigger down on a section of the list (not the handle): nothing is taken
  g.paso(lista(), [mano({ gatillo: false })], ojo);
  assert.equal(g.paso(lista(), [mano({ gatillo: true, apunta: { panel: p, fila: 10 } })], ojo), null);
  g.paso(lista(), [mano({ gatillo: false })], ojo);
  // trigger down on the handle: taken
  assert.equal(g.paso(lista(), [mano({ gatillo: true, apunta: { panel: p, fila: ID_ASA } })], ojo), p);
  assert.equal(m.estado().agarrado, "der");
  // the hand points to the right: the menu follows (keeping the distance at which it was taken)
  const dir = new THREE.Vector3(0.6, 0.05, -0.8).normalize();
  g.paso(lista(), [mano({ gatillo: true, rayo: { origen: { x: 0.3, y: 1.2, z: 0 }, dir } })], ojo);
  const siguiendo = m.malla.position.clone();
  assert.ok(siguiendo.x > pos0.x + 0.2, `moved right (${siguiendo.x.toFixed(2)})`);
  m.update(new THREE.Vector3(0, 1.6, 4)); assert.equal(m.abierto, true, "held: never closes by distance");
  // let go: it stays, facing the head, still open
  assert.equal(g.paso(lista(), [mano({ gatillo: false })], ojo), null);
  assert.equal(m.estado().agarrado, null);
  assert.ok(m.malla.position.distanceTo(siguiendo) < 1e-9, "stays where the hand left it");
  assert.equal(m.estado().movidas >= 1, true);
  const d = m.malla.position.distanceTo(ojo);
  assert.ok(d >= ARRASTRE.minM - 1e-9 && d <= MENU.cierraM, `${d.toFixed(2)} m from the head`);
});

test("closing and opening again: a fresh menu is placed in front again (nothing is remembered yet) and not held", () => {
  const { m, ojo, mira } = menuDePrueba();
  m.abrir(ojo, mira);
  const p = m.paneles()[0], pos0 = m.malla.position.clone();
  p.asa!.agarra!(true, "der"); p.asa!.poner({ x: 1.2, y: 1.4, z: -1.0 }, ojo);
  m.cerrar(); assert.equal(m.estado().agarrado, null);
  m.abrir(ojo, mira);
  assert.ok(m.malla.position.distanceTo(pos0) < 1e-9, "in front of the eyes at 1.2 m again");
  assert.equal(m.estado().agarrado, null);
});

test("the handle's strip in the header holds both sentences whole with the pill on the left (a centred pill would cut the long one)", async () => {
  const { pintarAsa } = await import("../packages/render/src/vr-pintura.ts");
  // a canvas whose text is 14 px per letter at the 26 px design size (a wide guess for the house font)
  const lienzo = () => { let px = 26; return new Proxy({}, { get: (_t, k) => (k === "measureText" ? (t: string) => ({ width: t.length * px * 0.54 }) : () => undefined), set: (_t, k, v) => { if (k === "font") px = parseFloat(String(v).match(/(\d+(\.\d+)?)px/)?.[1] ?? "26"); return true; } }) as unknown as CanvasRenderingContext2D; };
  for (const [estado, idioma, frase] of [["reposo", "es", "Agarra y mueve"], ["agarrado", "es", "Suelta donde quieras"], ["reposo", "en", "Grab and move"], ["agarrado", "en", "Let go where you like"]] as const) {
    assert.equal(pintarAsa(lienzo(), cajaAsa(), estado, idioma, { pastilla: "izquierda" }), frase, `${idioma}/${estado}: whole`);
  }
  assert.notEqual(pintarAsa(lienzo(), cajaAsa(), "agarrado", "es"), "Suelta donde quieras", "(centred it would be cut in this strip: why the menu asks for the left pill)");
});

test("the lit strip of the handle (28 px wider each side) stays clear of the clock's room and of «Salir de VR»", () => {
  const a = cajaAsa();
  assert.ok(a.x - 28 >= 280, "left side"); assert.ok(a.x + a.w + 28 <= cajaSalir().x - 8, "right side");
});
