// Cable: a wait before each action of a rule («1 explota; espera 2 s; 2 avanza la misión»). The SERVER counts the wait
// in ticks (never the page, never the simulation or the fingerprint); `espera` is an optional trailing field of a
// receiver in disparadores.json, 0–60 s, and the first action never waits (nothing comes before it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { ESPERA_PASO_MAX_S, TICK_HZ } from "../features/disparadores/feature.ts";
import { crearDisparadores, leerDisparador, leerDisparadores, leerReceptor, serializarDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { fraseDeCadena } from "../features/disparadores/cable-cadena.ts";
import { huecosDeCable } from "../features/disparadores/cable-huecos.ts";
import { FRASES } from "../features/disparadores/cable-frase.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const cable = (receptores: unknown[], extra: Record<string, unknown> = {}) => ({ id: "cadena", nombre: "Cadena", tipo: "boton", x: 0, z: 0, frase: "E: pulsar", receptores, ...extra });
const CADENA = [{ accion: "oculta", objeto: "Farola" }, { accion: "muestra", objeto: "Farola", espera: 2 }];

function mundo(lista: unknown[]) {
  const leido = leerDisparadores({ disparadores: lista });
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearObjetos(), crearDisparadores({ disparadores: leido.disparadores })], log: () => {}, identitySign: sign, puede: () => true });
  const t = inst.join(0), d = clienteDisparadores(), o = clienteObjetos();
  const s = new ClientSession(t, { identity: keeper(), features: [...d.parts, o.part], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const pump = (ticks = 1) => { for (let i = 0; i < ticks; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(3);
  inst.sim.tf.cols.x[s.entity] = fx(0.5); inst.sim.tf.cols.z[s.entity] = fx(0.5); pump(2);
  assert.ok(o.constructor.colocar("bloque").ok); pump(2);
  const id = o.constructor.estado.seleccionado!;
  s.features.send("objetos", "nombrar", { id, nombre: "Farola", decorado: false }); pump(2);
  const oculta = (): boolean | undefined => { for (const [, v] of s.features.stateOf("objetos")) if (v.nombre === "Farola") return v.oculto as boolean | undefined; return undefined; };
  return { pump, oculta, d: d.disparadores, s, leido };
}

test("espera: the reader keeps a whole-second wait of 0–60 s on a receiver and the file round-trips it", () => {
  assert.equal(ESPERA_PASO_MAX_S, 60);
  assert.deepEqual(leerReceptor({ accion: "suena", sonido: "din", espera: 2 }), { accion: "suena", sonido: "din", espera: 2 });
  assert.deepEqual(leerReceptor({ accion: "suena", sonido: "din", espera: 0 }), { accion: "suena", sonido: "din" }, "0 = no wait: the field is not kept");
  assert.deepEqual(leerReceptor({ accion: "suena", sonido: "din" }), { accion: "suena", sonido: "din" }, "old files read exactly as before");
  assert.deepEqual(leerReceptor({ accion: "suena", sonido: "din", espera: 60 }), { accion: "suena", sonido: "din", espera: 60 });
  for (const mala of [61, -1, 1.5, "2", Number.NaN]) assert.equal(typeof leerReceptor({ accion: "suena", sonido: "din", espera: mala }), "string", `espera ${String(mala)} is refused with a reason`);
  assert.deepEqual(leerReceptor({ accion: "suena", sonido: "din", espera: null }), { accion: "suena", sonido: "din" }, "null = absent");
  const d = leerDisparador(cable(CADENA));
  assert.equal(typeof d, "object");
  const vuelta = serializarDisparadores([d as never]).disparadores[0] as { receptores: unknown[] };
  assert.deepEqual(vuelta.receptores, CADENA);
  const otra = leerDisparador(vuelta);
  assert.deepEqual((otra as { receptores: unknown[] }).receptores, CADENA);
});

test("espera: the first action never waits, so the reader drops a wait written there", () => {
  const d = leerDisparador(cable([{ accion: "oculta", objeto: "Farola", espera: 5 }, { accion: "muestra", objeto: "Farola" }])) as { receptores: { espera?: number }[] };
  assert.equal(d.receptores[0]!.espera, undefined);
});

test("espera: the server runs the first action at once and the second only when its wait has passed", () => {
  const w = mundo([cable(CADENA)]);
  assert.equal(w.oculta(), false);
  assert.ok(w.s.features.use("disparadores", "cadena").ok); w.pump(3);
  assert.equal(w.oculta(), true, "step 1 ran at once");
  w.pump(TICK_HZ);        // about 1 s later
  assert.equal(w.oculta(), true, "step 2 is still waiting after 1 s");
  w.pump(TICK_HZ - 6);    // still short of 2 s (the press was 3 ticks ago)
  assert.equal(w.oculta(), true, "and after almost 2 s");
  w.pump(8);
  assert.equal(w.oculta(), false, "after 2 s step 2 has run");
});

test("espera: no wait written means every action at once, as before", () => {
  const w = mundo([cable([{ accion: "oculta", objeto: "Farola" }, { accion: "muestra", objeto: "Farola" }])]);
  assert.ok(w.s.features.use("disparadores", "cadena").ok); w.pump(3);
  assert.equal(w.oculta(), false, "both ran in the same tick, the second last");
});

test("espera: waits add up along the chain (each one counts from the step before)", () => {
  const w = mundo([cable([{ accion: "oculta", objeto: "Farola" }, { accion: "muestra", objeto: "Farola", espera: 1 }, { accion: "oculta", objeto: "Farola", espera: 1 }])]);
  assert.ok(w.s.features.use("disparadores", "cadena").ok); w.pump(3);
  assert.equal(w.oculta(), true);
  w.pump(TICK_HZ + 2);
  assert.equal(w.oculta(), false, "step 2 at about 1 s");
  w.pump(TICK_HZ);
  assert.equal(w.oculta(), true, "step 3 at about 2 s");
});

test("espera: the editor sentence and the spoken sentence both say the wait", () => {
  const d = leerDisparador(cable(CADENA)) as never;
  assert.match(fraseDeCadena(d, "es"), /1, .*; espera 2 s; 2, /);
  assert.match(fraseDeCadena(d, "en"), /wait 2 s/);
  const c = huecosDeCable({ ...(d as object), receptores: CADENA }, "es");
  const huecos = c.acciones.map((p) => p.filter((x) => "hueco" in x && x.hueco === "esperaAntes"));
  assert.equal(huecos[0]!.length, 0, "no wait slot on step 1");
  assert.equal(huecos[1]!.length, 1, "a wait slot on step 2");
  const h = huecos[1]![0]!;
  assert.ok("hueco" in h && h.control === "select" && h.valor === "2" && h.receptor === 1);
  assert.ok("opciones" in h && h.opciones!.some((o) => o.valor === "0") && h.opciones!.every((o) => Number(o.valor) <= 60));
  assert.ok(FRASES.es["etiqueta.esperaAntes"] && FRASES.en["etiqueta.esperaAntes"]);
});
