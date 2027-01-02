// MIS1: the steps of the QA adventure tick themselves when the server SEES the tester do them; the tester's verdict stays apart from that
// mark; when every step is done the adventure is complete (the quest book's `hechas`); each mark says who, on which device, and when.
// Headless: an in-memory world, pages pumped by ticks, the real impulso / chat / avatar / misiones features.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { BTN_JUMP, BTN_RUN } from "../packages/sim/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { aventuraQA, AUTO_QA, CLAVES_QA, MISIONES_QA, pasosDeMision } from "../packages/server/src/qa-aventura.ts";
import { crearQaAuto, puertaDeMisiones, AUTO_DETECTORES, AUTO_ADICIONALES } from "../packages/server/src/qa-auto.ts";
import { MAX_AUTO_PER_SESSION, Sesiones } from "../packages/server/src/sesiones.ts";
import { listaDePruebas } from "../packages/server/src/qa-lista.ts";
import type { FeatureStorage, Saved, StorageOp } from "../packages/feature/src/index.ts";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { crearImpulso } from "../features/impulso/server.ts";
import { crearCogibles } from "../features/cogibles/server.ts";
import chat from "../features/chat/server.ts";
import avatar from "../features/avatar/server.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";

/** What the server's datos/ keeps, in memory: a restart = a new instance over the same object. */
class MemoryStorage implements FeatureStorage {
  private readonly d = new Map<string, Saved>();
  load(f: string): Saved | null { return this.d.get(f) ?? null; }
  record(f: string, version: number, op: StorageOp): void {
    const x = this.d.get(f) ?? { version, state: [], store: [] };
    if (op.op === "k") x.store = [...x.store.filter(([k]) => k !== op.key), [op.key, op.value]];
    if (op.op === "kd") x.store = x.store.filter(([k]) => k !== op.key);
    this.d.set(f, x);
  }
}
const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
const AHORA = Date.parse("2026-12-09T17:00:00Z");

