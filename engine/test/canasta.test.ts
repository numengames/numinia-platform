// canasta.test.ts — unit tests for the basketball arcade rules
import { test } from "node:test";
import assert from "node:assert/strict";
import { azarDe, aterrizaje, entra, puntuar, textoDe, ARO, BOLA_R, TEMBLOR } from "../features/canasta/oleada.ts";
import { FUERZA_IDEAL, LIMPIA, REBOTE, ZONA_FUERZA, desvioFuerza, OLEADA_S, canasta as decl } from "../features/canasta/feature.ts";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearCanasta } from "../features/canasta/server.ts";
import { crearCliente } from "../features/canasta/client.ts";
import { ARO_R, ARO_Y, ARO_Z, BOLA_R as BOLA_R_3D } from "../packages/render/src/piezas/canasta/canasta.ts";
import { crearFunciones } from "../features/funciones/server.ts";
import { crearGanchos } from "../features/ganchos-capsulas.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";

test("canasta: azarDe is deterministic", () => {
  // Same inputs always give the same output (no Math.random)
  const a = azarDe(100, 1, 1, 12345);
  const b = azarDe(100, 1, 1, 12345);
  assert.deepEqual(a, b);

  // Different inputs give different outputs
  const c = azarDe(100, 1, 1, 12346);
  assert.notDeepEqual(a, c);
});

test("canasta: azarDe produces values in [0, 1)", () => {
  for (let i = 0; i < 100; i++) {
    const [a, b] = azarDe(i, i * 7, i * 13, i * 31);
    assert(a >= 0 && a < 1, `a = ${a}`);
    assert(b >= 0 && b < 1, `b = ${b}`);
  }
});

test("canasta: desvioFuerza rounds correctly", () => {
  // Inside ideal: 0
  assert.equal(desvioFuerza(FUERZA_IDEAL), 0);

  // Exact values
  assert.equal(desvioFuerza(0.65), 0);
  assert.equal(desvioFuerza(0.69), 0.04);
  assert.equal(desvioFuerza(0.61), -0.04);

  // Clamped to [0, 1]
  assert.equal(desvioFuerza(2), 1 - FUERZA_IDEAL);
  assert.equal(desvioFuerza(-1), -FUERZA_IDEAL);
});

test("canasta: aterrizaje with ideal strength stays in tremor radius", () => {
  const zona = ZONA_FUERZA.raton;
  for (let i = 0; i < 50; i++) {
    const u = azarDe(i, 1, 1, 1);
    const { dx, dy } = aterrizaje(FUERZA_IDEAL, 0, u, zona);
    const dist = Math.hypot(dx, dy);
    assert(dist <= TEMBLOR + 0.001, `dist = ${dist}, TEMBLOR = ${TEMBLOR}`);
  }
});

test("canasta: aterrizaje weak throw drops", () => {
  const zona = ZONA_FUERZA.raton;
  // Very weak throw (0.3) should drop significantly
  const u = azarDe(1, 1, 1, 1);
  const weak = aterrizaje(0.3, 0, u, zona);
  const ideal = aterrizaje(FUERZA_IDEAL, 0, u, zona);
  // The y component should be lower (more negative) for weak throws
  assert(weak.dy < ideal.dy, `weak.dy = ${weak.dy}, ideal.dy = ${ideal.dy}`);
});

test("canasta: aterrizaje strong throw climbs", () => {
  const zona = ZONA_FUERZA.raton;
  // Very strong throw (1.0) should climb
  const u = azarDe(1, 1, 1, 1);
  const strong = aterrizaje(1.0, 0, u, zona);
  const ideal = aterrizaje(FUERZA_IDEAL, 0, u, zona);
  // The y component should be higher (more positive) for strong throws
  assert(strong.dy > ideal.dy, `strong.dy = ${strong.dy}, ideal.dy = ${ideal.dy}`);
});

