// AR1: bounded planes from an XR frame. What may be claimed: a known plane (with extent), a point with no extent, or no data at all.
// A table is never taken for the floor: «floor» needs the device's own label or a person's confirmed mark.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerPlanos, impactoSobre, marcaManual, confirmarMarca, firmaPlanos, AREA_MIN } from "../packages/render/src/ar-planos.ts";

type V = [number, number, number];
// column-major rigid matrix: y axis = the plane's normal. `giro` turns about x (π/2 → a wall facing +z).
const matriz = (t: V, rx = 0): number[] => {
  const c = Math.cos(rx), s = Math.sin(rx);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, t[0], t[1], t[2], 1];
};
const cuadrado = (l: number) => [{ x: -l, y: 0, z: -l }, { x: l, y: 0, z: -l }, { x: l, y: 0, z: l }, { x: -l, y: 0, z: l }];
const plano = (id: string, t: V, rx: number, poligono: { x: number; y: number; z: number }[], etiqueta?: string, orientacion?: string) =>
  ({ id, planeSpace: id, polygon: poligono, semanticLabel: etiqueta, orientation: orientacion, matrix: matriz(t, rx) });
const marco = (ps: ReturnType<typeof plano>[]) => ({
  detectedPlanes: new Set(ps),
  getPose: (esp: unknown) => { const p = ps.find((q) => q.planeSpace === esp); return p ? { transform: { matrix: p.matrix } } : null; },
});

test("without plane data the answer is «sin datos», never a made-up plane", () => {
  assert.deepEqual(leerPlanos(undefined, {}), []);
  assert.deepEqual(leerPlanos({ getPose: () => null } as never, {}), []);
  assert.equal(impactoSobre([0, 0, 0], []).tipo, "sin-datos");
});

test("a lone hit point with no plane around is a point without extent", () => {
  const mesa = plano("m", [0, 0.7, -1], 0, cuadrado(0.4), "table");
  const ps = leerPlanos(marco([mesa]), {});
  assert.equal(impactoSobre([3, 0, 3], ps).tipo, "punto");
  const dentro = impactoSobre([0.1, 0.7, -1.1], ps);
  assert.equal(dentro.tipo, "plano");
  assert.equal(dentro.plano?.id, "m");
  assert.equal(impactoSobre([0.1, 1.2, -1.1], ps).tipo, "punto"); // right place on the map, 50 cm off the surface
});

test("floor, high table and wall away from the gaze are told apart by the device's labels", () => {
  const ps = leerPlanos(marco([
    plano("s", [0, 0, 0], 0, cuadrado(2), "floor"),
    plano("t", [2, 0.75, 0], 0, cuadrado(0.5), "table"),
    plano("p", [0, 1.2, -3], Math.PI / 2, cuadrado(1.5), "wall"),
  ]), {});
  const por = Object.fromEntries(ps.map((p) => [p.id, p]));
  assert.equal(por.s.clase, "suelo"); assert.equal(por.s.certeza, "dispositivo");
  assert.equal(por.t.clase, "mesa");
  assert.equal(por.p.clase, "pared");
  assert.ok(Math.abs(por.p.normal[2]) > 0.99, "wall normal is horizontal");
  assert.ok(Math.abs(por.t.altura - 0.75) < 1e-6);
  assert.ok(Math.abs(por.t.ancho - 1) < 1e-6 && Math.abs(por.t.largo - 1) < 1e-6);
});

test("a horizontal plane with no label is NOT the floor and NOT a table: it stays «horizontal», uncertain", () => {
  const baja = plano("a", [0, 0.02, 0], 0, cuadrado(1), undefined, "horizontal");
  const alta = plano("b", [1, 0.72, 0], 0, cuadrado(0.5), undefined, "horizontal");
  const ps = leerPlanos(marco([baja, alta]), {});
  for (const p of ps) { assert.equal(p.clase, "horizontal"); assert.equal(p.certeza, "ninguna"); assert.equal(p.confirmado, false); }
});