// the teletransporte feature is not needed to test what listens to it: a stand-in with the same id and the one event the detector hears
const viaje = defineFeature({ id: "teletransporte", version: 1, level: "base", describe: "Stand-in for the test.", intents: { ir: { describe: "Travel.", spoken: "viajar", fields: {} } }, events: { llega: { describe: "Someone arrived.", fields: { quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" } } });
const viajeServer = serverPart(viaje, (api) => { api.on("ir", (e) => { api.emit("llega", { quien: e }, "server"); }); });

// the same for the fight: a stand-in with the id and the two events the detector hears (the hitter is `de`)
const pelea = defineFeature({ id: "lucha", version: 1, level: "base", describe: "Stand-in for the test.", intents: { pega: { describe: "Hit.", spoken: "pegar", fields: {} }, habil: { describe: "Ability.", spoken: "habilidad", fields: {} } }, events: {
  golpe: { describe: "Someone hit a creature.", fields: { de: { kind: "int", min: 0, max: 65535 } }, announce: "silent" },
  habilidad: { describe: "Someone used an ability.", fields: { de: { kind: "int", min: 0, max: 65535 } }, announce: "silent" } } });
const peleaServer = serverPart(pelea, (api) => { api.on("pega", (e) => { api.emit("golpe", { de: e }, "server"); }); api.on("habil", (e) => { api.emit("habilidad", { de: e }, "server"); }); });

// and for the blast and the jump pad: the explosion tells a point (the stand-in blows one right here or 100 m away), the pad says who it launched
const XZ = { kind: "int", min: -100000, max: 100000 } as const;
const boom = defineFeature({ id: "explosion", version: 1, level: "base", describe: "Stand-in for the test.", intents: { cerca: { describe: "Blow up here.", spoken: "cerca", fields: {} }, lejos: { describe: "Blow up far away.", spoken: "lejos", fields: {} } }, events: { explota: { describe: "A blast.", fields: { x: XZ, z: XZ }, announce: "silent" } } });
const boomServer = serverPart(boom, (api) => {
  api.on("cerca", (e) => { const p = api.position(e)!; api.emit("explota", { x: Math.round(p.x), z: Math.round(p.z) }, "server"); });
  api.on("lejos", (e) => { const p = api.position(e)!; api.emit("explota", { x: Math.round(p.x) + 100, z: Math.round(p.z) }, "server"); });
});
const pad = defineFeature({ id: "trampolin", version: 1, level: "base", describe: "Stand-in for the test.", intents: { pisa: { describe: "Step on a pad.", spoken: "pisar", fields: {} } }, events: { lanza: { describe: "Someone was thrown.", fields: { quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" } } });
const padServer = serverPart(pad, (api) => { api.on("pisa", (e) => { api.emit("lanza", { quien: e }, "server"); }); });

// the look and the speaker: the wardrobe tells the server who put a look on (`viste`); a speaker is shared state (where, how far it carries, whether it plays)
const ropero = defineFeature({ id: "aspecto", version: 1, level: "base", describe: "Stand-in for the test.", intents: { viste: { describe: "Put a look on.", spoken: "vestirse", fields: {} } }, events: { viste: { describe: "Someone put a look on.", fields: { quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" } } });
const roperoServer = serverPart(ropero, (api) => { api.on("viste", (e) => { api.emit("viste", { quien: e }, "server"); }); });
const COORD = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const altavoz = defineFeature({ id: "musica", version: 1, level: "base", describe: "Stand-in for the test.", state: { describe: "A speaker.", fields: { x: COORD, z: COORD, radio: { kind: "fixed", min: 1, max: 200, step: 0.5, default: 30 }, sonando: { kind: "bool", default: false }, ambiente: { kind: "bool", default: false } }, card: { role: "objeto", name: "Speaker", description: "Stand-in speaker", at: ["x", "z"] }, radius: 64 },
  intents: { cerca: { describe: "Play a speaker right here.", spoken: "poner cerca", fields: {} }, lejos: { describe: "Play a speaker 200 m away.", spoken: "poner lejos", fields: {} }, parado: { describe: "A paused speaker right here.", spoken: "poner parado", fields: {} } }, events: {} });
const altavozServer = serverPart(altavoz, (api) => {
  const poner = (e: number, dx: number, sonando: boolean) => { const p = api.position(e)!; api.state.set("a1", { x: Math.round(p.x) + dx, z: Math.round(p.z), radio: 10, sonando, ambiente: false }, { at: { x: Math.round(p.x) + dx, z: Math.round(p.z) } }); };
  api.on("cerca", (e) => { poner(e, 0, true); });
  api.on("lejos", (e) => { poner(e, 200, true); });
  api.on("parado", (e) => { poner(e, 0, false); });
});

// the things: a stand-in for the objetos feature with the one flag the detector reads on its shared state (`fijado`) and its server-only
// event `hizo` (who did what to which thing, and whether it moved, turned or scaled)
const TEXTO = { kind: "text", maxBytes: 16 } as const;
const SI = { kind: "bool", default: false } as const;
const cosas = defineFeature({ id: "objetos", version: 1, level: "base", describe: "Stand-in for the test.", state: { describe: "A thing.", fields: { x: COORD, z: COORD, fijado: SI }, card: { role: "objeto", name: "Thing", description: "Stand-in thing", at: ["x", "z"] }, radius: 64 },
  intents: { pon: { describe: "Put a thing where I stand.", spoken: "poner cosa", fields: { id: { ...TEXTO, describe: "test field" }, fijado: { ...SI, describe: "test field" } } }, haz: { describe: "Say what I did to a thing.", spoken: "hacer cosa", fields: { id: { ...TEXTO, describe: "test field" }, mueve: { ...SI, describe: "test field" }, gira: { ...SI, describe: "test field" }, escala: { ...SI, describe: "test field" } } } },
  events: { hizo: { describe: "Who did what to which thing.", fields: { quien: { kind: "int", min: 0, max: 65535 }, id: TEXTO, mueve: SI, gira: SI, escala: SI }, announce: "silent" } } });
const cosasServer = serverPart(cosas, (api) => {
  api.on("pon", (e, m) => { const p = api.position(e)!, x = Math.round(p.x), z = Math.round(p.z); api.state.set(String(m.id), { x, z, fijado: m.fijado === true }, { at: { x, z } }); });
  api.on("haz", (e, m) => { api.emit("hizo", { quien: e, id: String(m.id), mueve: m.mueve === true, gira: m.gira === true, escala: m.escala === true }, "server"); });
});

// PAL1: stand-ins for the capsules (a throw tells the thrower the capsule's id `cap-<entity>`; a fold says why), the fishing cast (who, at which site)
// and the downed state (who was felled): the detectors read only these events, never the real features
const QUIEN = { kind: "int", min: 0, max: 65535 } as const;
const IDT = { kind: "text", maxBytes: 16 } as const;
const capsulasStand = defineFeature({ id: "capsulas", version: 1, level: "base", describe: "Stand-in for the test.", intents: { lanza: { describe: "Throw.", spoken: "lanzar", fields: {} }, pliega: { describe: "Fold (motivo recoger).", spoken: "plegar", fields: { motivo: { ...IDT, describe: "test field" } } }, ajena: { describe: "Somebody else's capsule folds.", spoken: "plegar ajena", fields: {} } },
  events: { desplegada: { describe: "A capsule unfolded.", fields: { id: IDT }, announce: "silent" }, plegada: { describe: "A capsule folded.", fields: { id: IDT, motivo: IDT }, announce: "silent" } } });
const capsulasStandServer = serverPart(capsulasStand, (api) => {
  api.on("lanza", (e) => { api.emit("desplegada", { id: `cap-${e}` }, "server"); });
  api.on("pliega", (e, m) => { api.emit("plegada", { id: `cap-${e}`, motivo: String(m.motivo) }, "server"); });
  api.on("ajena", () => { api.emit("plegada", { id: "otra-cosa", motivo: "recoger" }, "server"); });
});
const pescaStand = defineFeature({ id: "pesca", version: 1, level: "base", describe: "Stand-in for the test.", intents: { lanza: { describe: "Cast.", spoken: "lanzar", fields: { sitio: { ...IDT, describe: "test field" } } } }, events: { lanzado: { describe: "A cast.", fields: { quien: QUIEN, sitio: IDT }, announce: "silent" } } });
const pescaStandServer = serverPart(pescaStand, (api) => { api.on("lanza", (e, m) => { api.emit("lanzado", { quien: e, sitio: String(m.sitio) }, "server"); }); });
const caidoStand = defineFeature({ id: "derribado", version: 1, level: "base", describe: "Stand-in for the test.", intents: { cae: { describe: "Fall.", spoken: "caer", fields: {} } }, events: { cae: { describe: "Somebody fell.", fields: { quien: QUIEN }, announce: "silent" } } });
const caidoStandServer = serverPart(caidoStand, (api) => { api.on("cae", (e) => { api.emit("cae", { quien: e }, "server"); }); });

/** The list a server would read from a world holding this adventure. */
const declaradas = (a: ReturnType<typeof aventuraQA>) => listaDePruebas((c) => (c === "misiones" ? a.misiones : c === "pnj" ? a.pnj : []));

function mundo(n = 1, o: { aparato?: (e: number) => { sesion?: string; clase?: string; aparato?: string } | null; anota?: (e: number, d: Record<string, unknown>) => void; llaves?: GuestKeeper[]; storage?: MemoryStorage } = {}) {
  const A = aventuraQA("en", { x: 10, z: -4 });
  const mis = crearMisiones({ aventura: { misiones: A.misiones, pnj: A.pnj, cosas: [] }, reloj: () => AHORA });
  const partes = [crearImpulso(), chat, avatar, viajeServer, peleaServer, boomServer, padServer, roperoServer, altavozServer, cosasServer, capsulasStandServer, pescaStandServer, caidoStandServer, ...mis];
  const qa = crearQaAuto({ idioma: "en", lista: declaradas(A), aparato: o.aparato, anota: o.anota, completar: puertaDeMisiones(partes) });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [...partes, qa.part], log: () => {}, identitySign: sign, storage: o.storage });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), cli = crearCliente(), eventos: [string, Record<string, unknown>][] = [];
    const s = new ClientSession(t, { features: cli.parts, identity: o.llaves?.[i] ?? keeper(), view: { label() {}, bounce() {}, place() {}, tag() {}, marcador() {} } });
    s.features.tap((f, e, m) => { if (f === "qa-auto") eventos.push([e, m]); });
    return { t, s, cli, eventos };
  });
  const pump = (ticks = 1, mx = 0, mz = 0, botones = 0) => { for (let k = 0; k < ticks; k++) { for (const g of gente) { g.s.tick(mx, mz, botones); g.t.flush(); } inst.tick(); for (const g of gente) g.t.flush(); } };
  pump(4);
  const ficha = (i = 0) => qa.ficha(`g:${inst.who(gente[i].s.entity)!.id}`);
  return { inst, gente, pump, qa, ficha, e: (i = 0) => gente[i].s.entity };
}

test("the detectors and the checklist agree: every `auto` step has a detector, and only those", () => {
  assert.deepEqual([...new Set([...AUTO_QA, ...AUTO_ADICIONALES])].sort(), [...AUTO_DETECTORES].sort());
  for (const c of AUTO_QA) assert.ok(CLAVES_QA.includes(c));
  assert.ok(AUTO_QA.includes("impulso") && CLAVES_QA.includes("impulso"), "the dash has its step, and it is seen by the dash feature's own event");
  for (const manual of ["escaleras", "rampas", "bloques", "parkour", "mapa", "libro"]) assert.ok(!AUTO_QA.includes(manual), `${manual}: nothing the server can see for sure, only the verdict`);
});

test("walking is seen after a few metres, running after a few seconds held: a walk alone is not a run", () => {
  const w = mundo();
  w.pump(40, 127, 0);
  assert.equal(w.ficha()?.pasos.andar, undefined, "not yet: 2 m");
  w.pump(60, 127, 0);
  const p = w.ficha()!.pasos;
  assert.ok(p.andar?.auto, "walked more than 8 m");
  assert.equal(p.correr, undefined, "at a walk there is no run");
  w.pump(130, 127, 0, BTN_RUN);
  assert.ok(w.ficha()!.pasos.correr?.auto, "held run for four seconds");
  assert.deepEqual(w.gente[0].eventos.filter(([e]) => e === "hecho").map(([, m]) => m.clave), ["andar", "correr"], "each mark is told to the tester once, in words");
});

test("a jump and a jump in the air are seen; a dash is seen by its event and is neither a run nor a jump", () => {
  const w = mundo();
  w.pump(10);
  w.pump(1, 0, 0, BTN_JUMP); w.pump(3);
  const p = () => w.ficha()!.pasos;
  assert.ok(p().salto?.auto, "left the ground upward");
  assert.equal(p()["doble-salto"], undefined);
  w.pump(1, 0, 0, BTN_JUMP); w.pump(40);
  assert.ok(p()["doble-salto"]?.auto, "pushed up again in the air");
  const solo = mundo();
  solo.pump(10); solo.pump(1, 0, 0, BTN_JUMP); solo.pump(60);
  assert.ok(solo.ficha()!.pasos.salto?.auto);
  assert.equal(solo.ficha()!.pasos["doble-salto"], undefined, "one jump, all the way up and down, is not two");
  const quieto = mundo(); quieto.pump(200);
  assert.equal(quieto.ficha(), undefined, "standing still marks nothing (nobody has a record yet)");
  const w2 = mundo();
  w2.pump(30);
  w2.gente[0].s.features.send("impulso", "impulso", { dx: 127, dz: 0 }); w2.pump(30);
  const q = w2.ficha()!.pasos;
  assert.equal(q.impulso?.auto?.via, "impulso.impulsa");
  assert.deepEqual(Object.keys(q).sort(), ["impulso"], "4.5 m in half a second is not a walk, a run or a jump");
});

test("chat, a new avatar and a trip are seen through the features' own events and state", () => {
  const w = mundo();
  w.pump(70);
  assert.equal(w.ficha()?.pasos.avatar, undefined, "the avatar it came with is not a choice");
  w.gente[0].s.features.send("chat", "decir", { texto: "hola" }); w.pump(3);
  w.gente[0].s.features.send("avatar", "elegir", { tipo: "casa", modelo: 2, sha: "", ext: "" }); w.pump(15);
  w.gente[0].s.features.send("teletransporte", "ir", {}); w.pump(3);
  assert.deepEqual(Object.keys(w.ficha()!.pasos).sort(), ["avatar", "chat", "teletransporte", "teletransporte-aspecto"], "one trip shows the trip and its look");
  assert.equal(w.ficha()!.pasos.chat.auto!.via, "chat.dicho");
});

test("a blow or an ability is seen through the fight's own events, once, and belongs to the effects adventure", () => {
  const w = mundo();
  w.pump(5);
  assert.equal(w.ficha()?.pasos["efectos-golpe"], undefined);
  w.gente[0].s.features.send("lucha", "habil", {}); w.pump(3);
  w.gente[0].s.features.send("lucha", "pega", {}); w.pump(3);
  const p = w.ficha()!.pasos["efectos-golpe"];
  assert.equal(p.auto!.via, "lucha.habilidad", "the first sight stays");
  assert.equal(MISIONES_QA[6], "qa-pruebas-efectos");
  assert.deepEqual(pasosDeMision(MISIONES_QA[6]), ["efectos-golpe", "teletransporte-aspecto", "pantalla-viaje", "explosion-ver", "munecos-avatar", "rayo-diferido", "salon-diferido", "pesca-ar", "voltereta-movil", "lanzar-objeto", "capsula-vuela-ajena", "impulso-fundido", "voltereta-ahora", "impulso-visto-por-otro"]);
  assert.ok(AUTO_QA.includes("efectos-golpe") && !AUTO_QA.includes("pantalla-viaje"), "the loading screen is only seen by a person");
});

test("a blast is seen by whoever it is told to (within 40 m), not by someone far from it; a jump pad launch is seen by the one launched", () => {
  const w = mundo();
  w.pump(5);
  assert.equal(w.ficha()?.pasos["explosion-ver"], undefined);
  w.gente[0].s.features.send("explosion", "lejos", {}); w.pump(3);
  assert.equal(w.ficha()?.pasos["explosion-ver"], undefined, "a blast 100 m away is not seen");
  w.gente[0].s.features.send("explosion", "cerca", {}); w.pump(3);
  assert.equal(w.ficha()!.pasos["explosion-ver"].auto!.via, "explosion.explota");
  assert.equal(w.ficha()?.pasos["trampolin-saltar"], undefined);
  w.gente[0].s.features.send("trampolin", "pisa", {}); w.pump(3);
  assert.equal(w.ficha()!.pasos["trampolin-saltar"].auto!.via, "trampolin.lanza");
  assert.equal(MISIONES_QA[7], "qa-pruebas-plataformas");
  assert.ok(pasosDeMision(MISIONES_QA[7]).includes("trampolin-saltar"));
  assert.ok(AUTO_QA.includes("explosion-ver") && AUTO_QA.includes("trampolin-saltar"));
});

test("a look put on is seen through the wardrobe's own event; a playing speaker is heard by who is within its radius, not by a far or a paused one", () => {
  const w = mundo();
  w.pump(5);
  assert.equal(w.ficha()?.pasos["aspecto-cambiar"], undefined);
  w.gente[0].s.features.send("aspecto", "viste", {}); w.pump(3);
  assert.equal(w.ficha()!.pasos["aspecto-cambiar"].auto!.via, "aspecto.viste");
  assert.equal(w.ficha()?.pasos["musica-altavoz"], undefined);
  w.gente[0].s.features.send("musica", "lejos", {}); w.pump(25);
  assert.equal(w.ficha()?.pasos["musica-altavoz"], undefined, "a speaker 200 m away is not heard");
  w.gente[0].s.features.send("musica", "parado", {}); w.pump(25);
  assert.equal(w.ficha()?.pasos["musica-altavoz"], undefined, "a paused speaker is not heard");
  w.gente[0].s.features.send("musica", "cerca", {}); w.pump(25);
  assert.equal(w.ficha()!.pasos["musica-altavoz"].auto!.via, "musica.sonando");
  assert.equal(MISIONES_QA[7], "qa-pruebas-plataformas");
  assert.deepEqual(pasosDeMision(MISIONES_QA[7]), ["trampolin-saltar", "lanzador-empuje", "aspecto-cambiar", "capsulas-lanzar", "capsulas-usar", "capsulas-no", "capsulas-recoger", "coger-cambio", "coger-caja-grande", "soltar-ultima", "capsula-lanzar", "capsula-recoger", "impulso-dash", "voltereta"]);
  assert.equal(MISIONES_QA[8], "qa-pruebas-musica");
  assert.deepEqual(pasosDeMision(MISIONES_QA[8]), ["musica-altavoz", "consola-igual", "consola-terminar", "consola-componente", "funciones-ventana", "construir-barra-abajo", "constructor-dos-dedos", "ajustes-fichero", "constructor-colocar-aqui", "constructor-caja", "viaje-con-tope", "primer-paso", "carga-sin-red"]);
  assert.ok(AUTO_QA.includes("aspecto-cambiar") && AUTO_QA.includes("musica-altavoz"));
});

test("the travel and voice table checks require an observer, not an automatic mark", () => {
  assert.deepEqual(pasosDeMision("qa-pruebas-voz"), ["listas-gente", "subtitulos-columna", "subtitulos-aviso", "voz-ia-encender", "voz-ia-sin-avisos", "mesa-en-gente", "ficha-nombre", "fauna-sola", "avatar-por-defecto", "aparecer-suelo", "frases-decir", "director-convocar", "sonido-cable", "ia-ficha"]);
  for (const key of ["viaje-con-tope", "mesa-en-gente"]) {
    assert.ok(CLAVES_QA.includes(key));
    assert.equal(AUTO_QA.includes(key), false);
  }
});

test("first step: the server sees a walk and a real red cube pickup once, never a visual verdict", () => {
  const range = JSON.parse(readFileSync("plantillas/qa-range/entorno/interacciones.json", "utf8"));
  const qa = crearQaAuto({ idioma: "es", lista: declaradas(aventuraQA("es")) });
  const inst = new Instance({ seed: 1, capacity: 4, k: 3, snapshotEvery: 2, aparicion: { x: 0, z: 2, radio: 0 },
    features: [crearCogibles(range), qa.part], log: () => {}, identitySign: sign });
  const t = inst.join(0), s = new ClientSession(t, { identity: keeper(), view: { label() {}, bounce() {}, place() {} } });
  const pump = (n = 3, x = 0, z = 0) => { for (let i = 0; i < n; i++) { s.tick(x, z, 0); t.flush(); inst.tick(); t.flush(); } };
  const take = (id: string) => { assert.ok(s.features.use("cogibles", id).ok); pump(); };
  pump(5);
  const e = s.entity, ficha = () => qa.ficha(`g:${inst.who(e)!.id}`), paso = () => ficha()?.pasos["primer-paso"];
  const moveTo = (x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); pump(); };
  take("cubo-rojo");
  assert.ok(s.features.log.some((l) => l.event === "rechazado"), "out of reach at arrival");
  moveTo(-4.5, -1); take("cubo-rojo");
  assert.equal(paso(), undefined, "being put beside the cube is not walking");
  s.features.send("cogibles", "soltar", { cosa: "cubo-rojo" }); pump();
  moveTo(0, 2);
  pump(45, -127); take("esfera-azul");
  assert.equal(paso(), undefined, "another object is not the cube");
  pump(30, 0, -127);
  assert.equal(paso(), undefined, "walking alone is not enough");
  take("cubo-rojo"); take("cubo-rojo");
  assert.equal(s.features.log.filter((l) => l.event === "cambio" && l.msg.que === "cogida" && l.msg.cosa === "cubo-rojo").length, 2, "one stationary and one after walking");
  assert.equal(paso()?.auto?.via, "cogibles.cambio");
  assert.equal(s.features.log.filter((l) => l.event === "hecho" && l.msg.clave === "primer-paso").length, 1);
  const m = "qa-pruebas-musica";
  for (const k of pasosDeMision(m)) if (k !== "primer-paso") qa.veredicto(e, k, "pasa");
  assert.equal(paso()?.veredicto, undefined);
  assert.ok(!ficha()!.hechas.includes(m), "the judge must still ask about jumps and the sign");
  qa.veredicto(e, "primer-paso", "no_pasa");
  assert.equal(paso()?.veredicto?.v, "no_pasa");
  assert.ok(ficha()!.hechas.includes(m));
});

test("a turn or a scale on a pinned thing is seen through the objects' own server event; a loose thing, a move, a pin alone or a thing that is not there is not", () => {
  const w = mundo();
  w.pump(5);
  const pon = (id: string, fijado: boolean) => { w.gente[0].s.features.send("objetos", "pon", { id, fijado }); w.pump(3); };
  const haz = (id: string, o: { mueve?: boolean; gira?: boolean; escala?: boolean }) => { w.gente[0].s.features.send("objetos", "haz", { id, mueve: o.mueve === true, gira: o.gira === true, escala: o.escala === true }); w.pump(3); };
  const paso = () => w.ficha()?.pasos["editar-anclado"];
  pon("libre", false); pon("ancla", true);
  haz("libre", { gira: true }); haz("libre", { escala: true });
  assert.equal(paso(), undefined, "turning or scaling a thing that is not pinned is not the pinned case");
  haz("ancla", { mueve: true, gira: true });
  assert.equal(paso(), undefined, "a pinned thing that moved is not what the step asks: it must stay where it is");
  haz("ancla", {});
  assert.equal(paso(), undefined, "the pin alone, nothing turned or scaled");
  haz("fantasma", { gira: true });
  assert.equal(paso(), undefined, "a thing that does not exist is not pinned");
  haz("ancla", { escala: true });
  assert.equal(paso()!.auto!.via, "objetos.hizo", "a scale that left the pinned thing in its place");
  assert.ok(AUTO_QA.includes("editar-anclado") && CLAVES_QA.includes("editar-anclado") && AUTO_DETECTORES.includes("editar-anclado"));
  const otro = mundo();
  otro.pump(5);
  otro.gente[0].s.features.send("objetos", "pon", { id: "ancla", fijado: true }); otro.pump(3);
  otro.gente[0].s.features.send("objetos", "haz", { id: "ancla", gira: true }); otro.pump(3);
  assert.equal(otro.ficha()!.pasos["editar-anclado"].auto!.via, "objetos.hizo", "a turn counts as much as a scale");
});

test("the verdict is the tester's own and is kept apart: a verdict never writes the automatic mark, nor the mark a verdict", () => {
  const w = mundo();
  w.pump(100, 127, 0);
  const e = w.e();
  w.qa.veredicto(e, "escaleras", "pasa");
  w.qa.veredicto(e, "andar", "no_pasa");
  const p = w.ficha()!.pasos;
  assert.equal(p.escaleras.auto, undefined, "stairs cannot be seen: no automatic mark");
  assert.equal(p.escaleras.veredicto?.v, "pasa");
  assert.ok(p.andar.auto, "seen walking");
  assert.equal(p.andar.veredicto?.v, "no_pasa", "and the tester says it does not pass: both stay, the seen mark does not turn into a pass");
  w.qa.veredicto(e, "andar", "pasa");
  assert.equal(w.ficha()!.pasos.andar.veredicto?.v, "pasa", "the latest answer wins");
  w.qa.veredicto(e, "no-existe", "pasa");
  assert.equal(w.ficha()!.pasos["no-existe"], undefined, "a key that is not on the checklist is ignored");
});

test("a whole adventure is complete when every step is seen or answered: the quest book says done, and only then", () => {
  const w = mundo(), M = MISIONES_QA[0];
  const manual = pasosDeMision(M).filter((c) => !AUTO_QA.includes(c));
  assert.deepEqual(manual, ["escaleras", "rampas", "bloques", "parkour", "colocar-vr", "gesto-saludo-visto", "gesto-saludo-hablando", "postura-muerto-suelo", "postura-agachado-suelo"]);
  const libro = () => w.gente[0].cli.misiones.libro().find((m) => m.id === M)?.estado;
  w.pump(100, 127, 0); w.pump(130, 127, 0, BTN_RUN); w.pump(1, 0, 0, BTN_JUMP); w.pump(4); w.pump(1, 0, 0, BTN_JUMP); w.pump(40);
  w.gente[0].s.features.send("impulso", "impulso", { dx: 127, dz: 0 }); w.pump(40);
  const hechos = () => AUTO_QA.filter((c) => w.ficha()!.pasos[c]?.auto && pasosDeMision(M).includes(c));
  assert.deepEqual(hechos().sort(), ["andar", "correr", "doble-salto", "impulso", "salto"], "everything the server can see in this adventure is seen");
  assert.notEqual(libro(), "hecha");
  for (const c of manual.slice(0, -1)) w.qa.veredicto(w.e(), c, "pasa");
  w.pump(3);
  assert.notEqual(libro(), "hecha", "one manual step still waits for its verdict");
  assert.deepEqual(w.gente[0].eventos.filter(([e]) => e === "completa"), []);
  w.qa.veredicto(w.e(), manual[manual.length - 1], "en_parte");
  w.pump(3);
  assert.equal(libro(), "hecha");
  const c = w.gente[0].eventos.filter(([e]) => e === "completa");
  assert.equal(c.length, 1, "told once, in words");
  assert.match(String(c[0][1].texto), /^Adventure complete: /);
  assert.deepEqual(w.ficha()!.hechas, [M]);
  w.qa.veredicto(w.e(), "escaleras", "no_pasa"); w.pump(2);
  assert.equal(w.gente[0].eventos.filter(([e]) => e === "completa").length, 1, "changing an answer later does not complete it again");
  assert.equal(w.gente[0].cli.misiones.libro().find((m) => m.id === MISIONES_QA[1])?.estado ?? "sin_empezar", "sin_empezar", "another adventure is untouched");
});

test("who, which device, when: the stored record and the session line", async () => {
  const lineas: Record<string, unknown>[] = [];
  const w = mundo(1, { aparato: () => ({ sesion: "s1", clase: "escritorio", aparato: "pc-de-prueba" }), anota: (_e, d) => lineas.push(d) });
  w.pump(100, 127, 0);
  const a = w.ficha()!.pasos.andar.auto!;
  assert.deepEqual(a, { t: new Date(a.t).toISOString(), via: "movimiento.andar", aparato: "pc-de-prueba", sesion: "s1" });
  assert.ok(Math.abs(Date.parse(a.t) - Date.now()) < 60_000, "an instant");
  assert.equal(lineas.length, 1);
  assert.deepEqual({ ...lineas[0], persona: typeof lineas[0].persona }, { ev: "paso", clave: "andar", mision: MISIONES_QA[0], via: "movimiento.andar", persona: "string", aparato: "pc-de-prueba" });
  w.qa.veredicto(w.e(), "andar", "pasa");
  assert.equal(w.ficha()!.pasos.andar.veredicto?.aparato, "pc-de-prueba", "the verdict also says where it was answered");
});

test("per person: the same guest on another device (or after a restart) keeps the marks, and each one says which device made it", () => {
  const llave = keeper(), storage = new MemoryStorage();
  const a = mundo(1, { llaves: [llave], storage, aparato: () => ({ aparato: "pc" }) });
  a.pump(100, 127, 0);
  assert.equal(a.ficha()!.pasos.andar.auto!.aparato, "pc");
  // the phone of the same person: a new connection, same guest, other device
  a.inst.disconnect(a.e());
  const t = a.inst.join(5), cli = crearCliente();
  const s = new ClientSession(t, { features: cli.parts, identity: llave, view: { label() {}, bounce() {}, place() {}, tag() {}, marcador() {} } });
  for (let k = 0; k < 4; k++) { s.tick(0, 0, 0); t.flush(); a.inst.tick(); t.flush(); }
  const mismo = a.ficha()!;
  assert.ok(mismo.pasos.andar.auto, "what the first device did is there for the second");
  a.qa.veredicto(s.entity, "rampas", "pasa");
  assert.equal(a.ficha()!.pasos.rampas.veredicto?.v, "pasa");
  // a restart: a new instance over the same data folder
  const b = mundo(1, { llaves: [llave], storage, aparato: () => ({ aparato: "telefono" }) });
  b.qa.veredicto(b.e(), "escaleras", "no_pasa");
  const p = b.ficha()!.pasos;
  assert.equal(p.andar.auto!.aparato, "pc", "the walk was seen on the PC");
  assert.equal(p.rampas.veredicto!.v, "pasa");
  assert.equal(p.escaleras.veredicto!.aparato, "telefono", "this answer was given on the phone");
  // another person has their own
  const c = mundo(1, { storage, aparato: () => ({ aparato: "pc" }) });
  c.qa.veredicto(c.e(), "parkour", "pasa");
  assert.deepEqual(Object.keys(c.ficha()!.pasos), ["parkour"], "someone else's marks are not mine");
});

test("the session log: `auto` lines written by the server, with the session and the device, apart from the reports and with a budget of their own", async () => {
  const dir = join(process.env.TMPDIR ?? "/tmp", `qa-auto-${process.pid}-${Math.random().toString(36).slice(2)}`);
  const s = new Sesiones({ dir, now: () => AHORA });
  s.abrir(3);
  assert.equal(s.aparatoDe(3)?.aparato, undefined);
  s.informe(3, { k: "entrada", clase: "escritorio", aparato: "pc-de-prueba", qa: "movimiento" });
  assert.deepEqual(s.aparatoDe(3), { sesion: s.aparatoDe(3)!.sesion, clase: "escritorio", aparato: "pc-de-prueba" });
  assert.equal(s.aparatoDe(99), null);
  for (let i = 0; i < MAX_AUTO_PER_SESSION + 5; i++) s.auto(3, { ev: "paso", clave: "andar", i });
  assert.equal(s.informe(3, { k: "pulso", modo: "plano", cuadros: 600 }), true, "the reports have their own budget");
  await s.vaciar();
  const f = readdirSync(dir).find((x) => /^sesiones-.*\.jsonl$/.test(x))!;
  const lineas = readFileSync(join(dir, f), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
  const autos = lineas.filter((l) => l.k === "auto");
  assert.equal(autos.length, MAX_AUTO_PER_SESSION, "its own budget");
  assert.deepEqual({ ...autos[0], t: typeof autos[0].t, sesion: typeof autos[0].sesion }, { t: "string", sesion: "string", k: "auto", ev: "paso", clave: "andar", i: 0, clase: "escritorio" });
  assert.ok(lineas.some((l) => l.k === "pulso"));
});

test("PAL1: a capsule thrown, fished at and folded, and a fall, are seen by the engine's own events (a pond is a site named cap-…; a fold by someone else is not yours)", () => {
  const w = mundo();
  w.pump(5);
  const paso = (c: string) => w.ficha()?.pasos[c];
  const manda = (f: string, i: string, m: Record<string, unknown> = {}) => { w.gente[0].s.features.send(f, i, m); w.pump(3); };
  for (const c of ["capsulas-lanzar", "capsulas-usar", "capsulas-recoger", "anim-derribado"]) { assert.equal(paso(c), undefined); assert.ok(AUTO_DETECTORES.includes(c as never) && CLAVES_QA.includes(c), c); }
  manda("pesca", "lanza", { sitio: "estanque-fijo" });
  assert.equal(paso("capsulas-usar"), undefined, "a cast at an ordinary fishing spot is not a capsule's pond");
  manda("capsulas", "pliega", { motivo: "salida" }); manda("capsulas", "pliega", { motivo: "apagada" }); manda("capsulas", "ajena");
  assert.equal(paso("capsulas-recoger"), undefined, "only the owner's own fold by hand (recoger) counts");
  manda("capsulas", "lanza");
  assert.equal(paso("capsulas-lanzar")!.auto!.via, "capsulas.desplegada");
  manda("pesca", "lanza", { sitio: `cap-${w.e()}` });
  assert.equal(paso("capsulas-usar")!.auto!.via, "pesca.lanzado");
  manda("capsulas", "pliega", { motivo: "recoger" });
  assert.equal(paso("capsulas-recoger")!.auto!.via, "capsulas.plegada");
  assert.equal(paso("anim-derribado"), undefined);
  manda("derribado", "cae");
  assert.equal(paso("anim-derribado")!.auto!.via, "derribado.cae");
  assert.equal(w.gente[0].eventos.filter(([e, m]) => e === "hecho" && /Seen:/.test(String(m.texto))).length, 4, "four notices, one per step");
});

test("PAL1: someone else's capsule is not yours: the thrower is the one marked, not a bystander", () => {
  const w = mundo(2);
  w.pump(5);
  w.gente[1].s.features.send("capsulas", "lanza", {}); w.pump(3);
  const f1 = w.ficha(1), f0 = w.ficha(0);
  assert.ok(f1!.pasos["capsulas-lanzar"]?.auto, "the thrower");
  assert.equal(f0?.pasos["capsulas-lanzar"], undefined, "the other tab is not marked");
});
