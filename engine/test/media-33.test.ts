// Front 33: screen sizes in metres. The pure decisions, and the two real verbs they use (objetos `mover`, web `poner`)
// against a headless server: size and source change while the place and the turn stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart, PlacedObject } from "../packages/feature/src/index.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as crearObjetosCliente } from "../features/objetos/client.ts";
import { crearWeb } from "../features/web/server.ts";
import { crearCliente as crearWebCliente } from "../features/web/client.ts";
import type { Pantalla } from "../features/web/client.ts";
import { NUEVA, conProporcion, destinos, elegido, escalasPara, medidasDeMonitor, medidasValidas, pedidoWeb } from "../apps/plaza/pantalla-medidas.ts";
import type { Caja } from "../apps/plaza/pantalla-medidas.ts";

const CAJA: Caja = [-0.89, -0.5, -0.05, 0.89, 0.5, 0.05]; // a 16:9 picture, as the editor measures it

test("metres of a video screen come from its box and scale, and go back to a scale", () => {
  assert.deepEqual(medidasDeMonitor(CAJA, { sx: 2, sy: 2 }), { ancho: 3.56, alto: 2 });
  assert.deepEqual(escalasPara(CAJA, { ancho: 3.56, alto: 2 }), { sx: 2, sy: 2 });
  assert.deepEqual(escalasPara(CAJA, { ancho: 1.78, alto: 3 }), { sx: 1, sy: 3 });
  assert.equal(escalasPara(CAJA, { ancho: 13, alto: 2 }), null);
  assert.equal(escalasPara(CAJA, { ancho: 3, alto: Number.NaN }), null);
});

test("the proportion is kept from whichever side is typed; the limits are inclusive", () => {
  assert.deepEqual(conProporcion({ ancho: 3.2, alto: 1.8 }, "ancho", 6.4), { ancho: 6.4, alto: 3.6 });
  assert.deepEqual(conProporcion({ ancho: 3.2, alto: 1.8 }, "alto", 0.9), { ancho: 1.6, alto: 0.9 });
  assert.equal(medidasValidas({ ancho: 12, alto: 0.3 }), true);
  assert.equal(medidasValidas({ ancho: 0.49, alto: 1 }), false);
});

const pantalla = (mas: Partial<Pantalla>): Pantalla => ({ id: "w1", url: "https://a.org/", titulo: "A", texto: "t", x: 2, y: 3, z: -4, ry: 90, ancho: 5, alto: 2, marco: "si", fichero: false, inicio: 0, en: "", compartida: false, propia: "https://a.org/", ...mas });

test("the destinations in reach, and a web screen on its own is never chosen by itself", () => {
  const yo = { x: 0, z: 0 }, monitor = { key: "o1", x: 20, y: 1, z: 0 };
  const hay = destinos(yo, [monitor], [pantalla({}), pantalla({ id: "w2", en: "o1" }), pantalla({ id: "w3", x: 100 })]);
  assert.deepEqual(hay.map((d) => (d.tipo === "monitor" ? d.key : d.pantalla.id)), ["o1", "w1"]);
  assert.equal(elegido("", hay), "m:o1");
  assert.equal(elegido("", destinos(yo, [], [pantalla({})])), NUEVA);
  assert.equal(elegido("w:w1", hay), "w:w1");
  assert.equal(elegido("w:gone", hay), NUEVA);
});

/** One page with both features; `puede` answers every permission the server asks for. */
function mundo(puede: boolean) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearObjetos(), crearWeb({ dominios: ["a.org", "b.org"] })], puede: () => puede });
  const t = inst.join(0), objetos = crearObjetosCliente(), web = crearWebCliente(), drawn = new Map<string, PlacedObject>();
  new ClientSession(t, { features: [objetos.part as ClientPart, web.part as ClientPart], view: { label() {}, bounce() {}, place: (k, o) => { if (o) drawn.set(k, o); else drawn.delete(k); }, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const pump = () => { for (let i = 0; i < 3; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  return { b: objetos.constructor, w: web.web, pump };
}

test("resizing through `mover` changes only the two scales, also on a pinned thing", () => {
  const { b, pump } = mundo(true);
  assert.equal(b.colocarEn("bloque", { x: 2, y: 1.6, z: -4 }).ok, true); // any placed thing: a video screen is one
  pump();
  const id = b.lista()[0].id;
  b.transformar(id, { ry: 45 });
  pump();
  b.seleccionar(id); b.fijar(); pump();
  const antes = { ...b.objeto(id)! };
  assert.equal(b.transformar(id, escalasPara(CAJA, { ancho: 7.12, alto: 3 })!).ok, true);
  pump();
  const despues = b.objeto(id)!;
  assert.deepEqual([despues.sx, despues.sy].map(Number), [4, 3]);
  for (const k of ["x", "y", "z", "rx", "ry", "rz", "sz"]) assert.equal(despues[k], antes[k], k);
});

test("a web screen keeps id, place and size when its source changes, and place when it is resized", () => {
  const { w, pump } = mundo(true);
  w.poner({ url: "https://a.org/", titulo: "A", x: 2, y: 3, z: -4, ry: 90, ancho: 5, alto: 2 });
  pump();
  const uno = w.pantallas()[0];
  w.poner(pedidoWeb(uno, { url: "https://b.org/", titulo: "B" }));
  pump();
  const dos = w.pantallas()[0];
  assert.equal(w.pantallas().length, 1);
  assert.equal(dos.url, "https://b.org/");
  assert.deepEqual([dos.id, dos.x, dos.y, dos.z, dos.ry, dos.ancho, dos.alto], [uno.id, 2, 3, -4, 90, 5, 2]);
  w.poner(pedidoWeb(dos, { ancho: 3, alto: 3 }));
  pump();
  const tres = w.pantallas()[0];
  assert.deepEqual([tres.id, tres.url, tres.x, tres.y, tres.z, tres.ry, tres.ancho, tres.alto], [uno.id, "https://b.org/", 2, 3, -4, 90, 3, 3]);
});

test("without permission the server changes nothing", () => {
  const { b, w, pump } = mundo(false);
  w.poner({ url: "https://a.org/", titulo: "A", x: 0, z: 0 });
  b.colocarEn("bloque", { x: 0, y: 0, z: 0 });
  pump();
  assert.equal(w.pantallas().length, 0);
  assert.equal(b.lista().length, 0);
});
