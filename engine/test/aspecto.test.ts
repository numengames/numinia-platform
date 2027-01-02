// aspecto (PZ3): change your look in the middle of the game, headless. The SERVER decides (features/aspecto asks features/avatar to dress
// the person): a wardrobe you stand beside, a dressing zone you step into, an order from whoever directs, or the cable's `da_aspecto`.
// Only looks the world lists are accepted; a temporary look gives the person's own avatar back; off, nothing changes and nothing is kept;
// only the area of interest is told of the blink. The Features switch (who may, off, on again) and the file's wrong lines are tested too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import catalogoCasa from "../activos/avatares/catalogo.json" with { type: "json" };
import { ARMARIOS_MAX, ZONAS_MAX } from "../features/aspecto/feature.ts";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { conMundo } from "../features/mundo.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { crearDirector } from "../features/director/server.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { crearBaculo } from "../features/baculo/server.ts";
import avatarServer from "../features/avatar/server.ts";
import avatarCliente from "../features/avatar/client.ts";
import { crearDisparadores, leerDisparador, leerDisparadores, leerReceptor } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { fraseDeCable } from "../features/disparadores/cable-frase.ts";
import { herramientaDe, leerSalida } from "../features/disparadores/cable-decir.ts";
import { ACCIONES } from "../features/disparadores/feature.ts";
import { ASPECTOS_MAX, AVISA_TICKS, CAMBIO_TICKS, aspecto } from "../features/aspecto/feature.ts";
import { crearAspecto, leerAspectos, opcionesDe, resolver } from "../features/aspecto/server.ts";
import type { Catalogo } from "../features/aspecto/server.ts";
import { crearCliente } from "../features/aspecto/client.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const ADMIN = "codigo-de-administracion-largo";
const SHA = "a".repeat(64);
// the world's looks: the house's four avatars (the index IS the model number) and one the world uploaded itself
const CAT: Catalogo = { casa: [{ id: "uno", nombre: "Uno" }, { id: "dos", nombre: "Dos" }, { id: "tres", nombre: "Tres" }, { id: "cuatro", nombre: "Cuatro" }], mundo: [{ id: "capa", nombre: "Capa", sha256: SHA }] };
const FICHERO = {
  aspectos: [{ id: "dos" }, { id: "tres", nombre: "Tres rojo" }, { id: "capa" }],
  armarios: [{ id: "a1", x: 10, z: 10, radio: 1.2, etiqueta: "Armario de prueba" }, { id: "a2", x: 10, z: 30, aspectos: ["dos"] }],
  zonas: [{ id: "z1", x: 30, z: 10, radio: 3, aspecto: "tres" }, { id: "z2", x: 30, z: 30, radio: 3, aspecto: "dos", segundos: 4 }],
};
const OK_ARCHIVOS = { activo: () => true, propio: () => null };

