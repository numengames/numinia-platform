// C7 of the floating screens: three layers in the headset. Pure: a spot measured from the body (and back), the drag manager's double trigger and
// «did it really move» report, and the real createVR in node (stand-in canvas, session and hands) opening panels at the layers' spot, telling
// the page where a hand left one, going «back to its place» and «Recolocar paneles».
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { puntoDeSitio, sitioDePunto, mismoSitio, IDS_SITIO_VR, SITIO_DIST, SITIO_ALTO } from "../packages/render/src/sitios-vr.ts";
import { crearGestorArrastre, DOBLE_GATILLO_MS, MOVIDO_MIN_M, type ManoGestor } from "../packages/render/src/panel-movible.ts";
import { ID_ASA_DIALOGO, DIALOGO_NACE } from "../packages/render/src/dialogo-vr-geom.ts";
import { TARJETA_NACE } from "../packages/render/src/tarjeta-vr-geom.ts";
import { leerInterfaz, ID_SITIO } from "../packages/feature/src/sitios.ts";
import { createVR } from "../packages/render/src/vr.ts";

type V = { x: number; y: number; z: number };

// ── pure: a spot measured from the body ──
test("a spot is measured from the body: straight ahead is giro 0, to the left is +, to the right −, behind is ±π", () => {
  const p0 = puntoDeSitio({ dist: 1.2, alto: 1.4, giro: 0 });
  assert.deepEqual([p0.x, p0.y, +p0.z.toFixed(6)], [-0, 1.4, -1.2], "in front: the rig looks along −z");
  const izq = puntoDeSitio({ dist: 1, alto: 1, giro: Math.PI / 2 });
  assert.ok(izq.x < -0.999 && Math.abs(izq.z) < 1e-9, "+90° = to the left (−x)");
  const der = puntoDeSitio({ dist: 1, alto: 1, giro: -Math.PI / 2 });
  assert.ok(der.x > 0.999, "−90° = to the right");
  const atras = puntoDeSitio({ dist: 2, alto: 1, giro: Math.PI });
  assert.ok(atras.z > 1.999 && Math.abs(atras.x) < 1e-9, "behind");
});

test("sitioDePunto is the way back: any spot of a layer comes back to itself (to the millimetre) and the engine's born places read as spots", () => {
  for (const s of [{ dist: 1.2, alto: 1.4, giro: 0.5 }, { dist: 0.4, alto: 0.3, giro: -2.9 }, { dist: 3, alto: 2.6, giro: 3.1 }, { dist: 1, alto: 1.5, giro: -0.001 }]) {
    const r = sitioDePunto(puntoDeSitio(s));
    assert.ok(Math.abs(r.dist - s.dist) < 2e-3 && Math.abs(r.alto - s.alto) < 2e-3 && Math.abs(r.giro - s.giro) < 2e-3, `${JSON.stringify(s)} → ${JSON.stringify(r)}`);
  }
  const nace = sitioDePunto({ x: TARJETA_NACE.x, y: TARJETA_NACE.y, z: TARJETA_NACE.z });
  assert.ok(Math.abs(nace.giro - TARJETA_NACE.giro) < 0.07 && nace.dist > 1.1 && nace.dist < 1.2, `the help card's birth place: ${JSON.stringify(nace)}`);
});

test("sitioDePunto always makes something a layer reads: out-of-limit points are brought inside and numbers are rounded", () => {
  const lejos = sitioDePunto({ x: 40, y: 9, z: 40 }), cerca = sitioDePunto({ x: 0, y: -1, z: 0 }), raro = sitioDePunto({ x: 0.123456789, y: 1.000049, z: -1.987654321 });
  assert.equal(lejos.dist, SITIO_DIST[1]); assert.equal(lejos.alto, SITIO_ALTO[1]);
  assert.equal(cerca.dist, SITIO_DIST[0]); assert.equal(cerca.alto, SITIO_ALTO[0]); assert.equal(cerca.giro, 0, "right over the body: straight ahead");
  assert.equal(String(raro.alto).length <= 5, true, "rounded: " + raro.alto);
  for (const s of [lejos, cerca, raro, sitioDePunto({ x: 0, y: 1, z: 2 })]) {
    const r = leerInterfaz({ vr: Object.fromEntries(IDS_SITIO_VR.map((id) => [id, s])) });
    assert.ok(r.ok, `reads through leerInterfaz: ${JSON.stringify(s)} ${r.ok ? "" : JSON.stringify(r.issues)}`);
  }
  assert.ok(IDS_SITIO_VR.every((id) => ID_SITIO.test(id)), "the ids are valid ids of a layer");
});

