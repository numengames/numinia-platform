// C6 of the floating screens: the help/quest card and the object card of the headset are movable by the shared handle (`asa`), and the object
// card stops following the head once a hand moved it (until it closes). Pure: the layout numbers, the follow rule, the real object-card factory
// driven by the drag manager on a stand-in canvas, and the wiring of vr.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { TARJETA_VR, TARJETA_NACE, TARJETA_BOTON_Y, ID_ASA_TARJETA, alturaTarjetaM, cajaAsaTarjeta, filaTarjeta } from "../packages/render/src/tarjeta-vr-geom.ts";
import { FICHA_W, FICHA_H, FICHA_CUERPO_H, FICHA_ASA_H, ID_ASA_FICHA, X0, Y0, CW, CH, GAP, COLS, FICHA_SEGUIR_GRADOS, cajaAsaFicha, celdaEn, filaFicha, fichaSigue, crearFichaVR, gradosDeLaMirada } from "../packages/render/src/vr-ficha.ts";
import { crearGestorArrastre, crearSitioMovido, ARRASTRE, type ManoGestor } from "../packages/render/src/panel-movible.ts";
import { pintarAsa } from "../packages/render/src/vr-pintura.ts";

type V = { x: number; y: number; z: number };

test("the help/quest card: the handle's strip is on top, inside the canvas; the old 640 × 400 text sits below it; the button under the card still clears it", () => {
  const a = cajaAsaTarjeta();
  assert.equal(a.h, 84, "the design height of the shared handle");
  assert.ok(a.x >= 28 && a.x + a.w <= TARJETA_VR.w - 28, "its lit frame (28 px each side) stays inside the canvas");
  assert.equal(TARJETA_VR.h, 400 + TARJETA_VR.asaAlto, "the old 640 × 400 layout, pushed down by the strip");
  assert.equal(ID_ASA_TARJETA, 8);
  const hMundo = alturaTarjetaM();
  assert.ok(Math.abs(hMundo - (0.72 * 484) / 640) < 1e-9, "the plane keeps its proportions");
  const botonAlto = (0.3 * 88) / 384; // the «Salir de VR» / comfort plane: 0,3 m wide, 384 × 88
  const arribaBoton = TARJETA_BOTON_Y + botonAlto / 2;
  assert.ok(arribaBoton < -hMundo / 2 - 0.03, `the button's top (${arribaBoton.toFixed(3)} m) hangs at least 3 cm under the card's bottom (${(-hMundo / 2).toFixed(3)} m)`);
  assert.deepEqual({ ...TARJETA_NACE }, { x: -0.55, y: 1.35, z: -1.0, giro: 0.45 }, "born where it always was");
});

test("filaTarjeta: only the strip is the handle (row 8); the text below and the outside are 0", () => {
  assert.equal(filaTarjeta(0), ID_ASA_TARJETA);
  assert.equal(filaTarjeta(TARJETA_VR.asaAlto - 1), ID_ASA_TARJETA);
  assert.equal(filaTarjeta(TARJETA_VR.asaAlto), 0);
  assert.equal(filaTarjeta(TARJETA_VR.h - 1), 0);
  assert.equal(filaTarjeta(-3), 0);
});