test("canasta: aterrizaje giro affects lateral position", () => {
  const zona = ZONA_FUERZA.raton;
  const u: [number, number] = [0.5, 0]; // No tremor contribution
  const left = aterrizaje(FUERZA_IDEAL, -0.2, u, zona);
  const right = aterrizaje(FUERZA_IDEAL, 0.2, u, zona);
  const center = aterrizaje(FUERZA_IDEAL, 0, u, zona);
  
  assert(left.dx < center.dx, `left.dx = ${left.dx}, center.dx = ${center.dx}`);
  assert(right.dx > center.dx, `right.dx = ${right.dx}, center.dx = ${center.dx}`);
});

test("canasta: entra detects clean shot to center", () => {
  // Perfect shot to center
  const result = entra(0, 0);
  assert(result.canasta, "should be a basket");
  assert(result.limpia, "should be clean");
  assert(!result.tocaAro, "should not touch rim");
  assert(!result.tocaTablero, "should not touch backboard");
});

test("canasta: entra detects rim shot", () => {
  // Shot near the edge of the hoop
  const margen = ARO.R - BOLA_R * 0.9;
  const result = entra(margen * 0.9, 0);
  assert(result.canasta, "should still be a basket");
  assert(!result.limpia, "should not be clean");
  assert(result.tocaAro, "should touch rim");
});

test("canasta: entra detects miss", () => {
  // Shot way outside
  const result = entra(0.5, 0.5);
  assert(!result.canasta, "should miss");
  assert(!result.limpia, "should not be clean");
});

test("canasta: puntuar scores correctly", () => {
  // Clean shot
  assert.equal(puntuar(true, true), LIMPIA);
  
  // Rim/backboard shot
  assert.equal(puntuar(true, false), REBOTE);
  
  // Miss
  assert.equal(puntuar(false, false), 0);
  assert.equal(puntuar(false, true), 0); // Can't be clean if it didn't go in
});

test("canasta: textoDe produces correct messages", () => {
  assert.equal(textoDe(false, false, 0, 5), "Fuera");
  assert.equal(textoDe(true, true, 3, 8), "¡Limpia! +3 · 8");
  assert.equal(textoDe(true, false, 2, 10), "Rebote +2 · 10");
});

test("canasta: clean shot probability with ideal throw", () => {
  // With ideal strength and no giro, aiming at center should mostly score clean
  const zona = ZONA_FUERZA.raton;
  let clean = 0, baskets = 0, total = 100;
  
  for (let i = 0; i < total; i++) {
    const u = azarDe(i, 1, 1, i * 7);
    const { dx, dy } = aterrizaje(FUERZA_IDEAL, 0, u, zona);
    const result = entra(dx, dy);
    if (result.canasta) {
      baskets++;
      if (result.limpia) clean++;
    }
  }
  
  // Most ideal shots should be baskets
  assert(baskets >= total * 0.7, `baskets = ${baskets}/${total}`);
  // Most baskets should be clean
  assert(clean >= baskets * 0.5, `clean = ${clean}/${baskets}`);
});

test("canasta: constants match expected values", () => {
  assert.equal(LIMPIA, 3, "clean shot = 3 points");
  assert.equal(REBOTE, 2, "rim/backboard shot = 2 points");
  assert.equal(FUERZA_IDEAL, 0.65, "ideal strength = 0.65");
});

// ---- the piece on a real server instance (in-memory world, pages pumped by 20 Hz ticks) ----
const SITIO = { id: "canasta", nombre: "Canasta", x: 10, z: 0, y: 0, radio: 4.5, remoto: true };
function mundo(features = [crearCanasta({ sitios: [SITIO] })]) {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features, log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const eventos: { event: string; msg: Record<string, unknown> }[] = [];
  const t = inst.join(0), cli = crearCliente();
  let token: string | null = null;
  const s = new ClientSession(t, { identity: { load: () => token, save: (v: string) => { token = v; } }, features: cli.parts });
  s.features.tap((feature, event, msg) => { if (feature === "canasta") eventos.push({ event, msg }); });
  const pump = (ticks = 1) => { for (let i = 0; i < ticks; i++) { t.flush(); inst.tick(); t.flush(); } };
  const place = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); };
  const evs = (ev: string) => eventos.filter((x) => x.event === ev).map((x) => x.msg);
  return { s, cli, pump, place, evs };
}

