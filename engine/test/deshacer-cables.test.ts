// A07-M11 — undo and redo also cover cables and switches: ONE pile per person, in the order made; the server checks the
// permission again and never writes over what somebody else changed afterwards. Headless, pages pumped by 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearDisparadores, leerDisparadores, serializarDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { crearTrepar } from "../features/trepar/server.ts";
import { crearCliente as clienteTrepar } from "../features/trepar/client.ts";

const sign = signer("una-clave-de-prueba-larga");
const cable = (id: string) => ({ id, nombre: id, tipo: "boton", x: 1, y: 0, z: 0, frase: "E: pulsar", receptores: [{ accion: "suena", sonido: "din" }] });
const recep = (sonido: string) => JSON.stringify([{ accion: "suena", sonido }]);

function mundo(puede: (e: number, accion: string) => boolean = () => true) {
  let fichero = "";
  const lista = leerDisparadores({ disparadores: [cable("uno"), cable("dos")] }).disparadores;
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearObjetos(), crearDisparadores({ disparadores: lista, escribir: (ds) => { fichero = JSON.stringify(serializarDisparadores(ds)); } }), crearTrepar()], identitySign: sign, puede: (_w, accion, e) => puede(e, accion) });
  const pages = [0, 1].map((i) => {
    const t = inst.join(i);
    let k: string | null = null;
    const s = new ClientSession(t, { identity: { load: () => k, save: (x) => { k = x; } }, features: [...clienteDisparadores().parts, clienteObjetos().part, ...clienteTrepar().parts] });
    return { t, s };
  });
  const pump = (ticks = 40) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  pump();
  const pide = (i: number, pieza: string, verbo: string, m: Record<string, unknown> = {}) => { const r = pages[i]!.s.features.send(pieza, verbo, m as never); assert.equal(r.ok, true, `${pieza}.${verbo}: ${JSON.stringify(r)}`); pump(); };
  const rechazos = (i: number, pieza: string) => pages[i]!.s.features.log.filter((l) => l.feature === pieza && l.event === "rechazado").map((l) => String(l.msg.motivo));
  const estado = (pieza: string, clave: string) => pages[0]!.s.features.stateOf(pieza).get(clave);
  const cuantos = (pieza: string) => pages[0]!.s.features.stateOf(pieza).size;
  return { pide, rechazos, estado, cuantos, fichero: () => fichero };
}
const editar = (nombre: string, sonido: string) => ({ disparador: "uno", nombre, tipo: "boton", senal: "", cooldown: 0, unSoloUso: false, invisible: false, mover: false, x: 0, y: 0, z: 0, receptores: recep(sonido) });
const nuevo = { disparador: "tres", nombre: "tres", tipo: "boton", x: 2, y: 0, z: 0, radio: 2, frase: "E: pulsar", senal: "", cooldown: 0, unSoloUso: false, invisible: false, receptores: recep("din") };

test("A07-M11: create, edit and delete a cable, undo all three = same disparadores.json; redo works too", () => {
  const m = mundo();
  // a first round trip writes the file as the server writes it
  m.pide(0, "disparadores", "activar", { disparador: "uno", si: false }); m.pide(0, "objetos", "deshacer");
  const antes = m.fichero();
  m.pide(0, "disparadores", "crearDisparador", nuevo);
  m.pide(0, "disparadores", "editarDisparador", editar("otro", "gong"));
  m.pide(0, "disparadores", "borrarDisparador", { disparador: "uno" });
  const despues = m.fichero();
  assert.notEqual(despues, antes);
  for (let i = 0; i < 3; i++) m.pide(0, "objetos", "deshacer");
  assert.equal(m.fichero(), antes);
  for (let i = 0; i < 3; i++) m.pide(0, "objetos", "rehacer");
  assert.equal(m.fichero(), despues);
});

test("A07-M11: one order of undo across objects, cables and switches", () => {
  const m = mundo();
  const trepa = () => m.estado("trepar", "mundo")?.activa ?? null;
  m.pide(0, "trepar", "encender", { activa: true });
  m.pide(0, "disparadores", "borrarDisparador", { disparador: "dos" });
  assert.equal(m.estado("disparadores", "dos"), undefined);
  const conTrepar = trepa();
  m.pide(0, "objetos", "colocar", { modelo: biblioteca.modelos[0]!.modelo, x: 2, y: 0, z: 3, ry: 0, nombre: "banco", decorado: false });
  assert.equal(m.cuantos("objetos"), 1);
  m.pide(0, "objetos", "deshacer");
  assert.equal(m.cuantos("objetos"), 0, "the object goes first");
  assert.equal(m.estado("disparadores", "dos"), undefined, "the cable is still gone");
  m.pide(0, "objetos", "deshacer");
  assert.ok(m.estado("disparadores", "dos"), "the cable comes back first");
  assert.equal(trepa(), conTrepar, "the switch is untouched");
  m.pide(0, "objetos", "deshacer");
  m.pide(0, "trepar", "encender", { activa: true });
  assert.deepEqual(m.rechazos(0, "trepar"), [], "it was off again, so it can be switched on");
});

test("A07-M11: per person, permission checked again, and never over somebody else's later change", () => {
  let manda = true;
  const m = mundo((e) => manda || e !== 1);
  m.pide(0, "disparadores", "editarDisparador", editar("mio", "gong"));
  m.pide(1, "objetos", "deshacer");
  assert.equal(m.estado("disparadores", "uno")?.nombre, "mio", "another person's pile does not hold it");
  m.pide(1, "disparadores", "editarDisparador", editar("suyo", "din"));
  m.pide(0, "objetos", "deshacer");
  assert.equal(m.estado("disparadores", "uno")?.nombre, "suyo");
  assert.match(m.rechazos(0, "disparadores").join(" "), /otra persona cambió después el cable «uno»/);
  manda = false;
  m.pide(1, "objetos", "deshacer");
  assert.equal(m.estado("disparadores", "uno")?.nombre, "suyo", "without permission nothing is undone");
  manda = true;
  m.pide(1, "objetos", "deshacer");
  assert.equal(m.estado("disparadores", "uno")?.nombre, "mio", "the entry was kept");
});