/** A headless world: n people with the avatar, the look piece and the chat; `fichero` = aspectos.json (null = none). */
function mundo(n: number, o: { fichero?: unknown | null; archivos?: Map<string, unknown>; extra?: unknown[] } = {}) {
  const archivos = o.archivos ?? new Map<string, unknown>();
  const log: string[] = [], reloj = { ms: Date.parse("2026-12-10T12:00:00Z") };
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), ahora: () => reloj.ms, log: (l) => log.push(l) });
  const crudo = o.fichero === undefined ? FICHERO : o.fichero;
  const leido = crudo === null ? null : leerAspectos(crudo, CAT);
  const disp = crearDisparadores({ disparadores: leerDisparadores({ disparadores: [{ id: "bt", tipo: "boton", x: 50, z: 50, cooldown: 1, receptores: [{ accion: "da_aspecto", aspecto: "dos" }] }, { id: "bx", tipo: "boton", x: 60, z: 50, cooldown: 1, receptores: [{ accion: "da_aspecto", aspecto: "inventado" }] }] }).disparadores });
  const inst: Instance = new Instance({ seed: 1, capacity: 32, k: 50, snapshotEvery: 2, features: [chatServer, crearEntorno({ schema: "numinia-engine/entorno@1", suelo: { tipo: "hierba" } }), crearDirector({ escenas: [] }), crearBaculo(null), avatarServer, disp, crearAspecto(leido?.valor ?? null, io, CAT), roles.part], log: (l) => log.push(l), identitySign: sign, puede: (who, accion) => roles.puede(who, accion), activo: () => true, avatarPropio: () => null });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearChat(() => reloj.ms), p = crearCliente(), d = clienteDisparadores();
    const eventos: { e: string; m: Record<string, unknown> }[] = [];
    const s = new ClientSession(t, { features: [c.part, avatarCliente, p.parts[0], ...d.parts], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, place() {}, tag() {} } });
    s.features.tap((f, e, m) => { if (f === "aspecto") eventos.push({ e, m: m as Record<string, unknown> }); });
    return { t, s, chat: c.chat, p, eventos };
  });
  const pump = (ticks = 2) => { for (let k = 0; k < ticks; k++) { for (const c of gente) { c.t.flush(); c.s.tick(0, 0); } inst.tick(); for (const c of gente) c.t.flush(); reloj.ms += 1000 / TICK_HZ; } };
  const poner = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const decir = (p: (typeof gente)[number], texto: string) => { assert.deepEqual(p.chat.decir(texto), { ok: true }, texto); pump(TICK_HZ + 2); };
  /** The look the person wears as everyone sees it, read from the page of `viendo` (the shared state of the avatar). */
  const lleva = (viendo: (typeof gente)[number], quien: (typeof gente)[number]) => { const v = viendo.s.features.stateOf("avatar").get(String(quien.s.entity)); return v ? `${v.tipo}:${v.modelo}` : "-"; };
  const BLINK = CAMBIO_TICKS + 3;
  return { inst, gente, pump, poner, decir, lleva, log, archivos, roles, BLINK, disp };
}

test("aspecto: the declaration meets the plug's rules, is in both lists, and the look file's limits hold", () => {
  assert.deepEqual(aspecto.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "aspecto"));
  assert.ok(paginas.some((f) => f.feature.id === "aspecto"));
  assert.ok(ASPECTOS_MAX >= 8 && CAMBIO_TICKS > 0 && CAMBIO_TICKS < TICK_HZ);
});

test("aspectos.json: only looks the world lists; a wrong line is left out with its reason and how to fix it; no file = off", () => {
  assert.equal(leerAspectos(undefined, CAT), null);
  const l = leerAspectos({ aspectos: [{ id: "dos" }, { id: "dos" }, { id: "robot-pirata" }, "tres"], armarios: [{ x: 1, z: 2, aspectos: ["dos", "cuatro"] }, { x: 9999, z: 0 }, { id: "a1", x: 1, z: 1, radio: 99 }], zonas: [{ x: 3, z: 3, aspecto: "tres" }, { x: 4, z: 4, aspecto: "uno" }, { x: 5, z: 5, aspecto: "dos", segundos: 99999 }] }, CAT)!;
  assert.deepEqual(l.valor.aspectos.map((a) => a.id), ["dos", "tres"], "the made-up id and the repeat are out");
  assert.match(l.problemas.join("\n"), /aspectos\[2\]\.id: «robot-pirata» no es un avatar de este mundo/);
  assert.match(l.problemas.join("\n"), /aspectos\[1\]\.id: «dos» está repetido/);
  assert.match(l.problemas.join("\n"), /armarios\[0\]\.aspectos\[1\]: «cuatro» no está en la lista/);
  assert.equal(l.valor.armarios.length, 1, "the wardrobe out of range and the one with a wrong radius are left out");
  assert.deepEqual(l.valor.armarios[0]!.aspectos, ["dos"], "a wardrobe offers only listed looks");
  assert.match(l.problemas.join("\n"), /armarios\[1\]: x y z en metros/);
  assert.match(l.problemas.join("\n"), /armarios\[2\]\.radio/);
  assert.deepEqual(l.valor.zonas.map((z) => z.aspecto), ["tres"], "a zone must wear a listed look, for at most an hour");
  assert.match(l.problemas.join("\n"), /zonas\[1\]\.aspecto: «uno» no está en la lista/);
  assert.match(l.problemas.join("\n"), /zonas\[2\]\.segundos/);
  assert.match(leerAspectos([], CAT)!.problemas[0]!, /debe ser un objeto/);
  assert.equal(leerAspectos({ activa: false }, CAT)!.valor.activa, false);
  // a world's own avatar passes only with its licence test and a file this server has; the house's by its place in the catalogue
  assert.deepEqual(resolver("tres", CAT, OK_ARCHIVOS), { tipo: "casa", modelo: 2, sha: "", ext: "" });
  assert.deepEqual(resolver("capa", CAT, OK_ARCHIVOS), { tipo: "subido", modelo: 0, sha: SHA, ext: "vrm" });
  assert.equal(resolver("capa", CAT, { activo: () => false, propio: () => null }), null, "not uploaded here");
  assert.equal(resolver("capa", CAT, { activo: () => true, propio: () => "CC BY sin crédito" }), null, "the licence test of a person's own avatar still applies");
  assert.equal(resolver("nada", CAT, OK_ARCHIVOS), null);
  assert.equal(opcionesDe(l.valor.armarios[0]!, l.valor.aspectos).opciones, "dos=Dos");
});