test("registered on both sides, and the drawing uses the scorer's sizes", () => {
  assert.deepEqual(decl.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "canasta"));
  assert.ok(paginas.some((f) => f.feature.id === "canasta"));
  assert.deepEqual([ARO_R, ARO_Y, ARO_Z, BOLA_R_3D], [ARO.R, ARO.y, ARO.zDesdeTablero, BOLA_R]);
});

test("a full 60 s wave: start at the hoop, throw, score and time, end and record", () => {
  const W = mundo();
  W.pump(2); W.place(8, 0); W.pump(4);
  assert.equal(W.cli.canasta.jugar("canasta").ok, true); W.pump(2);
  assert.equal(W.cli.canasta.tirando(), true);
  assert.equal(W.s.features.stateOf("canasta").get("canasta")?.ocupado, true);
  for (let i = 0; i < 6; i++) { assert.equal(W.cli.canasta.lanzar(FUERZA_IDEAL, 0, "teclado").ok, true); W.pump(20); }
  const tiros = W.evs("tiro");
  assert.equal(tiros.length, 6);
  const suma = tiros.reduce((a, t) => a + Number(t.puntos), 0);
  assert.ok(suma > 0, "a good throw scores");
  assert.equal(W.cli.canasta.estado().puntos, suma);
  W.pump(OLEADA_S * 20);
  assert.equal(W.cli.canasta.tirando(), false);
  assert.deepEqual(W.cli.canasta.estado().fin, { tiros: 6, puntos: suma, record: true });
  assert.equal(W.evs("tiempo").at(-1)?.segundos, 1);
  assert.equal(W.evs("marcador").at(-1)?.record, suma);
  assert.equal(W.s.features.stateOf("canasta").get("canasta")?.ocupado, false);
});

test("strength 0 falls short, walking away ends the wave, and from the wall it can be played afar", () => {
  const W = mundo();
  W.pump(2); W.place(8, 0); W.pump(4);
  W.cli.canasta.jugar("canasta"); W.pump(2);
  W.cli.canasta.lanzar(0); W.pump(2);
  assert.equal(W.evs("tiro").at(-1)?.canasta, false);
  W.place(-10, 0); W.pump(2);
  assert.equal(W.cli.canasta.tirando(), false);
  W.cli.canasta.jugar("canasta", "pared"); W.pump(5);
  assert.equal(W.cli.canasta.tirando(), true, "a wall wave does not end for being far");
  assert.equal(W.cli.canasta.salir().ok, true); W.pump(2);
  assert.equal(W.cli.canasta.tirando(), false);
});

test("the switch turns the hoop off (and ends the wave), and a thrown capsule unfolds one", () => {
  const ganchos = crearGanchos(), interruptor = crearFunciones({});
  interruptor.enlace.conectar({ normas: null, presentes: ["canasta"] }); // what packages/server does at start
  const W = mundo([interruptor, crearCanasta({ sitios: [SITIO], ganchos })]);
  W.pump(2); W.place(8, 0); W.pump(4);
  const kit = ganchos.kit("canasta")!;
  assert.equal(kit.desplegar({ id: "cap-1", x: 8, y: 0, z: 3, rumbo: 0 }).ok, true);
  W.pump(2);
  assert.equal(kit.existe("cap-1"), true);
  assert.ok(W.cli.canasta.sitios().some((s) => s.id === "cap-1"));
  kit.plegar("cap-1"); W.pump(2);
  assert.equal(kit.existe("cap-1"), false);
  W.cli.canasta.jugar("canasta"); W.pump(2);
  assert.equal(W.cli.canasta.tirando(), true);
  assert.equal(interruptor.enlace.cambiar("canasta", false, "test").ok, true); W.pump(3);
  assert.equal(W.cli.canasta.tirando(), false);
  assert.equal(W.cli.canasta.jugar("canasta").ok, false);
  assert.equal(kit.disponible(), false);
  assert.deepEqual(W.cli.canasta.sitios(), []);
});