test("the object card: body measures are unchanged under a handle strip; the strip is row 9, the cells still 1..8 shifted down by it", () => {
  assert.equal(FICHA_H, FICHA_CUERPO_H + FICHA_ASA_H);
  assert.equal(FICHA_CUERPO_H, 432, "the old body");
  assert.equal(cajaAsaFicha().h, 84);
  assert.ok(cajaAsaFicha().x >= 28 && cajaAsaFicha().x + cajaAsaFicha().w <= FICHA_W - 28, "the lit frame stays inside the canvas");
  assert.equal(ID_ASA_FICHA, 9);
  for (let i = 0; i < 8; i++) {
    const x = X0 + (i % COLS) * (CW + GAP) + CW / 2, y = FICHA_ASA_H + Y0 + Math.floor(i / COLS) * (CH + GAP) + CH / 2;
    assert.equal(filaFicha(x, y), i + 1, `cell ${i + 1} (centre) under the strip`);
    assert.equal(celdaEn(x, y - FICHA_ASA_H), i + 1, "celdaEn still measures the body");
  }
  assert.equal(filaFicha(300, 0), ID_ASA_FICHA);
  assert.equal(filaFicha(300, FICHA_ASA_H - 1), ID_ASA_FICHA);
  assert.equal(filaFicha(300, FICHA_ASA_H + 40), 0, "the title");
  assert.equal(filaFicha(-5, 10), 0); assert.equal(filaFicha(FICHA_W + 5, 10), 0);
  assert.equal(filaFicha(300, FICHA_H + 5), 0);
  assert.ok(![1, 2, 3, 4, 5, 6, 7, 8].includes(ID_ASA_FICHA), "the handle's row is never a cell");
});

test("fichaSigue: v13 follow rule unchanged, but never once moved and never while held", () => {
  const sin = { movida: false, agarrada: false, siguiendo: false };
  assert.equal(fichaSigue(sin, FICHA_SEGUIR_GRADOS - 1), false, "in view: stays");
  assert.equal(fichaSigue(sin, FICHA_SEGUIR_GRADOS), true, "turned away: comes back");
  assert.equal(fichaSigue({ ...sin, siguiendo: true }, 5), true, "already easing back: keeps going until it arrives");
  assert.equal(fichaSigue({ ...sin, movida: true }, 170), false, "moved by the player: never follows");
  assert.equal(fichaSigue({ ...sin, movida: true, siguiendo: true }, 170), false);
  assert.equal(fichaSigue({ ...sin, agarrada: true }, 170), false, "held: never follows");
});

test("crearSitioMovido counts only the moves made while a hand holds the panel; the settling pose and a close do not", () => {
  const s = crearSitioMovido();
  s.poner();
  assert.equal(s.movida, false, "a placement with nobody holding is not a move");
  s.agarra(true); s.poner(); s.poner();
  assert.equal(s.movidas, 2); assert.equal(s.agarrada, true);
  s.agarra(false); s.poner();
  assert.equal(s.movidas, 2, "the settling pose after letting go is not a move");
  assert.equal(s.movida, true);
  s.olvidar();
  assert.equal(s.movidas, 0); assert.equal(s.movida, false); assert.equal(s.agarrada, false);
});

// ── the real object card, built in node on a stand-in canvas ──
function lienzoFalso() {
  const textos: string[] = [];
  const g: Record<string, unknown> = { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "left", textBaseline: "alphabetic" };
  for (const m of ["save", "restore", "beginPath", "closePath", "moveTo", "lineTo", "arcTo", "arc", "fill", "stroke", "clearRect", "fillRect", "strokeRect", "translate"]) g[m] = () => {};
  g.measureText = (t: string) => ({ width: t.length * 13 });
  g.fillText = (t: string) => { textos.push(t); };
  return { canvas: { width: 0, height: 0, getContext: () => g, style: {} }, textos };
}
function conDocumento<T>(f: () => T): T {
  const antes = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = { createElement: () => lienzoFalso().canvas, documentElement: { lang: "es" } };
  try { return f(); } finally { (globalThis as { document?: unknown }).document = antes; }
}
const dist = (a: V, b: V): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const posMundo = (m: THREE.Object3D): V => { m.updateWorldMatrix(true, false); const v = new THREE.Vector3(); m.getWorldPosition(v); return { x: v.x, y: v.y, z: v.z }; };
const mano = (gatillo: boolean, rayo: { origen: V; dir: V } | null, apunta: { panel: object; fila: number } | null): ManoGestor<object> => ({ lado: "der", gatillo, rayo, apunta });
const haciaPunto = (o: V, p: V) => { const l = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z); return { origen: o, dir: { x: (p.x - o.x) / l, y: (p.y - o.y) / l, z: (p.z - o.z) / l } }; };