test("aspecto: a person at a wardrobe opens it, picks a listed look, and everyone near sees the new look (the shared avatar); their page is told", () => {
  const W = mundo(3), [A, B, C] = W.gente;
  W.pump(4);
  W.poner(A, 10, 10); W.poner(B, 12, 14); W.poner(C, 400, 400); W.pump(3);
  assert.equal(W.lleva(B, A), "-", "no look chosen: nothing is shared");
  assert.deepEqual(A.p.aspecto.cambiar("a1", "tres"), { ok: true }); W.pump(2);
  assert.equal(W.lleva(B, A), "-", "the old body is still there while the light has it");
  W.pump(W.BLINK);
  assert.equal(W.lleva(A, A), "casa:2");
  assert.equal(W.lleva(B, A), "casa:2", "tab B sees tab A's new look");
  assert.equal(W.lleva(C, A), "casa:2", "the look is the person's shared state");
  const cambia = A.eventos.find((v) => v.e === "cambia")!;
  assert.deepEqual([cambia.m.aspecto, cambia.m.nombre, cambia.m.temporal], ["tres", "Tres rojo", false], "«Ahora eres Tres rojo» for the person");
  assert.ok(B.eventos.some((v) => v.e === "destello"), "someone 4 m away sees the blink");
  assert.equal(C.eventos.filter((v) => v.e === "destello").length, 0, "someone 400 m away is not told: area of interest, never everyone");
  assert.equal(B.eventos.filter((v) => v.e === "cambia").length, 0, "the notice is only for who changed");
  // the wardrobe's menu and the other looks it offers
  assert.deepEqual(A.p.aspecto.cambiar("a1", "dos"), { ok: true }); W.pump(W.BLINK + 2);
  assert.equal(W.lleva(B, A), "casa:1");
  // a look the wardrobe does not offer, a made-up one, and a world's own avatar (a listed one is fine)
  W.poner(A, 10, 30); W.pump(2);
  A.p.aspecto.cambiar("a2", "tres"); W.pump(W.BLINK);
  assert.match(A.p.aspecto.interruptor.estado.ultimoRechazo, /no está en este armario/);
  A.p.aspecto.cambiar("a1", "robot-pirata"); W.pump(W.BLINK);
  assert.equal(W.lleva(B, A), "casa:1", "nothing changed");
  W.poner(A, 10, 10); W.pump(2);
  A.p.aspecto.cambiar("a1", "capa"); W.pump(W.BLINK);
  assert.equal(W.lleva(B, A), "subido:0");
  assert.equal(B.s.features.stateOf("avatar").get(String(A.s.entity))!.sha, SHA);
  // back to their own avatar from the wardrobe, and again: nothing to do
  assert.deepEqual(A.p.aspecto.volver(), { ok: true }); W.pump(W.BLINK + 2);
  assert.equal(W.lleva(B, A), "-");
  A.p.aspecto.volver(); W.pump(W.BLINK);
  assert.match(A.p.aspecto.interruptor.estado.ultimoRechazo, /Ya llevas tu propio aspecto/);
});