test("a horizontal plane far above the eyes is a ceiling (it cannot be floor or table)", () => {
  const ps = leerPlanos(marco([plano("c", [0, 2.6, 0], 0, cuadrado(1.5), undefined, "horizontal")]), {}, { ojoY: 1.6 });
  assert.equal(leerPlanos(marco([plano("c", [0, 2.6, 0], 0, cuadrado(1.5), undefined, "horizontal")]), {})[0].clase, "horizontal"); // no eye height known: no claim
  assert.equal(ps[0].clase, "techo"); assert.equal(ps[0].certeza, "inferida");
});

test("a vertical plane without label is a wall, inferred", () => {
  const ps = leerPlanos(marco([plano("v", [0, 1, -2], Math.PI / 2, cuadrado(1), undefined, "vertical")]), {});
  assert.equal(ps[0].clase, "pared"); assert.equal(ps[0].certeza, "inferida");
});

test("tiny, degenerate or unbounded polygons are dropped (no extent, no plane)", () => {
  const diminuto = plano("d", [0, 0, 0], 0, cuadrado(0.05), "floor");
  const dospuntos = plano("e", [0, 0, 0], 0, cuadrado(1).slice(0, 2), "floor");
  const vacio = plano("f", [0, 0, 0], 0, [], "floor");
  assert.ok(0.1 * 0.1 < AREA_MIN);
  assert.deepEqual(leerPlanos(marco([diminuto, dospuntos, vacio]), {}), []);
});

test("an unreadable pose skips that plane only", () => {
  const a = plano("a", [0, 0, 0], 0, cuadrado(1), "floor");
  const b = plano("b", [0, 0, 0], 0, cuadrado(1), "table");
  const m = marco([a, b]);
  m.getPose = (esp: unknown) => (esp === "a" ? null : { transform: { matrix: b.matrix } });
  assert.deepEqual(leerPlanos(m, {}).map((p) => p.id), ["b"]);
});

test("manual mark: never confirmed on its own; the person confirms; it has no extent", () => {
  const m = marcaManual([0, 0.1, -1], "suelo");
  assert.equal(m.clase, "suelo"); assert.equal(m.certeza, "manual"); assert.equal(m.confirmado, false);
  assert.equal(m.area, 0); assert.equal(m.poligono.length, 0);
  assert.equal(impactoSobre([0, 0.1, -1], [m]).tipo, "punto"); // a mark has no extent: still a point
  const c = confirmarMarca(m);
  assert.equal(c.confirmado, true); assert.equal(m.confirmado, false); // pure
  assert.equal(confirmarMarca(leerPlanos(marco([plano("x", [0, 0, 0], 0, cuadrado(1), "floor")]), {})[0]).certeza, "dispositivo"); // only marks change
});

test("the signature changes with ids, class and a moved plane, not with a re-read of the same frame", () => {
  const f = () => leerPlanos(marco([plano("s", [0, 0, 0], 0, cuadrado(2), "floor")]), {});
  assert.equal(firmaPlanos(f()), firmaPlanos(f()));
  const movido = leerPlanos(marco([plano("s", [0, 0.3, 0], 0, cuadrado(2), "floor")]), {});
  assert.notEqual(firmaPlanos(f()), firmaPlanos(movido));
  assert.notEqual(firmaPlanos(f()), firmaPlanos([]));
});

// ---- the session asks for plane detection only when the game wants planes ----
test("JuegoAR.planos asks the device for plane-detection (optional); a game without it does not", async () => {
  const THREE = await import("three");
  const pedidas: string[][] = [];
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { xr: { isSessionSupported: async () => true, requestSession: (_m: string, init: { optionalFeatures: string[] }) => { pedidas.push(init.optionalFeatures); return Promise.reject(Object.assign(new Error("x"), { name: "NotAllowedError" })); } } } });
  const { createAR } = await import("../packages/render/src/ar.ts");
  const ar = createAR({ renderer: { xr: { enabled: false, setReferenceSpaceType() {}, async setSession() {} } } as never, scene: new THREE.Scene(), world: new THREE.Group() });
  const base = { root: new THREE.Group() as never, superficie() {}, pulsar() {}, soltar() {}, update() {}, fin() {} };
  await ar.jugar({ ...base, planos() {} });
  await ar.jugar(base);
  assert.equal(pedidas.length, 2);
  assert.ok(pedidas[0].includes("plane-detection") && pedidas[0].includes("hit-test"));
  assert.ok(!pedidas[1].includes("plane-detection"));
});
