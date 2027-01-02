// C7: the player's layer of the headset panels' spots (apps/plaza/sitios-vr.ts): saved on this device, composed with the world's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearSitiosVR, CLAVE_SITIOS_VR } from "../apps/plaza/sitios-vr.ts";
import { MAX_SITIOS } from "../packages/feature/src/sitios.ts";

const A = { dist: 1.3, alto: 1.45, giro: 0.7 }, B = { dist: 1.6, alto: 1.2, giro: -0.9 };
const almacenFalso = (ini: Record<string, string> = {}) => { const d = { ...ini }; return { d, getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => { d[k] = v; }, removeItem: (k: string) => { delete d[k]; } }; };

test("sitiosVR: no layer says anything → undefined (the panel is born where it always was)", () => {
  const s = crearSitiosVR({ mundo: () => ({}), almacen: almacenFalso() });
  assert.equal(s.sitio("menu"), undefined); assert.equal(s.origen("menu"), "motor");
});

test("sitiosVR: player > world > engine, and each layer comes back when the one above is forgotten", () => {
  const al = almacenFalso();
  const s = crearSitiosVR({ mundo: () => ({ menu: B, dialogo: B }), almacen: al });
  assert.deepEqual(s.sitio("menu"), B); assert.equal(s.origen("menu"), "mundo");
  assert.ok(s.guardar("menu", A));
  assert.deepEqual(s.sitio("menu"), A); assert.equal(s.origen("menu"), "jugador");
  assert.deepEqual(s.sitio("dialogo"), B, "another panel is untouched");
  assert.equal(s.quitar("menu"), true, "«Volver a su sitio»: the world's spot comes back");
  assert.deepEqual(s.sitio("menu"), B); assert.equal(s.quitar("menu"), false, "nothing more to forget");
  assert.equal(al.getItem(CLAVE_SITIOS_VR), null, "the last spot forgotten leaves no key behind");
});

test("sitiosVR: what was saved is read again by another page load on the same device; quitarTodos forgets all", () => {
  const al = almacenFalso();
  const s1 = crearSitiosVR({ mundo: () => ({}), almacen: al });
  s1.guardar("menu", A); s1.guardar("tarjeta", B);
  const s2 = crearSitiosVR({ mundo: () => ({}), almacen: al });
  assert.deepEqual(s2.sitio("menu"), A); assert.deepEqual(s2.sitio("tarjeta"), B);
  assert.equal(s2.quitarTodos(), 2);
  assert.equal(crearSitiosVR({ mundo: () => ({}), almacen: al }).sitio("menu"), undefined);
});

test("sitiosVR: rubbish, a blocked or full storage and a world layer that throws never break it", () => {
  assert.equal(crearSitiosVR({ mundo: () => ({}), almacen: almacenFalso({ [CLAVE_SITIOS_VR]: "{no json" }) }).sitio("menu"), undefined);
  assert.equal(crearSitiosVR({ mundo: () => ({}), almacen: almacenFalso({ [CLAVE_SITIOS_VR]: JSON.stringify({ menu: { dist: 99, alto: 1, giro: 0 }, ficha: B }) }) }).sitio("menu"), undefined, "a spot out of its limits is dropped");
  const lleno = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => { throw new Error("blocked"); } };
  const s = crearSitiosVR({ mundo: () => { throw new Error("no layer"); }, almacen: lleno });
  assert.ok(s.guardar("menu", A), "kept for this page even if it cannot be stored"); assert.deepEqual(s.sitio("menu"), A);
  assert.equal(s.quitarTodos(), 1);
  assert.equal(crearSitiosVR({ mundo: () => ({}), almacen: null }).guardar("menu", A), true, "no storage at all: this page only");
});

test("sitiosVR: it refuses an id or a spot that does not read, and a layer that is full", () => {
  const s = crearSitiosVR({ mundo: () => ({}), almacen: almacenFalso() });
  assert.equal(s.guardar("Mal id", A), false);
  assert.equal(s.guardar("menu", { dist: 50, alto: 1, giro: 0 }), false);
  assert.equal(s.guardar("menu", { dist: NaN, alto: 1, giro: 0 }), false);
  for (let i = 0; i < MAX_SITIOS; i++) assert.ok(s.guardar(`p${i}`, A));
  assert.equal(s.guardar("uno-mas", A), false, "past the limit");
  assert.ok(s.guardar("p0", B), "but an existing one may change");
});