test("aspecto: far from the wardrobe, or one that does not exist, changes nothing; the wardrobe opens a menu with the ids and names", () => {
  const W = mundo(2), [A, B] = W.gente;
  W.pump(3); W.poner(A, 10, 10); W.poner(B, 90, 90); W.pump(3);
  B.p.aspecto.cambiar("a1", "tres"); W.pump(W.BLINK);
  assert.match(B.p.aspecto.interruptor.estado.ultimoRechazo, /Acércate al armario/);
  assert.equal(W.lleva(A, B), "-");
  A.p.aspecto.cambiar("nada", "tres"); W.pump(3);
  assert.match(A.p.aspecto.interruptor.estado.ultimoRechazo, /No hay ese armario/);
  A.p.aspecto.cambiar("z1", "tres"); W.pump(3);
  assert.match(A.p.aspecto.interruptor.estado.ultimoRechazo, /zona de disfraz/);
  const menus: Record<string, unknown>[] = [];
  A.p.aspecto.alMenu((m) => menus.push(m));
  assert.ok(A.s.features.use("aspecto", "a1").ok); W.pump(3);
  assert.equal(menus.length, 1);
  assert.deepEqual([menus[0]!.cosa, menus[0]!.nombre, menus[0]!.opciones], ["a1", "Armario de prueba", "dos=Dos|tres=Tres rojo|capa=Capa"]);
  // the wardrobe is a card an agent reads: what it is and what to do
  const card = [...A.s.features.stateOf("aspecto").entries()].find(([k]) => k === "a1")![1];
  assert.match(String(card.resumen), /Armario: cambia tu aspecto \(Dos, Tres rojo, Capa\)/);
  assert.match(String(card.summary), /Wardrobe: change your look/);
});

test("aspecto: a dressing zone dresses whoever steps in and gives their own avatar back when they leave; a timed one ends by itself", () => {
  const W = mundo(2), [A, B] = W.gente;
  W.pump(3); W.poner(A, 0, 0); W.poner(B, 0, 0); W.pump(3);
  W.poner(A, 30.5, 10); W.pump(W.BLINK + 4);
  assert.equal(W.lleva(B, A), "casa:2", "inside the zone: the look the zone says");
  assert.ok(A.eventos.find((v) => v.e === "cambia")!.m.temporal);
  W.pump(AVISA_TICKS); // the notice is said once in a while, not at every step in and out
  W.poner(A, 0, 0); W.pump(W.BLINK + 4);
  assert.equal(W.lleva(B, A), "-", "out of the zone: their own avatar again");
  assert.ok(A.eventos.some((v) => v.e === "vuelve"));
  // a chosen avatar (their own) comes back after a zone, not the default
  A.s.features.send("avatar", "elegir", { tipo: "casa", modelo: 3, sha: "", ext: "" }); W.pump(3);
  assert.equal(W.lleva(B, A), "casa:3");
  W.poner(A, 30.5, 10); W.pump(W.BLINK + 4);
  assert.equal(W.lleva(B, A), "casa:2");
  A.s.features.send("avatar", "elegir", { tipo: "casa", modelo: 1, sha: "", ext: "" }); W.pump(3);
  assert.equal(W.lleva(B, A), "casa:2", "choosing while dressed does not undo the look");
  W.poner(A, 0, 0); W.pump(W.BLINK + 4);
  assert.equal(W.lleva(B, A), "casa:1", "back to the avatar chosen last");
  // a timed zone: stays dressed inside for 4 s, then returns although still standing there
  W.poner(B, 30.5, 30); W.pump(W.BLINK + 4);
  assert.equal(W.lleva(A, B), "casa:1");
  W.pump(TICK_HZ * 4 + W.BLINK);
  assert.equal(W.lleva(A, B), "-", "the seconds ran out");
});

