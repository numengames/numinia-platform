// The map's parts that need no page: the big map's arithmetic, the destination and trips, and the built-in sources.
import test from "node:test";
import assert from "node:assert/strict";
import { capaCubre, marcadorBajo, ventanaVisible } from "../apps/plaza/mapa-logica.ts";
import { crearViaje } from "../apps/plaza/mapa-viaje.ts";
import { crearFuentes } from "../apps/plaza/mapa-fuentes.ts";
import { estadoInicial, type HostMapa } from "../apps/plaza/mapa-contexto.ts";
import { crearRegistro, reunir, type Fuente, type Marcador, type Vista } from "../packages/client/src/mapa.ts";

const vista: Vista = { cx: 10, cz: -20, escala: 2, giro: 0, ancho: 200, alto: 100 };

test("the big map's view: the world rectangle it shows, and whether a painted window still serves", () => {
  assert.deepEqual(ventanaVisible(vista), { x0: -40, z0: -45, x1: 60, z1: 5 });
  const capa = { x0: -50, z0: -55, x1: 70, z1: 15, escala: 2 };
  assert.equal(capaCubre(capa, vista), true);
  assert.equal(capaCubre({ ...capa, x0: -39 }, vista), false, "the view runs off the painted window");
  assert.equal(capaCubre({ ...capa, escala: 1 }, vista), false, "too coarse");
  assert.equal(capaCubre({ ...capa, escala: 4 }, vista), false, "too fine");
});

test("what is under the pointer: the nearest that serves, inside the radius, the first on a tie", () => {
  const m = (id: string, x: number): Marcador => ({ id, tipo: "lugar", nombre: id, x, z: -20 });
  const ms = [m("far", 30), m("a", 12), m("b", 12), m("tu", 10)], centro = { px: 100, py: 50 };
  assert.equal(marcadorBajo(ms, vista, centro, 16, (x) => x.id !== "tu")?.id, "a");
  assert.equal(marcadorBajo(ms, vista, centro, 16, () => true)?.id, "tu");
  assert.equal(marcadorBajo(ms, vista, centro, 4, (x) => x.id !== "tu"), null, "exactly at the radius is outside");
});

test("destination and trips: set, arrive, go and come back, with what is said", () => {
  const dicho: string[] = [], viajes: [number, number][] = [], quitadas: number[] = [];
  let cerradas = 0;
  const h = {
    view: { waypoint: () => 7, dropWaypoint: (id: number) => { quitadas.push(id); } },
    teletransporte: { activo: () => true, ir: (x: number, z: number) => { viajes.push([x, z]); } },
  } as unknown as HostMapa;
  const est = estadoInicial();
  est.yo = { x: 0, z: 0 };
  const v = crearViaje({ h, est, anunciar: (t) => { dicho.push(t); }, cerrarVentana: () => { cerradas++; }, pintarDetalle: () => {}, cambio: () => {} });
  v.marcarDestino({ id: "a", nombre: "Fountain", x: 20, z: 0 });
  assert.equal(est.destino?.baliza, 7);
  v.comprobarLlegada();
  assert.ok(est.destino, "still far");
  est.yo = { x: 19, z: 0 };
  v.comprobarLlegada();
  assert.equal(est.destino, null);
  assert.deepEqual(quitadas, [7]);
  assert.equal(v.puedeVolver(), false);
  v.irA({ id: "b", nombre: "Gate", x: 5, z: 5 });
  assert.equal(v.puedeVolver(), true);
  assert.equal(v.volver(), true);
  assert.equal(v.puedeVolver(), false);
  assert.deepEqual(viajes, [[5, 5], [19, 0]]);
  assert.equal(cerradas, 2);
  assert.equal(dicho.length, 4);
});

test("built-in sources: in their order, with the AI mark deciding the kind and the facing taken from your steps", () => {
  let pos = { x: 1, z: 1 };
  const h = {
    session: { entity: 1, selfPosition: () => pos, remotePositions: () => [{ id: 2, x: 3, z: 4 }, { id: 3, x: 5, z: 6 }], features: { cards: () => [] }, who: { id: "u", nombre: "Ada" } },
    view: {},
    otros: () => ({ chat: { nombres: new Map([[2, "Bo"], [3, "Cy*"]]) } }),
  } as unknown as HostMapa;
  const est = estadoInicial(), fuentes = new Map<string, Fuente>();
  const f = crearFuentes({ h, reg: crearRegistro(), est, fuentes, mundo: null, esIA: (n) => n.endsWith("*") });
  assert.deepEqual([...fuentes.keys()], ["tu", "gente", "fichas", "interes", "misiones", "destino"]);
  f.mirar();
  pos = { x: 2, z: 1 };
  f.mirar();
  assert.deepEqual(est.yo, pos);
  assert.notEqual(est.yawYo, 0, "a step sideways turns you");
  assert.deepEqual(reunir(fuentes).marcadores.map((m) => [m.id, m.tipo]), [["tu", "tu"], ["p2", "persona"], ["p3", "agente"]]);
});