test("mismoSitio: within a centimetre and a degree, across the ±π seam", () => {
  assert.ok(mismoSitio({ dist: 1, alto: 1, giro: 0 }, { dist: 1.005, alto: 1.004, giro: 0.01 }));
  assert.ok(!mismoSitio({ dist: 1, alto: 1, giro: 0 }, { dist: 1.05, alto: 1, giro: 0 }));
  assert.ok(!mismoSitio({ dist: 1, alto: 1, giro: 0 }, { dist: 1, alto: 1, giro: 0.1 }));
  assert.ok(mismoSitio({ dist: 1, alto: 1, giro: Math.PI - 0.001 }, { dist: 1, alto: 1, giro: -Math.PI + 0.001 }));
});

// ── the drag manager: what it reports on letting go, and the double trigger ──
const OJO: V = { x: 0, y: 1.6, z: 0 };
const mano = (gatillo: boolean, rayo: { origen: V; dir: V } | null, apunta: { panel: object; fila: number } | null): ManoGestor<object> => ({ lado: "der", gatillo, rayo, apunta });
const haciaPunto = (o: V, p: V) => { const l = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z); return { origen: o, dir: { x: (p.x - o.x) / l, y: (p.y - o.y) / l, z: (p.z - o.z) / l } }; };

function panelFalso() {
  let pos: V = { x: 0, y: 1.4, z: -1.2 };
  const clave = {};
  return { clave, get pos() { return pos; }, asa: { fila: 9, pos: () => pos, poner: (p: V) => { pos = { ...p }; } } };
}
function gestorDeProbar() {
  const reloj = { t: 1000 }, sueltas: { movido: boolean }[] = [], vueltas: object[] = [];
  const g = crearGestorArrastre<object>({ alSoltar: (_c, movido) => sueltas.push({ movido }), alVolver: (c) => vueltas.push(c), ahora: () => reloj.t });
  const p = panelFalso(), origen = { x: 0.2, y: 1.3, z: 0 };
  const sobre = { panel: p.clave, fila: 9 };
  const paso = (gat: boolean, a: V = p.pos) => g.paso([{ clave: p.clave, asa: p.asa }], [mano(gat, haciaPunto(origen, a), sobre)], OJO);
  return { g, p, reloj, sueltas, vueltas, paso, origen };
}

test("letting go reports whether the panel really travelled: a tap (hand tremor under 5 cm) is not a move; a sweep is", () => {
  const t = gestorDeProbar();
  t.paso(false); assert.equal(t.paso(true), t.p.clave, "taken");
  t.paso(true, { x: t.p.pos.x + MOVIDO_MIN_M * 0.4, y: t.p.pos.y, z: t.p.pos.z }); // a tremor
  t.paso(false);
  assert.deepEqual(t.sueltas, [{ movido: false }], "a tap: let go, not moved");
  t.reloj.t += 5000; // far from the first tap: no double trigger
  t.paso(true); t.paso(true, { x: 0.9, y: 1.5, z: -1.0 }); t.paso(false);
  assert.deepEqual(t.sueltas, [{ movido: false }, { movido: true }], "a sweep: let go, moved");
  assert.deepEqual(t.vueltas, []);
});