test("aspecto: whoever directs gives a look (to everyone or in time); nobody else may; a look the world does not list is refused", () => {
  const W = mundo(3), [A, B, C] = W.gente;
  W.pump(4);
  B.s.features.send("aspecto", "dar", { aspecto: "dos", a: "todos", segundos: 0 }); W.pump(3);
  assert.match(B.p.aspecto.interruptor.estado.ultimoRechazo, /cosa de quien dirige/);
  W.pump(W.BLINK);
  assert.equal(W.lleva(C, B), "-", "no permission: nothing changes");
  W.decir(A, `/dueño ${ADMIN}`);
  A.s.features.send("aspecto", "dar", { aspecto: "robot-pirata", a: "todos", segundos: 0 }); W.pump(3);
  assert.match(A.p.aspecto.interruptor.estado.ultimoRechazo, /no es un aspecto de este mundo/);
  A.s.features.send("aspecto", "dar", { aspecto: "dos", a: "todos", segundos: 3 }); W.pump(W.BLINK + 3);
  for (const x of [A, B, C]) assert.equal(W.lleva(C, x), "casa:1");
  W.pump(TICK_HZ * 3 + W.BLINK);
  for (const x of [A, B, C]) assert.equal(W.lleva(C, x), "-", "after the time everybody has their own avatar");
  A.s.features.send("aspecto", "dar", { aspecto: "capa", a: "todos", segundos: 0 }); W.pump(W.BLINK + 3);
  assert.equal(W.lleva(B, C), "subido:0");
  A.s.features.send("aspecto", "dar", { aspecto: "propio", a: "todos", segundos: 0 }); W.pump(W.BLINK + 3);
  assert.equal(W.lleva(B, C), "-");
  A.s.features.send("aspecto", "dar", { aspecto: "dos", a: "nadie-asi", segundos: 0 }); W.pump(3);
  assert.match(A.p.aspecto.interruptor.estado.ultimoRechazo, /Nadie cambia/);
});

test("aspecto: the cable's `da_aspecto` dresses whoever caused it; one the world does not list changes nobody and says why in the log", () => {
  const W = mundo(2), [A, B] = W.gente;
  W.pump(4); W.poner(A, 50, 50.5); W.poner(B, 60, 50.5); W.pump(3);
  assert.ok(A.s.features.use("disparadores", "bt").ok); W.pump(W.BLINK + 4);
  assert.equal(W.lleva(B, A), "casa:1");
  assert.equal(W.lleva(A, B), "-", "only who pressed");
  assert.ok(B.s.features.use("disparadores", "bx").ok); W.pump(W.BLINK + 4);
  assert.equal(W.lleva(A, B), "-");
  assert.match(W.log.join("\n"), /el cable pide «inventado» y este mundo no lo lista/);
  assert.ok(!W.log.some((l) => /nadie hace «da_aspecto»/.test(l)), "someone answers the cable's `da_aspecto`");
});

test("da_aspecto (cable): the action is valid in the parser, the sentence, the voice tool and the editor; a bad id is refused with how to fix it", () => {
  assert.ok((ACCIONES as readonly string[]).includes("da_aspecto"));
  assert.deepEqual(leerReceptor({ accion: "da_aspecto", aspecto: "dos" }), { accion: "da_aspecto", aspecto: "dos" });
  assert.deepEqual(leerReceptor({ accion: "da_aspecto", aspecto: "propio" }), { accion: "da_aspecto", aspecto: "propio" });
  assert.match(String(leerReceptor({ accion: "da_aspecto" })), /da_aspecto: «aspecto» es un id de aspecto/);
  assert.match(String(leerReceptor({ accion: "da_aspecto", aspecto: "Robot Pirata" }, "en")), /look id this world lists/);
  assert.match(String(leerReceptor({ accion: "da_aspecto", aspecto: {} })), /da_aspecto/);
  assert.match(String(leerDisparador({ id: "b", tipo: "boton", x: 0, z: 0, receptores: [{ accion: "da_aspecto", aspecto: "x y" }] })), /receptor 1: .*da_aspecto/);
  const frase = (r: Record<string, unknown>, l: "es" | "en") => fraseDeCable({ tipo: "boton", nombre: "B", receptores: [r] } as never, l);
  assert.match(frase({ accion: "da_aspecto", aspecto: "dos" }, "es"), /viste a quien lo causa con el aspecto “dos”/);
  assert.match(frase({ accion: "da_aspecto", aspecto: "dos" }, "en"), /dresses whoever caused it as “dos”/);
  const h = herramientaDe({ objetos: [], movedores: [], misiones: [], sonidos: [], senales: [], puntos: [] } as never);
  assert.ok(JSON.stringify(h.input_schema).includes("da_aspecto"), "the voice tool can propose it");
  assert.equal(leerSalida({ tipo: "boton", nombre: "B", receptores: [{ accion: "da_aspecto", aspecto: "dos" }] }).ok, true);
  assert.equal(leerSalida({ tipo: "boton", nombre: "B", receptores: [{ accion: "da_aspecto", aspecto: "dos", color: "rojo" }] }).ok, false, "a key the action does not have is refused");
});

