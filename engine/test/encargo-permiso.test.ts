// A07-M11C — an inhabitant AI building on someone's request never may more than that person, in ANY piece: cables, switches, the world's
// functions, nature, the base space. The limit lives in one place (ServerApi.limitar) and only takes permission away. Headless, 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as pausa } from "node:timers/promises";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { razon } from "../packages/agent/src/recibo.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { crearDisparadores } from "../features/disparadores/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { ENCARGO_TICKS } from "../features/objetos/feature.ts";
import { crearTrepar } from "../features/trepar/server.ts";
import { crearFunciones } from "../features/funciones/server.ts";
import { crearNaturaleza } from "../features/naturaleza/server.ts";
import { crearEspacioBase } from "../features/espaciobase/server.ts";

const guests = signer("una-clave-de-invitados-larga"), agents = signer("otra-clave-de-agentes-larga");
const NOW = Date.parse("2026-12-08T12:00:00Z");
const rolesFalso = serverPart(defineFeature({ id: "roles", version: 1, describe: "test stand-in for the roles feature's event «ia»",
  events: { ia: { describe: "an AI is here", fields: { quien: { kind: "int", min: 0, max: 65535 }, escalon: { kind: "int", min: 0, max: 4, default: 0 } }, announce: "silent" } } }),
(api: ServerApi) => { api.onIdentify((e, w) => { if (w.id.startsWith("ia-")) api.emit("ia", { quien: e, escalon: 4 }, "server"); }); });
const receptores = JSON.stringify([{ accion: "suena", sonido: "din" }]);
const cable = (id: string) => ({ disparador: id, nombre: id, tipo: "boton", x: 2, y: 0, z: 0, radio: 2, frase: "E: pulsar", senal: "", cooldown: 0, unSoloUso: false, invisible: false, receptores });
const CADUCADO = /Ese encargo ya terminó/, AUSENTE = /No te encuentro cerca/, SIN_CONSTRUIR = /Tú no puedes construir/, SIN_PERMISO = /Tú no tienes permiso para eso/;

function mundo() {
  const no = new Set<string>(); // «<person id> <permission>» taken away
  const funciones = crearFunciones(); funciones.enlace.conectar({ normas: null, presentes: ["dardos"] });
  let responde = Promise.withResolvers<void>(); responde.resolve();
  const pensar = async () => { await responde.promise; return { tipo: "boton", nombre: "Timbre", receptores: [{ accion: "suena", sonido: "din" }], cooldown: 0 }; };
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, log: () => {}, identitySign: guests, now: () => NOW,
    features: [crearObjetos(), crearDisparadores({ disparadores: [], decir: { pensar, sonidos: ["din"], porPersonaMinuto: 100 } }), crearTrepar(), funciones, crearNaturaleza(), crearEspacioBase(), rolesFalso],
    agentes: { sign: agents, nombre: (id) => id }, puede: (w, accion) => !no.has(`${w?.id} ${accion}`) });
  const pumps = new Set<() => void>(), oidos = new Map<object, { motivos: string[]; propuesta: string }>();
  const oir = (s: ClientSession) => { const o = { motivos: [] as string[], propuesta: "" }; oidos.set(s, o); s.features.tap((_f, e, m) => { if (/rechazado/i.test(e)) o.motivos.push(String(m.motivo)); if (e === "cablePropuesto") o.propuesta = String(m.propuesta); }); };
  const persona = () => {
    const t = inst.join(0); let k: string | null = null;
    const s = new ClientSession(t, { identity: { load: () => k, save: (x) => { k = x; } } }), paso = () => { t.flush(); s.tick(0, 0); };
    oir(s); pumps.add(paso);
    return { s, salir: () => { pumps.delete(paso); inst.disconnect(s.entity); } };
  };
  const pump = (n = 24) => { for (let i = 0; i < n; i++) { for (const p of pumps) p(); inst.tick(); } };
  const cerca = (e: number, x = 0) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(0); };
  const ana = persona();
  const lt = inst.join(0), lia = new Cuerpo(lt, emitirAgente(agents, "lia", today(NOW)));
  oir(lia.s); pumps.add(() => { lt.flush(); lia.paso(); });
  pump(); cerca(ana.s.entity); cerca(lia.entidad); pump();
  /** Send it and say why the server refused it ("" = it did not). */
  const pide = async (s: ClientSession, pieza: string, verbo: string, m: Record<string, unknown> = {}) => {
    const o = oidos.get(s)!, antes = o.motivos.length, r = s.features.send(pieza, verbo, m as never);
    assert.equal(r.ok, true, `${pieza}.${verbo}: ${JSON.stringify(r)}`);
    for (let i = 0; i < 4; i++) { pump(6); await pausa(); }
    return o.motivos.slice(antes).join(" | ");
  };
  const encargar = async () => assert.equal(await pide(lia.s, "objetos", "encargo", { por: ana.s.entity, tope: 5 }), "", "the request opened");
  const foto = () => JSON.stringify(["disparadores", "trepar", "funciones", "naturaleza", "espacio-base"].map((f) => [...lia.s.features.stateOf(f)]));
  const proponer = async (s: ClientSession) => { assert.equal(await pide(s, "disparadores", "decirCable", { texto: "un timbre", idioma: "es" }), ""); return oidos.get(s)!.propuesta; };
  return { inst, ana, lia, no, pump, cerca, persona, pide, encargar, foto, proponer, oidos, retener: () => { responde = Promise.withResolvers<void>(); return responde.resolve; } };
}
type Mundo = ReturnType<typeof mundo>;