test("a double trigger on a handle (a tap, then another within DOBLE_GATILLO_MS) asks to go back and does not take the panel", () => {
  const t = gestorDeProbar();
  t.paso(false); t.paso(true); t.reloj.t += 80; t.paso(false); // tap 1
  t.reloj.t += DOBLE_GATILLO_MS - 100;
  assert.equal(t.paso(true), null, "the second trigger is not a grab");
  assert.deepEqual(t.vueltas, [t.p.clave], "back to its place, once");
  assert.equal(t.g.activo, null);
  assert.equal(t.paso(true), null, "still held: nothing more happens");
  t.paso(false);
  assert.deepEqual(t.vueltas, [t.p.clave], "letting go of the second trigger asks nothing");
  assert.equal(t.sueltas.length, 1, "only the first tap was a release");
  // a third trigger right after is a first tap again (the double was consumed)
  t.reloj.t += 50; assert.equal(t.paso(true), t.p.clave, "taken: a fresh tap");
});

test("no double trigger when the second press is late, when the first press moved the panel, or on another panel", () => {
  const tarde = gestorDeProbar();
  tarde.paso(false); tarde.paso(true); tarde.paso(false); tarde.reloj.t += DOBLE_GATILLO_MS + 50;
  assert.equal(tarde.paso(true), tarde.p.clave, "late: a normal grab"); assert.deepEqual(tarde.vueltas, []);
  const movido = gestorDeProbar();
  movido.paso(false); movido.paso(true); movido.paso(true, { x: 1, y: 1.6, z: -1 }); movido.paso(false); movido.reloj.t += 100;
  assert.equal(movido.paso(true), movido.p.clave, "after a real move a quick press is just a grab"); assert.deepEqual(movido.vueltas, []);
  // two panels: a tap on A then a quick press on B is not a double
  const reloj = { t: 0 }, vueltas: object[] = [];
  const g = crearGestorArrastre<object>({ alVolver: (c) => vueltas.push(c), ahora: () => reloj.t });
  const A = panelFalso(), B = panelFalso(); B.asa.pos = () => ({ x: 1, y: 1.4, z: -1.2 });
  const frame = (gat: boolean, p: { clave: object }) => g.paso([{ clave: A.clave, asa: A.asa }, { clave: B.clave, asa: B.asa }], [mano(gat, haciaPunto({ x: 0, y: 1.3, z: 0 }, { x: 0.5, y: 1.4, z: -1.2 }), { panel: p.clave, fila: 9 })], OJO);
  frame(false, A); frame(true, A); frame(false, A); reloj.t += 100;
  assert.equal(frame(true, B), B.clave, "another panel: a grab"); assert.deepEqual(vueltas, []);
});

test("reiniciar forgets the last tap: leaving VR between two presses is not a double trigger", () => {
  const t = gestorDeProbar();
  t.paso(false); t.paso(true); t.paso(false); t.g.reiniciar(); t.reloj.t += 50;
  t.paso(false); assert.equal(t.paso(true), t.p.clave); assert.deepEqual(t.vueltas, []);
});

// ── the real createVR in node ──
const ctxFalso: unknown = new Proxy(function () {}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : ctxFalso), apply: () => ctxFalso, set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctxFalso }) };

async function montar() {
  const sesion = Object.assign(new EventTarget(), { inputSources: [], visibilityState: "visible", frameRate: 100, end: async () => {} });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { xr: { isSessionSupported: async () => true, requestSession: async () => sesion } } });
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld(true); // eyes at 1.6 m looking along −z
  const renderer = { xr: { enabled: false, setReferenceSpaceType() {}, setFoveation() {}, setFramebufferScaleFactor() {}, setSession: async () => {}, getCamera: () => cam, updateCamera() {} }, info: {} } as never;
  const s = { gatillo: false, panel: null as unknown, fila: 0, rayo: null as { origen: V; dir: V } | null };
  const manos = {
    cargar: async () => {}, montar() {}, update() {}, raiz: () => new THREE.Group(),
    entrada: (lado: string) => (lado === "der" ? { gatillo: s.gatillo ? 1 : 0, agarre: 0, mano: false } : null),
    sondeo: (lado: string) => (lado === "der" ? { candidato: null, apunta: s.panel ? `panel:${s.fila}` : null, panel: s.panel as never } : null),
    rayo: (lado: string) => (lado === "der" ? s.rayo : null),
  };
  const scene = new THREE.Scene(), cámara = new THREE.PerspectiveCamera();
  const vr = createVR({ renderer, scene, camera: cámara, manos: manos as never });
  const reloj = { t: 1000 };
  (performance as { now: () => number }).now = () => reloj.t;
  const cuadro = (ms = 10) => { reloj.t += ms; vr.update({ x: 0, z: 0 }, ms / 1000); };
  await vr.enter();
  return { vr, s, reloj, cuadro, cam };
}
const sitioA = { dist: 1.3, alto: 1.45, giro: 0.7 }, sitioB = { dist: 1.6, alto: 1.2, giro: -0.9 };