test("interruptor aspecto: only who directs or rules may flip it; first time with no file a wardrobe appears beside who turns it on; off sends everyone back to their avatar; the list stays", () => {
  const W = mundo(3, { fichero: null }), [A, B, C] = W.gente;
  W.pump(4);
  B.p.aspecto.interruptor.poner(true); W.pump(3);
  assert.match(B.p.aspecto.interruptor.estado.ultimoRechazo, /Encender o apagar una pieza/);
  assert.equal(W.archivos.size, 0, "nothing written for someone who may not");
  W.decir(A, `/dueño ${ADMIN}`);
  W.poner(A, 20, 5); W.poner(B, 21, 5); W.poner(C, 400, 400); W.pump(3);
  assert.deepEqual(A.p.aspecto.interruptor.poner(true), { ok: true }); W.pump(4);
  const escrito = W.archivos.get("aspectos.json") as { schema: string; activa: boolean; aspectos: { id: string }[]; armarios: { id: string; x: number; z: number }[] };
  assert.equal(escrito.schema, "numinia-engine/aspectos@1");
  assert.equal(escrito.activa, true);
  assert.deepEqual(escrito.aspectos.map((a) => a.id), ["capa", "uno", "dos", "tres", "cuatro"], "the avatars the world lists");
  assert.deepEqual([escrito.armarios[0]!.x, escrito.armarios[0]!.z], [22, 5], "2 m beside who turned it on");
  assert.equal(C.p.aspecto.interruptor.activa(), true);
  // the new wardrobe works at once for the neighbour
  B.p.aspecto.cambiar("a1", "dos"); W.pump(W.BLINK + 2);
  assert.equal(W.lleva(C, B), "casa:1");
  // off: everyone back to their own, no wardrobe card, the file keeps the list
  assert.deepEqual(A.p.aspecto.interruptor.poner(false), { ok: true }); W.pump(4);
  assert.equal(W.lleva(C, B), "-");
  assert.equal(C.p.aspecto.interruptor.activa(), false);
  assert.equal([...C.s.features.stateOf("aspecto").keys()].length, 0, "no cards while off");
  const apagado = W.archivos.get("aspectos.json") as { activa: boolean; aspectos: unknown[]; armarios: unknown[] };
  assert.equal(apagado.activa, false);
  assert.ok(apagado.aspectos.length > 0 && apagado.armarios.length === 1);
  B.p.aspecto.cambiar("a1", "dos"); W.pump(W.BLINK);
  assert.match(B.p.aspecto.interruptor.estado.ultimoRechazo, /está apagado/);
  assert.equal(W.lleva(C, B), "-");
  assert.match(W.log.join("\n"), /apaga el cambio de aspecto/);
  assert.deepEqual(A.p.aspecto.interruptor.poner(true), { ok: true }); W.pump(4);
  assert.equal((W.archivos.get("aspectos.json") as { armarios: unknown[] }).armarios.length, 1, "the same wardrobe, no new one");
  A.p.aspecto.interruptor.poner(true); W.pump(3);
  assert.match(A.p.aspecto.interruptor.estado.ultimoRechazo, /ya está encendido/);
});

test("aspecto: with no aspectos.json the piece is off — standing where a wardrobe or zone would be does nothing, no state; `activa: false` keeps the file but nobody is dressed", () => {
  const W = mundo(2, { fichero: null }), [A, B] = W.gente;
  W.pump(4); W.poner(A, 10, 10); W.poner(B, 30, 10); W.pump(TICK_HZ);
  assert.equal(A.p.aspecto.interruptor.activa(), false);
  assert.equal([...A.s.features.stateOf("aspecto").keys()].length, 0);
  assert.equal(W.lleva(A, B), "-");
  const V = mundo(2, { fichero: { ...FICHERO, activa: false } });
  V.pump(4); V.poner(V.gente[1], 30.5, 10); V.pump(TICK_HZ);
  assert.equal(V.lleva(V.gente[0]!, V.gente[1]!), "-", "off: the zone does not dress");
  assert.equal([...V.gente[0]!.s.features.stateOf("aspecto").keys()].length, 0);
});

