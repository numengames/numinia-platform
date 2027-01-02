// B02 — what the cable shows or hides (a thing from the builder, a person from the adventure) survives a server restart.
// A thing's `oculto` is part of the persisted `objetos` state; a person's last word from the cable is kept in the pnj store.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import type { Fichero } from "../features/misiones/formato.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { keeper } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const sign = signer("una-clave-de-prueba-larga");
const GUIA = { formato: "pnj@1", id: "guide", nombre: "Guide", posicion: { x: 5, z: 0 }, radio: 3, oculto: true, dialogo: { entradas: [{ nodo: "hola" }], nodos: { hola: { texto: "Hola.", opciones: [{ texto: "Adiós.", accion: { tipo: "despedir" } }] } } } };
const CABLE = [
  { id: "abre", nombre: "Abre", tipo: "boton", x: 0, z: 0, cooldown: 0, receptores: [{ accion: "muestra", objeto: "guide" }, { accion: "oculta", objeto: "Lamp" }] },
];

function mundo(storage: FileStorage) {
  const aventura = { misiones: [] as Fichero[], pnj: [{ fichero: "pnj/guide.json", texto: JSON.stringify(GUIA) }], cosas: [] as Fichero[] };
  const cable = leerDisparadores({ disparadores: CABLE });
  const features = [...crearMisiones({ aventura }), crearObjetos(), crearDisparadores({ disparadores: cable.disparadores })];
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features, identitySign: sign, storage, puede: (_w, accion) => accion === "construir" });
  const t = inst.join(0), d = clienteDisparadores(), o = clienteObjetos();
  const s = new ClientSession(t, { identity: keeper(), features: [...d.parts, o.part], view: { label() {}, bounce() {}, place() {}, tag() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  const lampara = () => { for (const [, v] of s.features.stateOf("objetos")) if (v.nombre === "Lamp") return v; return null; };
  const guia = () => s.features.stateOf("pnj").get("guide");
  return { inst, s, d, o, pump, lampara, guia, place: (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); } };
}

test("what the cable showed or hid is still so after a restart (a thing and a person)", async () => {
  const dir = carpeta("mision-senal-persist-");
  const st1 = new FileStorage(dir);
  const A = mundo(st1);
  A.pump(3);
  assert.ok(A.o.constructor.colocar("bloque").ok); A.pump(2);
  A.s.features.send("objetos", "nombrar", { id: A.o.constructor.estado.seleccionado!, nombre: "Lamp", decorado: false }); A.pump(2);
  assert.equal(A.lampara()?.oculto, false); assert.equal(A.guia()?.oculto, true, "the file starts it hidden");
  A.place(0, 0); A.pump(2);
  assert.ok(A.d.disparadores.pulsar("abre").ok); A.pump(3);
  assert.equal(A.lampara()?.oculto, true); assert.equal(A.guia()?.oculto, false);
  await st1.flush();
  // a restart: same folder, new process
  const B = mundo(new FileStorage(dir));
  B.pump(3);
  assert.equal(B.lampara()?.oculto, true, "the thing the cable hid is still hidden");
  assert.equal(B.guia()?.oculto, false, "the person the cable showed is still shown (the file says hidden)");
});