test("createVR: the help card is born where it always was without a spot, and at the layers' spot when they give one", async () => {
  const prev = performance.now;
  try {
    const sin = await montar();
    for (let i = 0; i < 6; i++) sin.cuadro();
    const nace = sin.vr.sitioPanel("tarjeta");
    assert.ok(nace && Math.abs(nace.giro - TARJETA_NACE.giro) < 0.07, `no layer says anything: the engine's own place ${JSON.stringify(nace)}`);
    const con = await montar();
    con.vr.sitios((id) => (id === "tarjeta" ? sitioA : undefined));
    for (let i = 0; i < 6; i++) con.cuadro();
    const p = con.vr.sitioPanel("tarjeta");
    assert.ok(p && mismoSitio(p, sitioA), `the spot of the layers: ${JSON.stringify(p)}`);
  } finally { (performance as { now: () => number }).now = prev; }
});

test("createVR: a spot is measured from the body, so it stays the same spot when the body turns (and the panel is in another place in the world)", async () => {
  const prev = performance.now;
  try {
    const t = await montar();
    t.vr.sitios((id) => (id === "tarjeta" ? sitioA : undefined));
    for (let i = 0; i < 6; i++) t.cuadro();
    t.vr.rig.rotation.y = Math.PI / 2; t.vr.rig.updateMatrixWorld(true);
    const dentro = t.vr.sitioPanel("tarjeta")!;
    assert.ok(mismoSitio(dentro, sitioA), "the panel turned with the rig: same spot");
    // a new session of the layers' answer puts it at the same SPOT but another world point
    t.vr.sitios((id) => (id === "tarjeta" ? sitioB : undefined)); t.vr.sitiosCambiaron();
    assert.ok(mismoSitio(t.vr.sitioPanel("tarjeta")!, sitioB), "the world's layer changed under the open panel: it goes there");
  } finally { (performance as { now: () => number }).now = prev; }
});