test("aspecto: a world without the file keeps the simulation fingerprint — the piece on the list changes nothing; a run with looks is repeatable", () => {
  const huella = (con: boolean) => {
    const lista = conMundo(con ? funciones : funciones.filter((f) => f.feature.id !== "aspecto"), (_f: string) => undefined, () => {});
    const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: lista, log: () => {}, identitySign: sign });
    const t = inst.join(0), s = new ClientSession(t, { identity: keeper(), features: paginas });
    for (let i = 0; i < 40; i++) { t.flush(); inst.tick(); t.flush(); }
    return { hash: inst.hash(), keys: [...s.features.stateOf("aspecto").keys()] };
  };
  const con = huella(true), sin = huella(false);
  assert.equal(con.hash, sin.hash);
  assert.deepEqual(con.keys, []);
  const corrida = () => { const W = mundo(1); W.pump(3); W.poner(W.gente[0]!, 10, 10); W.pump(2); W.gente[0]!.p.aspecto.cambiar("a1", "dos"); W.pump(40); return W.inst.hash(); };
  assert.equal(corrida(), corrida(), "bit for bit");
  // the look never touches the simulation: dressing someone leaves the same hash as not dressing them
  const sinCambio = () => { const W = mundo(1); W.pump(3); W.poner(W.gente[0]!, 10, 10); W.pump(42); return W.inst.hash(); };
  assert.equal(corrida(), sinCambio(), "a look is state shared by features, not the simulation");
});

test("aspecto: leaving the world forgets the person; the world with the maximum number of looks reads", () => {
  const W = mundo(2), [A, B] = W.gente;
  W.pump(4); W.poner(A, 30.5, 10); W.pump(W.BLINK + 4);
  assert.equal(W.lleva(B, A), "casa:2");
  const e = A.s.entity; W.inst.disconnect(e); W.pump(4);
  assert.equal(B.s.features.stateOf("avatar").get(String(e)), undefined, "the shared look goes with the person");
  const muchos = { aspectos: Array.from({ length: ASPECTOS_MAX + 4 }, (_, i) => ({ id: `m${i}` })) };
  const cat: Catalogo = { casa: muchos.aspectos.map((a) => ({ id: a.id, nombre: a.id })), mundo: [] };
  const l = leerAspectos(muchos, cat)!;
  assert.equal(l.valor.aspectos.length, ASPECTOS_MAX);
  assert.equal(l.problemas.length, 1, "one line says the rest is not used");
  const sitios = (n: number) => Array.from({ length: n }, (_, i) => ({ x: i, z: 0 }));
  const llenos = leerAspectos({ aspectos: [{ id: "uno" }], armarios: sitios(ARMARIOS_MAX + 3), zonas: sitios(ZONAS_MAX + 3).map((s) => ({ ...s, aspecto: "uno" })) }, CAT)!;
  assert.deepEqual([llenos.valor.armarios.length, llenos.valor.zonas.length], [ARMARIOS_MAX, ZONAS_MAX], "a hall of the maximum fits; the rest is left out");
  assert.equal(llenos.problemas.length, 2);
  // the QA range's own file reads clean against the house avatars (the real catalogue), and its looks resolve
  const casa = (catalogoCasa as { modelos: { id: string; nombre: string }[] }).modelos.map((m) => ({ id: m.id, nombre: m.nombre }));
  const qa = leerAspectos(JSON.parse(readFileSync("plantillas/qa-range/entorno/aspectos.json", "utf8")), { casa, mundo: [] })!;
  assert.deepEqual(qa.problemas, []);
  assert.deepEqual([qa.valor.aspectos.length, qa.valor.armarios.length, qa.valor.zonas.length], [4, 1, 2]);
  assert.equal(readFileSync("plantillas/qa-range/entorno/aspectos.json", "utf8"), readFileSync("tools/plantilla-qa-range-demo/entorno/aspectos.json", "utf8"), "both copies of the template are the same");
  for (const a of qa.valor.aspectos) assert.ok(resolver(a.id, { casa, mundo: [] }, OK_ARCHIVOS), a.id);
});
