// B02 — a quest sends named signals to the cable: on accept (`senal_inicio`), on a step done (`paso.senal`) and on
// completion (`senal_final`); the signal carries who (`quien`) so a receiver acts on that person. Headless.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { crearDisparadores, leerDisparadores, SENAL_PROFUNDIDAD } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { leerMision } from "../features/misiones/formato.ts";
import { crearSuelo } from "../features/suelo/server.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const eventos = (s: ClientSession, f: string, ev: string) => s.features.log.filter((l) => l.feature === f && l.event === ev);

const MIS = {
  formato: "mision@1", id: "m1", titulo: "Prueba", descripcion: "d", textos: { aceptada: "Vamos", completada: "Fin" },
  senal_inicio: "m1-inicio", senal_final: "m1-fin",
  pasos: [
    { id: "p0", tipo: "llega_a", texto: "Paso 1", x: 0, z: 0, lugar: "aquí", senal: "m1-uno" },
    { id: "p1", tipo: "llega_a", texto: "Paso 2", x: 0, z: 0, lugar: "aquí", senal: "m1-dos" },
    { id: "p2", tipo: "llega_a", texto: "Paso 3", x: 0, z: 0, lugar: "aquí" },
  ],
};
const senal = (id: string, evento: string, receptores: unknown[] = [{ accion: "muestra", objeto: "Farola" }]) => ({ id, nombre: id, tipo: "senal", senal: evento, receptores });
const CABLE = [
  { id: "arranque", nombre: "Arranque", tipo: "boton", x: 0, z: 0, receptores: [{ accion: "da_paso", mision: "m1", paso: 1 }] },
  senal("s-inicio", "m1-inicio", [{ accion: "teletransporta", x: 30, y: 0, z: 5 }]),
  senal("s-uno", "m1-uno"), senal("s-dos", "m1-dos"), senal("s-fin", "m1-fin"),
  senal("s-huerfana", "nadie-la-manda"),
];

function mundo(mision: unknown, cable: unknown[], extra: { fuentes?: { feature: string; evento: string; campo: string }[]; piezas?: ReturnType<typeof serverPart>[] } = {}) {
  const log: string[] = [];
  const m = leerMision(mision);
  assert.ok(m.ok, JSON.stringify(m));
  const leido = leerDisparadores({ disparadores: cable });
  assert.deepEqual(leido.problemas, []);
  const inst = new Instance({
    seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: (l) => log.push(l), identitySign: sign,
    features: [chatServer, ...crearMisiones({ aventura: { misiones: [{ fichero: "m1.json", texto: JSON.stringify(mision) }], pnj: [], cosas: [] } }), crearSuelo({ minimo: -500 }), crearDisparadores({ disparadores: leido.disparadores, fuentes: extra.fuentes }), ...(extra.piezas ?? [])],
  });
  const t = inst.join(0), d = clienteDisparadores();
  const s = new ClientSession(t, { identity: keeper(), features: [...d.parts], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  const place = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); };
  const usos = (id: string) => d.disparadores.lista().find((x) => x.id === id)!.usos;
  pump(3);
  return { inst, s, d, pump, place, usos, log };
}

test("mision@1: signal names are validated with a path and a way to fix them; a quest without them reads as before", () => {
  const mal = leerMision({ ...MIS, senal_final: "Mayúsculas!", pasos: [{ ...MIS.pasos[0], senal: 7 }, MIS.pasos[1]] });
  assert.equal(mal.ok, false);
  if (!mal.ok) {
    const rutas = mal.issues.map((i) => i.path);
    assert.ok(rutas.includes("senal_final") && rutas.includes("pasos[0].senal"), rutas.join(","));
    assert.match(mal.issues[0]!.message, /minúsculas/);
  }
  const bien = leerMision(MIS);
  assert.ok(bien.ok && bien.value.senalInicio === "m1-inicio" && bien.value.senalFinal === "m1-fin" && bien.value.pasos[0]!.senal === "m1-uno");
  const { senal_inicio: _a, senal_final: _b, ...sin } = MIS;
  const plano = leerMision({ ...sin, pasos: MIS.pasos.map(({ senal: _s, ...p }) => p) });
  assert.ok(plano.ok && plano.value.senalInicio === undefined && plano.value.senalFinal === undefined && plano.value.pasos.every((p) => p.senal === undefined));
});

