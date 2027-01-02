import { test } from "node:test";
import assert from "node:assert/strict";
import { leerInterfaz, leerInterfazTolerante, componer, aPixeles, aFraccion, interfazVacia, interfazSinNada, MAX_SITIOS } from "../packages/feature/src/sitios.ts";

test("sitios: a world's layer reads marcos, ocultos, paneles and vr; an empty object is an empty layer", () => {
  const r = leerInterfaz({ schema: "numinia-engine/interfaz-mundo@1", marcos: { "hud.misiones": [20.4, -30] }, ocultos: ["hud.reloj", "hud.reloj"], paneles: { gente: { fx: 0, fy: 0.5 } }, vr: { menu: { dist: 1.2, alto: 1.3, giro: 0.4 } } });
  assert.ok(r.ok);
  assert.deepEqual(r.value, { marcos: { "hud.misiones": [20, -30] }, ocultos: ["hud.reloj"], paneles: { gente: { fx: 0, fy: 0.5 } }, vr: { menu: { dist: 1.2, alto: 1.3, giro: 0.4 } } });
  const v = leerInterfaz({});
  assert.ok(v.ok && interfazSinNada(v.value));
});

test("sitios: what does not read is an issue with its path and a fix; the tolerant reader keeps the rest", () => {
  const raw = { marcos: { "Mal id": [1, 2], ok: [1, 2], lejos: [99999, 0] }, paneles: { libro: { fx: 2, fy: 0 }, bolsa: { fx: 1, fy: 1 } }, vr: { menu: { dist: 9, alto: 1, giro: 0 } }, ocultos: "no" };
  const r = leerInterfaz(raw);
  assert.equal(r.ok, false);
  if (!r.ok) {
    const paths = r.issues.map((i) => i.path).sort();
    assert.deepEqual(paths, ["marcos.Mal id", "marcos.lejos", "ocultos", "paneles.libro", "vr.menu"]);
    assert.ok(r.issues.every((i) => i.message.length > 10));
  }
  assert.deepEqual(leerInterfazTolerante(raw), { marcos: { ok: [1, 2] }, ocultos: [], paneles: { bolsa: { fx: 1, fy: 1 } }, vr: {} });
  assert.deepEqual(leerInterfazTolerante(null), interfazVacia());
  assert.deepEqual(leerInterfazTolerante("x"), interfazVacia());
});

test("sitios: too many entries are refused past the limit", () => {
  const muchos = Object.fromEntries(Array.from({ length: MAX_SITIOS + 5 }, (_, i) => [`p${i}`, { fx: 0.5, fy: 0.5 }]));
  const r = leerInterfaz({ paneles: muchos });
  assert.equal(r.ok, false);
  assert.equal(Object.keys(leerInterfazTolerante({ paneles: muchos }).paneles).length, MAX_SITIOS);
});

test("sitios: the player's spot wins over the world's, the world's over the engine's", () => {
  assert.equal(componer("motor"), "motor");
  assert.equal(componer("motor", "mundo"), "mundo");
  assert.equal(componer("motor", "mundo", "jugador"), "jugador");
  assert.equal(componer("motor", undefined, "jugador"), "jugador");
});

test("sitios: a panel's spot is a fraction of the free room, so it means the same on every screen", () => {
  const caja = { w: 400, h: 300 };
  assert.deepEqual(aPixeles({ fx: 0.5, fy: 0.5 }, caja, { w: 1600, h: 900 }), { x: 600, y: 300 });
  assert.deepEqual(aPixeles({ fx: 1, fy: 0 }, caja, { w: 1280, h: 720 }), { x: 880, y: 0 });
  assert.deepEqual(aFraccion(600, 300, caja, { w: 1600, h: 900 }), { fx: 0.5, fy: 0.5 });
  assert.deepEqual(aFraccion(-50, 2000, caja, { w: 1600, h: 900 }), { fx: 0, fy: 1 });
  assert.deepEqual(aFraccion(0, 0, { w: 2000, h: 300 }, { w: 1600, h: 900 }), { fx: 0.5, fy: 0 }); // no room on x: centred
  assert.deepEqual(aPixeles({ fx: 1, fy: 1 }, { w: 2000, h: 1000 }, { w: 1600, h: 900 }), { x: 0, y: 0 });
});