function montar() {
  return conDocumento(() => {
    const rig = new THREE.Group();
    let ojo: V = { x: 0, y: 1.6, z: 0 }, mira: V = { x: 0, y: 0, z: -1 };
    const pulsadas: string[] = [];
    const f = crearFichaVR(rig, (a) => pulsadas.push(a), () => ({ ojo, mira }));
    return { rig, f, pulsadas, cabeza: (o: V, m: V) => { ojo = o; mira = m; }, get ojo() { return ojo; }, get mira() { return mira; } };
  });
}
const frames = (f: ReturnType<typeof montar>["f"], ojo: V, mira: V, n = 60) => { for (let i = 0; i < n; i++) f.seguir(ojo, mira, 0.1); };

test("object card: it declares the handle; pressing the handle does nothing; the cell row for the handle's world point is reachable for checks", () => {
  const m = montar();
  assert.ok(m.f.panel.asa, "declares an asa");
  assert.equal(m.f.panel.asa!.fila, ID_ASA_FICHA);
  m.f.mostrar({ titulo: "Mesa", anclado: false });
  m.f.panel.pulsar!(ID_ASA_FICHA);
  assert.deepEqual(m.pulsadas, [], "the handle is held, not pressed");
  m.f.panel.pulsar!(8);
  assert.deepEqual(m.pulsadas, ["cerrar"], "«Cerrar» (cell 8) still presses");
  assert.ok(m.f.celdaMundo(ID_ASA_FICHA), "the handle has a world point");
  const asa = m.f.celdaMundo(ID_ASA_FICHA)!, c1 = m.f.celdaMundo(1)!;
  assert.ok(asa.y > c1.y, "the handle is above the first cell");
  assert.equal(m.f.celdaMundo(10), null);
  assert.equal(m.f.panel.fila(new THREE.Vector2(0.5, 1 - 10 / FICHA_H)), ID_ASA_FICHA, "uv near the top = the handle");
  assert.equal(m.f.panel.fila(new THREE.Vector2((X0 + CW / 2) / FICHA_W, 1 - (FICHA_ASA_H + Y0 + CH / 2) / FICHA_H)), 1, "uv in the first cell = row 1");
});