test("accept, a step and completion each fire their signal once; quien reaches the receiver; unrelated signals stay quiet", () => {
  const { s, d, pump, place, usos } = mundo(MIS, CABLE);
  place(0, 0); pump(2);
  assert.ok(d.disparadores.pulsar("arranque").ok); pump(3);
  // accepted (inicio) and step 0 jumped over by da_paso (uno): the cable heard both, once
  assert.equal(usos("s-inicio"), 1, "senal_inicio on accept");
  assert.equal(usos("s-uno"), 1, "paso.senal when that step is done");
  assert.equal(usos("s-dos"), 0);
  // quien: the receiver `teletransporta` acted on the person who accepted
  assert.equal(eventos(s, "disparadores", "teletransportado").length, 1, "the receiver moved the person the signal named");
  // now walk to the last two steps: dos, then the final
  place(0, 0); pump(20);
  assert.equal(usos("s-dos"), 1);
  assert.equal(usos("s-fin"), 1, "senal_final on completion");
  assert.equal(eventos(s, "misiones", "completada").length, 1);
  assert.equal(usos("s-inicio"), 1); assert.equal(usos("s-uno"), 1, "nothing fired twice");
  assert.equal(usos("s-huerfana"), 0, "a signal nobody sends stays quiet");
});

test("a quest with no signals sends nothing, and a world without the cable only logs a warning", () => {
  const { senal_inicio: _a, senal_final: _b, ...sin } = MIS;
  const plano = { ...sin, pasos: MIS.pasos.map(({ senal: _s, ...p }) => p) };
  const { d, pump, place, usos } = mundo(plano, CABLE);
  place(0, 0); pump(2);
  assert.ok(d.disparadores.pulsar("arranque").ok); pump(6);
  assert.equal(CABLE.filter((c) => c.tipo === "senal").map((c) => usos(c.id)).reduce((a, b) => a + b, 0), 0);
  // no cable loaded at all: the quest still runs
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, identitySign: sign, features: [chatServer, ...crearMisiones({ aventura: { misiones: [{ fichero: "m1.json", texto: JSON.stringify(MIS) }], pnj: [], cosas: [] } }), crearSuelo({ minimo: -500 })] });
  const t = inst.join(0);
  assert.doesNotThrow(() => { for (let i = 0; i < 5; i++) { t.flush(); inst.tick(); t.flush(); } });
});

test("loop guard: signals that fire signals stop at SENAL_PROFUNDIDAD and the log says why", () => {
  // a test piece that answers every cable signal with another signal, forever
  const eco = defineFeature({
    id: "eco", version: 1, level: "base", describe: "Test piece: answers every cable signal with a signal of its own.",
    events: { rebota: { describe: "Server-only: the echo.", fields: { evento: { kind: "text", maxBytes: 32 } }, announce: "silent" } },
  });
  const pieza = serverPart(eco, (api) => { api.listen("disparadores", "senal", () => { api.emit("rebota", { evento: "bucle" }, "server"); return true; }); });
  const bucle = [{ id: "arranque", nombre: "Arranque", tipo: "boton", x: 0, z: 0, receptores: [{ accion: "muestra", objeto: "Farola" }] }, { ...senal("rebote", "bucle"), cooldown: 0 }];
  const { d, pump, place, usos, log } = mundo(MIS, bucle, { fuentes: [{ feature: "eco", evento: "rebota", campo: "evento" }], piezas: [pieza] });
  place(0, 0); pump(2);
  assert.ok(d.disparadores.pulsar("arranque").ok); pump(3);
  // the button's own `senal` event starts the echo; each echo fires the trigger, which is itself heard again
  // it stops: either our own cap (SENAL_PROFUNDIDAD signals deep) or the plug's cap on chained events cuts it first (each hop here is two events deep)
  assert.ok(usos("rebote") >= 2 && usos("rebote") <= SENAL_PROFUNDIDAD, `fired ${usos("rebote")} times`);
  assert.match(log.join("\n"), /descartada|eventos encadenados/, "and the log says why");
});