/** Every verb of the mission, on a world that already has the cable «uno» and a waiting proposal. */
const verbos = (propuesta: string): [string, string, Record<string, unknown>][] => [
  ["disparadores", "crearDisparador", cable("dos")],
  ["disparadores", "editarReceptores", { disparador: "uno", receptores: JSON.stringify([{ accion: "suena", sonido: "don" }]) }],
  ["disparadores", "editarDisparador", { ...cable("uno"), nombre: "otro" }],
  ["disparadores", "activar", { disparador: "uno", si: false }],
  ["disparadores", "bloquear", { disparador: "uno", si: true }],
  ["disparadores", "borrarDisparador", { disparador: "uno" }],
  ["disparadores", "confirmarCable", { propuesta }],
  ["disparadores", "decirCable", { texto: "otro timbre", idioma: "es" }],
  ["funciones", "poner", { funcion: "dardos", activa: false }],
  ["naturaleza", "encender", { activa: true }],
  ["naturaleza", "encender", { activa: false }],
  ["espacio-base", "encender", { activa: true }],
  ["espacio-base", "encender", { activa: false }],
  ["espacio-base", "semilla", { semilla: 77 }],
  ["espacio-base", "restaurar", {}],
];
const EN = [[CADUCADO, /request is over/], [AUSENTE, /can't find you nearby/], [SIN_CONSTRUIR, /you cannot build/], [SIN_PERMISO, /you are not allowed to do that/]] as const;
const INTERRUPTOR: [string, string, Record<string, unknown>][] = [["trepar", "encender", { activa: true }], ["trepar", "encender", { activa: false }]];
async function todoNegado(m: Mundo, lista: [string, string, Record<string, unknown>][], motivo: RegExp, quitar: readonly string[] = []) {
  const antes = m.foto();
  for (const [pieza, verbo, campos] of lista) {
    if (quitar.length) { m.no.clear(); await m.encargar(); for (const p of quitar) m.no.add(p); } // a request lasts 10 s: renew it
    const dicho = await m.pide(m.lia.s, pieza, verbo, campos);
    assert.match(dicho, motivo, `${pieza}.${verbo}`);
    for (const [es, en] of EN) if (es === motivo) assert.match(razon(dicho, "en"), en, "the receipt in English tells it too");
    assert.equal(m.foto(), antes, `${pieza}.${verbo} changed nothing`);
  }
}
async function conCable() {
  const m = mundo(); await m.encargar();
  assert.equal(await m.pide(m.lia.s, "disparadores", "crearDisparador", cable("uno")), "");
  return { m, lista: verbos(await m.proponer(m.lia.s)) };
}

test("A07-M11C 1: with the request open and both allowed, the AI does it; if the person may not, every verb is refused and says so", async () => {
  const { m, lista } = await conCable(), persona = m.ana.s.who!.id;
  await todoNegado(m, lista, SIN_CONSTRUIR, [`${persona} construir`]);
  await todoNegado(m, INTERRUPTOR, SIN_PERMISO, [`${persona} dirigir`, `${persona} mandar`]);
  m.no.clear(); await m.encargar();
  const antes = m.foto();
  assert.equal(await m.pide(m.lia.s, "disparadores", "confirmarCable", { propuesta: lista.find((v) => v[1] === "confirmarCable")![2].propuesta }), "");
  assert.notEqual(m.foto(), antes, "both allowed: the cable is there");
});

test("A07-M11C 2: an expired request refuses every verb until it is expressly closed; then the AI is itself again", async () => {
  const { m, lista } = await conCable();
  m.pump(ENCARGO_TICKS + 5);
  await todoNegado(m, [...lista, ...INTERRUPTOR], CADUCADO);
  assert.equal(await m.pide(m.lia.s, "objetos", "encargo", { por: -1 }), "");
  assert.equal(await m.pide(m.lia.s, "disparadores", "borrarDisparador", { disparador: "uno" }), "");
  assert.equal(m.lia.s.features.stateOf("disparadores").has("uno"), false);
});

test("A07-M11C 3: the person far away, gone, or replaced by somebody else in the same seat refuses every verb", async () => {
  const { m, lista } = await conCable(), todo = [...lista, ...INTERRUPTOR], plaza = m.ana.s.entity;
  m.cerca(plaza, 90); m.pump(4);
  assert.ok(m.inst.sim.tf.cols.x[plaza]! > fx(60), "90 m away");
  await todoNegado(m, todo.slice(0, 2), AUSENTE);
  m.cerca(plaza); m.pump(4);
  m.ana.salir(); m.pump(80); // 80: past the rate limit of the verbs already sent
  await todoNegado(m, todo, AUSENTE);
  let nueva = m.persona(); m.pump();
  for (let i = 0; i < 20 && nueva.s.entity !== plaza; i++) { nueva = m.persona(); m.pump(); }
  assert.equal(nueva.s.entity, plaza, "the same seat"); m.cerca(plaza); m.pump(80);
  await todoNegado(m, todo, AUSENTE);
});

test("A07-M11C 4: the request gives the AI nothing it lacks, and an AI without one, or a person, is as before", async () => {
  const { m, lista } = await conCable(), persona = m.ana.s.who!.id;
  const tres = ["construir", "dirigir", "mandar"];
  await todoNegado(m, [...lista, ...INTERRUPTOR], /./, tres.map((p) => `ia-lia ${p}`));
  assert.doesNotMatch(m.oidos.get(m.lia.s)!.motivos.at(-1)!, SIN_PERMISO, "it is the AI that may not, not the person");
  m.no.clear();
  for (const p of tres) m.no.add(`${persona} ${p}`);
  assert.equal(await m.pide(m.lia.s, "objetos", "encargo", { por: -1 }), "");
  assert.equal(await m.pide(m.lia.s, "disparadores", "crearDisparador", cable("suyo")), "", "no request: its own permission, as always");
  assert.match(await m.pide(m.ana.s, "disparadores", "crearDisparador", cable("tres")), /./);
  assert.doesNotMatch(m.oidos.get(m.ana.s)!.motivos.at(-1)!, SIN_CONSTRUIR, "a person hears the piece's own words");
  m.no.clear();
  assert.equal(await m.pide(m.ana.s, "disparadores", "crearDisparador", cable("tres")), "");
});

test("A07-M11C 7: with the owner's setting about AIs off, a request does not let the AI switch the base space or nature on", async () => {
  const m = mundo(); await m.encargar();
  m.no.add("ia-lia construir-ajeno");
  const antes = m.foto();
  for (const [pieza, verbo, campos] of [["naturaleza", "encender", { activa: true }], ["espacio-base", "encender", { activa: true }], ["espacio-base", "restaurar", {}]] as const) {
    assert.match(await m.pide(m.lia.s, pieza, verbo, campos), /una IA necesita permiso del dueño del mundo \(\/ia-ajeno sí\)/, `${pieza}.${verbo}`);
    assert.equal(m.foto(), antes, `${pieza}.${verbo} changed nothing`);
  }
});

test("A07-M11C 5: a sentence still being thought about when the request ends proposes nothing", async () => {
  const { m } = await conCable(), soltar = m.retener(), antes = m.oidos.get(m.lia.s)!.propuesta;
  assert.equal(await m.pide(m.lia.s, "disparadores", "decirCable", { texto: "otro", idioma: "es" }), "");
  m.pump(ENCARGO_TICKS + 5); soltar();
  for (let i = 0; i < 4; i++) { await pausa(); m.pump(6); }
  assert.equal(m.oidos.get(m.lia.s)!.propuesta, antes);
});

test("A07-M11C 6: a limit only takes away, and one that throws refuses", async () => {
  let limite: () => string | null = () => null; const visto: boolean[] = [];
  const pieza = serverPart(defineFeature({ id: "limite", version: 1, describe: "asks", intents: { mira: { describe: "ask", spoken: "mirar", fields: {}, rate: { perSecond: 20, burst: 20 } } } }), (api: ServerApi) => {
    api.limitar(() => limite()); api.on("mira", (e) => { visto.push(api.puede(e, "si"), api.puede(e, "no")); });
  });
  const inst = new Instance({ seed: 1, capacity: 2, k: 5, snapshotEvery: 2, log: () => {}, features: [pieza], puede: (_w, a) => a === "si" });
  const t = inst.join(0), s = new ClientSession(t, {});
  const mira = () => { visto.length = 0; for (let i = 0; i < 6; i++) { if (i === 3) assert.equal(s.features.send("limite", "mira", {}).ok, true); t.flush(); s.tick(0, 0); inst.tick(); } return [...visto]; };
  assert.deepEqual(mira(), [true, false], "null never gives");
  limite = () => "no"; assert.deepEqual(mira(), [false, false]);
  limite = () => { throw new Error("x"); }; assert.deepEqual(mira(), [false, false]);
});