test("object card, end to end: the manager takes it by the handle, it follows the hand; after that it never follows the head; closing and opening makes it follow again", () => {
  const m = montar(), ojo = m.ojo;
  m.f.mostrar({ titulo: "Mesa", anclado: false });
  const clave = m.f.panel, gestor = crearGestorArrastre<object>();
  const paneles = [{ clave: clave as object, asa: m.f.panel.asa! }];
  const nace = posMundo(clave.malla);
  assert.ok(dist(nace, { x: 0, y: 0, z: 0 }) > 0.5, "it was put in front of the eyes");
  // the ray on the handle, trigger up: nothing; trigger down: taken
  const sobreAsa = m.f.celdaMundo(ID_ASA_FICHA)!;
  const origen = { x: 0.3, y: 1.2, z: -0.1 };
  assert.equal(gestor.paso(paneles, [mano(false, haciaPunto(origen, sobreAsa), { panel: clave, fila: ID_ASA_FICHA })], ojo), null);
  assert.equal(gestor.paso(paneles, [mano(true, haciaPunto(origen, sobreAsa), { panel: clave, fila: ID_ASA_FICHA })], ojo), clave, "taken by the handle");
  assert.equal(m.f.estado().agarrada, true);
  // while held, it does not ease back to the line of sight even with the head turned away
  m.cabeza(ojo, { x: 0, y: 0, z: 1 });
  const durante = posMundo(clave.malla);
  frames(m.f, ojo, { x: 0, y: 0, z: 1 }, 20);
  assert.ok(dist(durante, posMundo(clave.malla)) < 1e-9, "held: no following");
  m.cabeza(ojo, { x: 0, y: 0, z: -1 });
  // the hand sweeps to the right and a bit nearer: the card follows
  const objetivo = { x: 0.9, y: 1.4, z: -0.8 };
  gestor.paso(paneles, [mano(true, haciaPunto(origen, objetivo), null)], ojo);
  const movida = posMundo(clave.malla);
  assert.ok(movida.x > nace.x + 0.2, `it followed the hand: x ${nace.x.toFixed(2)} → ${movida.x.toFixed(2)}`);
  const d = Math.hypot(movida.x - ojo.x, movida.z - ojo.z);
  assert.ok(d >= ARRASTRE.minM - 1e-9 && d <= ARRASTRE.maxM + 1e-9, "inside the 0,6–2 m ring");
  // let go: it ends facing the head, upright
  assert.equal(gestor.paso(paneles, [mano(false, haciaPunto(origen, objetivo), null)], ojo), null);
  assert.equal(m.f.estado().agarrada, false);
  assert.ok(m.f.estado().movidas >= 1, "the move was counted");
  const dejada = posMundo(clave.malla);
  const z = new THREE.Vector3(0, 0, 1).applyQuaternion(clave.malla.getWorldQuaternion(new THREE.Quaternion()));
  const haciaCabeza = new THREE.Vector3(ojo.x - dejada.x, 0, ojo.z - dejada.z).normalize();
  assert.ok(z.y * z.y < 1e-6 && z.dot(haciaCabeza) > 0.999, "upright and facing the head");
  // the player turns right round, for a long time: it stays where it was put
  const atras = { x: 0, y: 0, z: 1 };
  assert.ok(gradosDeLaMirada(ojo, atras, dejada) > FICHA_SEGUIR_GRADOS, "the head is turned away beyond the follow cone");
  m.cabeza(ojo, atras);
  frames(m.f, ojo, atras, 100);
  assert.ok(dist(dejada, posMundo(clave.malla)) < 1e-9, "moved: it does not follow the head any more");
  // the VR menu opens and closes: still there
  m.f.ceder(true); assert.equal(m.f.visible, false);
  m.f.ceder(false); assert.equal(m.f.visible, true);
  assert.ok(dist(dejada, posMundo(clave.malla)) < 1e-9, "it comes back from the menu to where the player left it");
  // another object picked while it is open: the card stays
  m.f.mostrar({ titulo: "Silla", anclado: false });
  assert.ok(dist(dejada, posMundo(clave.malla)) < 1e-9, "a new title does not re-place it");
  // it closes, and the next opening is a fresh one: in front of the eyes, following the head again
  m.f.ocultar(); assert.equal(m.f.estado().movidas, 0);
  m.cabeza(ojo, { x: 0, y: 0, z: -1 });
  m.f.mostrar({ titulo: "Mesa", anclado: false });
  const nueva = posMundo(clave.malla);
  assert.ok(gradosDeLaMirada(ojo, { x: 0, y: 0, z: -1 }, nueva) < FICHA_SEGUIR_GRADOS, "born in view, as always");
  m.cabeza(ojo, atras);
  frames(m.f, ojo, atras, 100);
  assert.ok(gradosDeLaMirada(ojo, atras, posMundo(clave.malla)) < FICHA_SEGUIR_GRADOS, "not moved: it follows the head again, as in v13");
});

test("object card: an unmoved card still follows the head and still returns from the menu (v13 unchanged)", () => {
  const m = montar(), ojo = m.ojo;
  m.f.mostrar({ titulo: "Mesa", anclado: false });
  const atras = { x: 0, y: 0, z: 1 };
  m.cabeza(ojo, atras);
  frames(m.f, ojo, atras, 100);
  assert.ok(gradosDeLaMirada(ojo, atras, posMundo(m.f.panel.malla)) < FICHA_SEGUIR_GRADOS, "followed");
  m.f.ceder(true); m.cabeza(ojo, { x: 1, y: 0, z: 0 }); m.f.ceder(false);
  assert.ok(gradosDeLaMirada(ojo, { x: 1, y: 0, z: 0 }, posMundo(m.f.panel.malla)) < FICHA_SEGUIR_GRADOS, "back in front of where you look when the menu closes");
});