test("createVR: a conversation opens at the layers' spot, a hand letting go reports the new spot, a double trigger goes back, «Recolocar paneles» forgets the player's", async () => {
  const prev = performance.now;
  try {
    const t = await montar();
    let capa: Record<string, typeof sitioA> = { dialogo: sitioA }; // the layers' answer, as the page composes it
    t.vr.sitios((id) => capa[id]);
    const soltadas: { id: string; s: typeof sitioA }[] = [], volvidas: string[] = []; let recolocadas = 0;
    t.vr.alSoltarPanel((id, s) => soltadas.push({ id, s })); t.vr.alVolverPanel((id) => { volvidas.push(id); delete capa[id]; }); t.vr.alRecolocar(() => { recolocadas++; capa = {}; });
    for (let i = 0; i < 6; i++) t.cuadro();
    t.vr.dialogo({ nombre: "Alma", texto: "Hola", opciones: ["Hola", "Adiós"] });
    assert.ok(mismoSitio(t.vr.sitioPanel("dialogo")!, sitioA), "opened at the layers' spot, not in front of the eyes");
    // the next line of the same conversation does not move it
    t.vr.dialogo({ nombre: "Alma", texto: "Otra cosa", opciones: ["Vale"] });
    assert.ok(mismoSitio(t.vr.sitioPanel("dialogo")!, sitioA), "a next line stays where it is");
    // a hand takes the handle and sweeps it somewhere else
    const panel = t.vr.paneles().find((p) => p.asa?.fila === ID_ASA_DIALOGO)!;
    assert.ok(panel, "the conversation panel declares its handle");
    const o = { x: 0.3, y: 1.3, z: -0.1 }, aqui = t.vr.filaMundo(ID_ASA_DIALOGO)!;
    t.s.panel = panel; t.s.fila = ID_ASA_DIALOGO; t.s.rayo = haciaPunto(o, aqui);
    t.cuadro(); t.s.gatillo = true; t.cuadro();
    t.s.rayo = haciaPunto(o, { x: -0.8, y: 1.5, z: -1.3 }); t.cuadro(); t.cuadro();
    t.s.gatillo = false; t.cuadro();
    assert.equal(soltadas.length, 1, "told once when the hand let go");
    assert.equal(soltadas[0].id, "dialogo");
    assert.ok(mismoSitio(soltadas[0].s, t.vr.sitioPanel("dialogo")!), "the spot told is where the panel stands");
    assert.ok(!mismoSitio(soltadas[0].s, sitioA), "and it is not the old one");
    capa.dialogo = soltadas[0].s; // the page keeps it as the player's
    // a double trigger on the handle: «back to its place» → the page forgets it → the panel goes to the engine's own place (no layer left)
    t.s.rayo = haciaPunto(o, t.vr.filaMundo(ID_ASA_DIALOGO)!);
    t.s.gatillo = true; t.cuadro(); t.s.gatillo = false; t.cuadro(); t.reloj.t += 100; t.s.gatillo = true; t.cuadro(); t.s.gatillo = false; t.cuadro();
    assert.deepEqual(volvidas, ["dialogo"], "asked once");
    assert.equal(soltadas.length, 1, "the taps did not save a spot");
    const nace = t.vr.sitioPanel("dialogo")!;
    assert.ok(Math.abs(nace.dist - DIALOGO_NACE.dist) < 0.05 && Math.abs(nace.giro) < 0.05, `born in front of the eyes: ${JSON.stringify(nace)}`);
    assert.deepEqual(t.vr.sitiosEstado(), { sueltas: 1, volvidas: 1 });
    // the world fixes a spot, the player has none: «Recolocar paneles» moves the open panel there
    capa = { dialogo: sitioB, tarjeta: sitioA };
    t.vr.recolocarPaneles();
    assert.equal(recolocadas, 1, "the page was told to forget the player's spots");
    assert.deepEqual(capa, {}, "(the test's page did)");
    capa = { dialogo: sitioB };
    t.vr.sitiosCambiaron();
    assert.ok(mismoSitio(t.vr.sitioPanel("dialogo")!, sitioB), "the layers changed under the open panel");
    t.vr.recolocarPaneles();
    const otra = t.vr.sitioPanel("dialogo")!;
    assert.ok(Math.abs(otra.dist - DIALOGO_NACE.dist) < 0.05, `with nothing left it is back where it is born: ${JSON.stringify(otra)}`);
  } finally { (performance as { now: () => number }).now = prev; }
});

test("createVR: the menu opens at the layers' spot, and «Recolocar paneles» with nothing left puts it back in front of the eyes", async () => {
  const prev = performance.now;
  try {
    const t = await montar();
    let capa: Record<string, typeof sitioA> = { menu: sitioA };
    t.vr.sitios((id) => capa[id]); t.vr.alRecolocar(() => { capa = {}; });
    for (let i = 0; i < 6; i++) t.cuadro();
    assert.equal(t.vr.alternarMenu(), true, "opens");
    assert.ok(mismoSitio(t.vr.sitioPanel("menu")!, sitioA), `at the layers' spot ${JSON.stringify(t.vr.sitioPanel("menu"))}`);
    t.vr.recolocarPaneles();
    const nace = t.vr.sitioPanel("menu")!;
    assert.ok(Math.abs(nace.giro) < 0.1 && nace.dist > 0.35 && nace.dist < 0.75, `in front of the eyes, about 0,5 m (within a fingertip's reach): ${JSON.stringify(nace)}`);
    t.vr.alternarMenu(); assert.equal(t.vr.sitioPanel("menu"), null, "closed: no spot to read");
    capa = { menu: sitioB }; t.vr.alternarMenu();
    assert.ok(mismoSitio(t.vr.sitioPanel("menu")!, sitioB), "opened again at the new spot");
  } finally { (performance as { now: () => number }).now = prev; }
});