test("the handle painted with pintarAsa on both cards says the shared sentence in both languages and stays inside the strip", () => {
  const rec = (caja: { x: number; y: number; w: number; h: number }, idioma: string, estado: "reposo" | "encima" | "agarrado") => {
    const textos: string[] = [], ys: number[] = [];
    const g = { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "left", textBaseline: "alphabetic",
      save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arcTo() {}, fill() {}, stroke() {},
      arc(_x: number, y: number, r: number) { ys.push(y - r, y + r); },
      measureText: (t: string) => ({ width: t.length * 13 }), fillText(t: string, _x: number, y: number) { textos.push(t); ys.push(y); } };
    pintarAsa(g as unknown as CanvasRenderingContext2D, caja, estado, idioma, { pastilla: "izquierda" });
    return { textos, ys };
  };
  for (const [nombre, caja, alto] of [["card", cajaAsaTarjeta(), TARJETA_VR.asaAlto], ["object card", cajaAsaFicha(), FICHA_ASA_H]] as const) {
    assert.deepEqual(rec(caja, "es", "reposo").textos, ["Agarra y mueve"], nombre);
    assert.deepEqual(rec(caja, "en-GB", "reposo").textos, ["Grab and move"], nombre);
    assert.deepEqual(rec(caja, "es", "agarrado").textos, ["Suelta donde quieras"], nombre);
    assert.deepEqual(rec(caja, "en", "agarrado").textos, ["Let go where you like"], `${nombre}: the whole sentence fits (pill on the left)`);
    for (const y of rec(caja, "es", "encima").ys) assert.ok(y >= 0 && y <= alto, `${nombre}: everything drawn lies inside the strip (y = ${y})`);
  }
});

test("wiring: vr.ts's help/quest card declares the handle and is a pointable panel; the object card declares it and stops following once moved", () => {
  const vr = readFileSync(new URL("../packages/render/src/vr.ts", import.meta.url), "utf8");
  const tarjeta = readFileSync(new URL("../packages/render/src/vr-tarjeta.ts", import.meta.url), "utf8");
  assert.match(tarjeta, /const panelTarjeta: Panel = \{[\s\S]*?asa: \{\s*fila: ID_ASA_TARJETA/, "the card's Panel declares an asa on the handle's row");
  assert.match(tarjeta, /pintarAsa\(pg, cajaAsaTarjeta\(\)/, "painted with the shared handle");
  assert.match(vr, /out\.push\(panelTarjeta, /, "the card is among the panels the hands may point at while it is visible");
  assert.match(vr, /ponerTarjetaNace\(\); sitioTarjeta\.olvidar\(\)/, "a new session starts with the card where it is born");
  assert.match(tarjeta, /salirMalla\.position\.set\(0, TARJETA_BOTON_Y/, "the button hangs clear of the taller card");
  const ficha = readFileSync(new URL("../packages/render/src/vr-ficha.ts", import.meta.url), "utf8");
  assert.match(ficha, /asa: \{\s*fila: ID_ASA_FICHA/, "the object card declares an asa");
  assert.match(ficha, /pintarAsa\(g, cajaAsaFicha\(\)/, "painted with the shared handle");
  assert.match(ficha, /fichaSigue\(\{ movida: sitio\.movida, agarrada: sitio\.agarrada, siguiendo \}/, "following goes through the pure rule");
  assert.match(ficha, /!sitio\.movida\) \{ colocar\(malla\)/, "coming back from the menu does not re-place a moved card");
});
