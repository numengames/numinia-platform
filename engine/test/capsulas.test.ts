// capsulas (CAP1): the box of capsules, headless. Every throw is the SERVER's: it picks the spot 5 m ahead of the person's own position, refuses
// (with a reason that says how to fix it) water, outside the world, somebody on the spot, another activity or object too near, a second
// capsule of the same person, a throw too soon and a world with too many; it unfolds the kit through the piece that owns it (fishing, darts),
// folds it on pickup, when its owner leaves and when the switch goes off, tells only the people near, and costs nothing while it is off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { clientPart } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { crearDirector } from "../features/director/server.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { crearBaculo } from "../features/baculo/server.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { crearPesca } from "../features/pesca/server.ts";
import { crearDardos } from "../features/dardos/server.ts";
import { crearNaturaleza } from "../features/naturaleza/server.ts";
import { DEFECTOS } from "../features/naturaleza/esquema.ts";
import { estanqueDe } from "../packages/relieve/src/relieve.ts";
import { pesca } from "../features/pesca/feature.ts";
import { dardos } from "../features/dardos/feature.ts";
import { PREFIJO_CAPSULA, esDeCapsula } from "../features/colocar.ts";
import { crearGanchos } from "../features/ganchos-capsulas.ts";
import type { Kit } from "../features/ganchos-capsulas.ts";
import { cercaDeObjeto, crearCapsulas, fondoDe, leerCapsulas } from "../features/capsulas/server.ts";
import { CAPSULAS_MAX, DISTANCIA_LANZAR_M, ENFRIA_TICKS, TIPOS, capsulas } from "../features/capsulas/feature.ts";
import { TEXTOS_CAPSULAS, textoCapsula } from "../features/capsulas/textos.ts";
import funciones from "../features/servidor.ts";
import { keeper } from "./util/base.ts";
import { codigo } from "./util/fuente.ts";

const sign = signer("una-clave-de-prueba-larga");
const ADMIN = "codigo-de-administracion-largo";
type Ev = { e: string; m: Record<string, unknown> };

/** A headless world: n people, fishing and darts (each with its kit in the shared hooks) and the box. `activa` undefined = no capsulas.json (off). */
function mundo(n: number, o: { activa?: boolean; porPersona?: number; idioma?: string; pesca?: boolean; dardos?: boolean; estanques?: unknown[]; capacidad?: number; archivos?: Map<string, unknown>; ganchos?: ReturnType<typeof crearGanchos>; naturaleza?: typeof DEFECTOS } = {}) {
  const archivos = o.archivos ?? new Map<string, unknown>();
  const log: string[] = [], reloj = { ms: Date.parse("2026-12-10T12:00:00Z") };
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const ganchos = o.ganchos ?? crearGanchos();
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), ahora: () => reloj.ms, log: (l) => log.push(l) });
  const partes = [chatServer, crearEntorno({ schema: "numinia-engine/entorno@1", suelo: { tipo: "hierba" } }), crearDirector({ escenas: [] }), crearBaculo(null),
    ...(o.naturaleza ? [crearNaturaleza(o.naturaleza)] : []),
    ...(o.pesca === false ? [] : [crearPesca({ sitios: (o.estanques ?? []) as never, ganchos, io })]),
    ...(o.dardos === false ? [] : [crearDardos({ sitios: [], ganchos, io })]),
    crearCapsulas({ activa: o.activa, porPersona: o.porPersona, idioma: o.idioma, ganchos, io }), roles.part];
  const inst: Instance = new Instance({ seed: 1, capacity: o.capacidad ?? 16, k: 50, snapshotEvery: 2, features: partes, log: (l) => log.push(l), identitySign: sign, puede: (who, accion) => roles.puede(who, accion) });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearChat(() => reloj.ms);
    const eventos: Ev[] = [], vistos: { f: string; e: string; m: Record<string, unknown> }[] = [];
    const s = new ClientSession(t, { features: [c.part, clientPart(capsulas, () => {}), clientPart(pesca, () => {}), clientPart(dardos, () => {})], identity: keeper(), view: { label() {}, bounce() {} } });
    s.features.tap((f, e, m) => { if (f === "capsulas") eventos.push({ e, m: m as Record<string, unknown> }); else vistos.push({ f, e, m: m as Record<string, unknown> }); });
    return {
      t, s, chat: c.chat, eventos,
      lanzar: (tipo: string, mira = 0) => s.features.send("capsulas", "lanzar", { tipo, mira }),
      recogerTodas: () => s.features.send("capsulas", "recogerTodas", {}),
      recoger: (id?: string) => s.features.send("capsulas", "recoger", id ? { id } : {}),
      encender: (activa: boolean) => s.features.send("capsulas", "encender", { activa }),
      /** The last event of this name, or undefined. */
      ultimo: (nombre: string) => [...eventos].reverse().find((v) => v.e === nombre)?.m,
      cuantos: (nombre: string) => eventos.filter((v) => v.e === nombre).length,
      /** The last event of another piece (pesca, dardos) this person was told, or undefined. */
      de: (pieza: string, nombre: string) => [...vistos].reverse().find((v) => v.f === pieza && v.e === nombre)?.m,
    };
  });
  const pump = (ticks = 2) => { for (let k = 0; k < ticks; k++) { for (const c of gente) { c.t.flush(); c.s.tick(0, 0); } inst.tick(); for (const c of gente) c.t.flush(); reloj.ms += 1000 / TICK_HZ; } };
  const poner = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const decir = (p: (typeof gente)[number], texto: string) => { assert.deepEqual(p.chat.decir(texto), { ok: true }, texto); pump(TICK_HZ + 2); };
  const sitios = (p: (typeof gente)[number], pieza: "pesca" | "dardos" | "capsulas") => [...p.s.features.stateOf(pieza).keys()];
  return { inst, gente, pump, poner, decir, sitios, log, archivos, roles, ganchos };
}

test("capsulas: the declaration meets the plug's rules (a spoken name per verb, a card, announced events), is in the server list and has no Math.random or Date", () => {
  assert.deepEqual(capsulas.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "capsulas"), "in features/servidor.ts");
  for (const f of ["feature.ts", "server.ts", "textos.ts", "../ganchos-capsulas.ts"]) {
    const src = codigo(`features/capsulas/${f}`);
    assert.equal(/Math\.random|Date\.now|new Date/.test(src), false, `${f}: the server decides, deterministically`);
  }
  assert.deepEqual([...TIPOS], ["estanque", "diana", "canasta"]);
});

test("capsulas: off by default — a throw is refused with the way to turn them on, nothing appears and the box is empty", () => {
  const W = mundo(1);
  const [A] = W.gente; W.pump(4);
  assert.equal(A.ultimo("encendido")?.activa, false);
  assert.deepEqual(A.lanzar("estanque"), { ok: true }); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /apagadas.*Funcionalidades/);
  assert.deepEqual([W.sitios(A, "capsulas"), W.sitios(A, "pesca"), W.sitios(A, "dardos")], [[], [], []]);
  assert.equal(A.cuantos("caja"), 0, "no box offered while it is off");
});

test("capsulas: a pond lands 5 m ahead of where the SERVER says you stand; the thrower and who is near are told, a far page is not", () => {
  const W = mundo(3, { activa: true });
  const [A, B, C] = W.gente; W.pump(4);
  W.poner(A, 30, 30); W.poner(B, 40, 45); W.poner(C, 300, 300); W.pump(2);
  assert.equal(A.ultimo("caja")?.tipos, "estanque,diana");
  assert.deepEqual(A.lanzar("estanque", 0), { ok: true }); W.pump(3);
  const d = A.ultimo("desplegada")!;
  assert.equal(d.tipo, "estanque");
  assert.ok(Math.abs(Number(d.x) - 30) < 0.02 && Math.abs(Number(d.z) - (30 + DISTANCIA_LANZAR_M)) < 0.02, `ahead along +z: ${d.x}, ${d.z}`);
  assert.deepEqual([Number(d.ox), Number(d.oz)], [30, 30], "the arc starts where the person is");
  assert.match(String(d.texto), /estanque de pesca/);
  const id = `${PREFIJO_CAPSULA}${A.s.entity}`;
  assert.equal(d.id, id);
  // the kit is a TEMPORARY pond site of fishing, next to the capsule's own card
  assert.deepEqual(W.sitios(A, "pesca"), [id]);
  assert.deepEqual(W.sitios(A, "capsulas"), [id]);
  const st = A.s.features.stateOf("pesca").get(id)!;
  assert.deepEqual([st.x, st.z], [d.x, d.z]);
  // the people near see it come, the far one does not hear of it
  assert.equal(B.cuantos("lanza"), 1);
  assert.equal(C.cuantos("lanza"), 0);
  assert.equal(C.cuantos("desplegada"), 0);
  assert.equal(A.cuantos("lanza"), 0, "the thrower hears `desplegada`, not `lanza`");
  assert.equal(A.ultimo("caja")?.fuera, "estanque");
  assert.deepEqual(W.sitios(C, "pesca"), [], "the far page's area of interest does not carry it");
});

test("capsulas: where you LOOK moves where it lands, never how far — the throw is always 5 m from the authoritative position", () => {
  const W = mundo(1, { activa: true });
  const [A] = W.gente; W.pump(4);
  for (const mira of [0, 45, 90, 135, 180, -90, -45]) {
    W.poner(A, 100, -100); W.pump(1);
    assert.deepEqual(A.lanzar("estanque", mira), { ok: true }); W.pump(2);
    const d = A.ultimo("desplegada")!;
    assert.ok(Math.abs(Math.hypot(Number(d.x) - 100, Number(d.z) + 100) - DISTANCIA_LANZAR_M) < 0.05, `mira ${mira}: ${d.x}, ${d.z}`);
    assert.deepEqual(A.recoger(), { ok: true }); W.pump(ENFRIA_TICKS + 2);
  }
  // 90 degrees is +x
  W.poner(A, 0, 0); W.pump(1); A.lanzar("diana", 90); W.pump(2);
  const e = A.ultimo("desplegada")!;
  assert.ok(Math.abs(Number(e.x) - DISTANCIA_LANZAR_M) < 0.02 && Math.abs(Number(e.z)) < 0.02, `${e.x}, ${e.z}`);
});

test("capsulas: one unfolded capsule per person, a short cooldown, and picking it up gives the activity back", () => {
  const W = mundo(2, { activa: true });
  const [A, B] = W.gente; W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 60, 60); W.pump(2);
  A.lanzar("estanque"); W.pump(3);
  assert.equal(A.cuantos("desplegada"), 1);
  A.lanzar("diana"); W.pump(3); // a second one, at once
  assert.match(String(A.ultimo("rechazado")?.motivo), /Ya tienes una cápsula fuera \(estanque\)/);
  assert.deepEqual(W.sitios(A, "dardos"), [], "the second never unfolded");
  // pick it up: the pond goes, the card goes
  assert.deepEqual(A.recoger(), { ok: true }); W.pump(3);
  assert.deepEqual([W.sitios(A, "pesca"), W.sitios(A, "capsulas")], [[], []]);
  assert.match(String(A.ultimo("plegada")?.texto), /vuelve a la caja/);
  assert.equal(A.ultimo("caja")?.fuera, "");
  // too soon after the last throw: refused; after the cooldown: fine
  A.lanzar("diana"); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /Espera un momento/);
  W.pump(ENFRIA_TICKS);
  A.lanzar("diana"); W.pump(3);
  assert.deepEqual(W.sitios(A, "dardos"), [`${PREFIJO_CAPSULA}${A.s.entity}`], "a dartboard capsule unfolds the same way");
  assert.equal(A.ultimo("desplegada")?.tipo, "diana");
  // nothing out to pick up: a reason, not silence
  B.recoger(); W.pump(3);
  assert.match(String(B.ultimo("rechazado")?.motivo), /No tienes ninguna cápsula fuera/);
});

test("capsulas: «you already have one out» names the kind in the world's language, never its id", () => {
  const W = mundo(1, { activa: true, idioma: "en" });
  const [A] = W.gente; W.pump(4);
  W.poner(A, 0, 0); W.pump(2);
  A.lanzar("estanque"); W.pump(3);
  A.lanzar("diana"); W.pump(3);
  const motivo = String(A.ultimo("rechazado")?.motivo);
  assert.match(motivo, /already have a capsule out \(pond\)/);
  assert.equal(/estanque|diana/.test(motivo), false, "no Spanish id inside an English sentence");
});

test("capsulas: the «no» cases — outside the world, somebody on the spot, another activity near — each says why and how to fix it, and leaves nothing behind", () => {
  const W = mundo(3, { activa: true, estanques: [{ id: "estanque", nombre: "Estanque", x: 203, z: 4, y: 0, radio: 3 }] });
  const [A, B, C] = W.gente; W.pump(4);
  // outside: 1998 + 5 is past the 2000 m the world holds
  W.poner(A, 1998, 0); W.poner(B, 500, 500); W.poner(C, 600, 600); W.pump(2);
  A.lanzar("estanque", 90); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /ya no hay mundo/);
  // somebody stands exactly where it would land
  W.pump(TICK_HZ); W.poner(A, 10, 10); W.poner(B, 10, 15); W.pump(2);
  A.lanzar("estanque", 0); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /Hay alguien justo donde caería/);
  // another activity (the world's own pond, here at 203, 4) less than 6 m from the landing
  W.pump(TICK_HZ); W.poner(A, 200, 4 - 5); W.poner(B, 500, 500); W.pump(2);
  A.lanzar("estanque", 0); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /otra actividad a menos de 6 m/);
  assert.deepEqual(W.sitios(A, "capsulas"), []);
  assert.equal(W.sitios(A, "pesca").some((k) => esDeCapsula(k)), false, "no pond of a capsule appeared");
  assert.equal(A.cuantos("desplegada"), 0);
  assert.equal(A.cuantos("rechazado"), 3, "each refusal said so, once");
  // a refused throw costs no cooldown: the same person throws at a free spot at once
  W.pump(TICK_HZ); W.poner(A, 0, 0); W.pump(2);
  A.lanzar("estanque", 0); W.pump(3);
  assert.equal(A.cuantos("desplegada"), 1);
});

test("capsulas: water — nothing unfolds on the nature's pond or within a step of it; the espacio base and a nature without a pond have none", () => {
  const nat = { ...DEFECTOS, semilla: 77, estanque: true };
  const e = estanqueDe(77, 200);
  assert.equal(fondoDe(undefined, nat).agua(e.x, e.z), true);
  assert.equal(fondoDe(undefined, { ...nat, estanque: false }).agua(e.x, e.z), false);
  assert.equal(fondoDe({ activa: true }, nat).agua(e.x, e.z), false, "the espacio base has no water");
  assert.equal(fondoDe(undefined, { ...nat, activa: false }).agua(e.x, e.z), false);
  assert.equal(fondoDe(undefined, undefined).agua(e.x, e.z), false, "a flat world has none");
  // in a world: standing in the pond, the capsule would land in it
  const W = mundo(1, { activa: true, naturaleza: nat });
  const [A] = W.gente; W.pump(4);
  W.poner(A, e.x - 3, e.z); W.pump(2);
  A.lanzar("estanque", 90); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /hay agua.*suelo firme/);
  assert.equal(A.cuantos("desplegada"), 0);
  assert.deepEqual([W.sitios(A, "pesca"), W.sitios(A, "capsulas")], [[], []]);
});

test("capsulas: objects the builder placed count — a solid one by its whole box, a small one by its centre (pure)", () => {
  assert.equal(cercaDeObjeto({ x: 0, z: 5 }, 0, 5), true);
  assert.equal(cercaDeObjeto({ x: 0, z: 5 }, 0, 7), false);
  const casa = { solido: true, bx0: -4, bx1: 4, bz0: 0, bz1: 10, x: 0, z: 5 };
  assert.equal(cercaDeObjeto(casa, 5, 5), true, "inside its margin");
  assert.equal(cercaDeObjeto(casa, 0, 11), true, "1 m from its wall is too near");
  assert.equal(cercaDeObjeto(casa, 0, 12), false);
  assert.equal(cercaDeObjeto({ x: Number.NaN, z: 0 }, 0, 0), false, "a broken entry never blocks the world");
});

test("capsulas: it folds back when its owner leaves, and the people near see it shrink", () => {
  const W = mundo(2, { activa: true });
  const [A, B] = W.gente; W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 15, 0); W.pump(2);
  A.lanzar("estanque"); W.pump(3);
  assert.equal(B.cuantos("lanza"), 1);
  assert.equal(B.s.features.stateOf("pesca").size, 1);
  W.inst.disconnect(A.s.entity); W.pump(4);
  assert.deepEqual([W.sitios(B, "pesca"), W.sitios(B, "capsulas")], [[], []], "no pond, no card");
  assert.equal(B.cuantos("pliega"), 1);
  assert.match(String(B.ultimo("pliega")?.texto), /recoge su cápsula/);
  // and the one who stays is free to throw: nothing of the leaver's is left holding the spot
  B.lanzar("estanque"); W.pump(3);
  assert.equal(B.cuantos("desplegada"), 1);
});

test("capsulas: the switch — only who directs may flip it, off folds every capsule, capsulas.json is written, on again", () => {
  const W = mundo(3, { activa: true });
  const [A, B, C] = W.gente; W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 30, 0); W.poner(C, 60, 0); W.pump(2);
  B.lanzar("estanque"); W.pump(3);
  C.encender(false); W.pump(3);
  assert.match(String(C.ultimo("rechazado")?.motivo), /Encender o apagar una pieza/);
  assert.equal(C.ultimo("rechazado")?.interruptor, true);
  assert.equal(W.archivos.size, 0, "nothing written for someone who may not");
  W.decir(A, `/dueño ${ADMIN}`);
  assert.equal(A.ultimo("permiso")?.encender, true);
  assert.equal(B.ultimo("permiso")?.encender, false);
  A.encender(false); W.pump(4);
  assert.deepEqual(W.archivos.get("capsulas.json"), { schema: "numinia-engine/capsulas@1", activa: false });
  assert.deepEqual(W.sitios(C, "capsulas"), [], "off folds what was out");
  assert.deepEqual(W.sitios(C, "pesca"), []);
  assert.match(String(B.ultimo("plegada")?.texto), /ya no está disponible/);
  assert.equal(C.ultimo("encendido")?.activa, false);
  B.lanzar("estanque"); W.pump(3);
  assert.match(String(B.ultimo("rechazado")?.motivo), /apagadas/);
  A.encender(true); W.pump(4);
  assert.equal((W.archivos.get("capsulas.json") as { activa: boolean }).activa, true);
  assert.equal(C.ultimo("encendido")?.activa, true);
  A.encender(true); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /ya están encendidas/);
  assert.match(W.log.join("\n"), /apaga las cápsulas/);
});

test("capsulas: a world without fishing offers no pond capsule — the box lists only what can unfold, and says why", () => {
  const W = mundo(1, { activa: true, pesca: false });
  const [A] = W.gente; W.pump(4);
  assert.equal(A.ultimo("caja")?.tipos, "diana");
  A.lanzar("estanque"); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /no tiene la pesca encendida/);
  const rara = A.lanzar("loro"); W.pump(3);
  assert.equal(rara.ok, false, "an unknown kind never even leaves the page: the wire counts only the known kinds");
  assert.equal(A.cuantos("rechazado"), 1);
  assert.equal(W.sitios(A, "pesca").length, 0);
});

test("capsulas: `caja` — a page that loaded late (or an AI) asks what the world says and gets the same answer the join gave: on or off, who may flip it, and (on) its box", () => {
  const W = mundo(1, { activa: true });
  const [A] = W.gente; W.pump(4);
  const antes = A.cuantos("caja"), antesEncendido = A.cuantos("encendido"), antesPermiso = A.cuantos("permiso");
  assert.deepEqual(A.s.features.send("capsulas", "caja", {}), { ok: true }); W.pump(3);
  assert.equal(A.cuantos("caja"), antes + 1);
  assert.deepEqual([A.ultimo("caja")?.tipos, A.ultimo("caja")?.fuera], ["estanque,diana", ""]);
  assert.deepEqual([A.cuantos("encendido"), A.cuantos("permiso")], [antesEncendido + 1, antesPermiso + 1], "the switch and the permission are told again: the row of a late page needs them");
  assert.equal(A.ultimo("encendido")?.activa, true);
  const W2 = mundo(1);
  const [B] = W2.gente; W2.pump(4);
  const cajasB = B.cuantos("caja"), encendidosB = B.cuantos("encendido");
  B.s.features.send("capsulas", "caja", {}); W2.pump(3);
  assert.equal(B.cuantos("caja"), cajasB, "off: no box");
  assert.equal(B.cuantos("encendido"), encendidosB + 1, "off: but it says so");
  assert.equal(B.ultimo("encendido")?.activa, false);
});

test("capsulas: a kit that refuses, or is busy, never leaves half a capsule — refused unfold leaves no card; a busy activity waits, who directs may fold it", () => {
  const ganchos = crearGanchos();
  let ocupada = false, plegados = 0;
  const sitios = new Set<string>();
  const kit: Kit = {
    tipo: "estanque", disponible: () => true, existe: (id) => sitios.has(id), ocupada: () => ocupada,
    desplegar: (p) => (rechazaKit ? { ok: false, texto: "no cabe" } : (sitios.add(p.id), { ok: true, y: p.y })), plegar: (id) => { if (sitios.delete(id)) plegados++; },
  };
  let rechazaKit = true;
  ganchos.poner(kit);
  const W = mundo(2, { activa: true, ganchos, pesca: false, dardos: false });
  const [A, B] = W.gente; W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 40, 0); W.pump(2);
  A.lanzar("estanque"); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /No he podido desplegar la cápsula: no cabe/);
  assert.deepEqual(W.sitios(A, "capsulas"), []);
  rechazaKit = false; W.pump(ENFRIA_TICKS);
  A.lanzar("estanque"); W.pump(3);
  assert.equal(sitios.size, 1);
  ocupada = true;
  A.recoger(); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /Alguien está usando la actividad/);
  assert.equal(sitios.size, 1, "still unfolded while somebody uses it");
  B.recoger(`${PREFIJO_CAPSULA}${A.s.entity}`); W.pump(3);
  assert.match(String(B.ultimo("rechazado")?.motivo), /de otra persona/, "somebody else's: not for just anyone");
  W.decir(B, `/dueño ${ADMIN}`);
  B.recoger(`${PREFIJO_CAPSULA}${A.s.entity}`); W.pump(3);
  assert.equal(plegados, 1, "who rules may fold a busy one: the piece ends what runs on it");
  assert.match(String(A.ultimo("plegada")?.texto), /Quien dirige ha plegado/);
});

test("capsulas: the real kits — you can fish at the pond you threw and play at the board you threw; folding either under you ends the cast and the turn, never half way", () => {
  const W = mundo(2, { activa: true });
  const [A, B] = W.gente; W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 40, 0); W.pump(2);
  W.decir(B, `/dueño ${ADMIN}`);
  const id = `${PREFIJO_CAPSULA}${A.s.entity}`;
  // the pond: A casts from the very spot it threw from (5 m from the middle of a pond of 4 m)
  A.lanzar("estanque"); W.pump(3);
  assert.deepEqual(A.s.features.send("pesca", "lanzar", { sitio: id }), { ok: true }); W.pump(3);
  assert.equal(A.de("pesca", "rechazado"), undefined, "the rod went out at the pond the capsule unfolded");
  assert.equal(A.s.features.stateOf("pesca").get(id)?.ocupado, true, "the pond is busy while the line is out");
  A.recoger(); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /Alguien está usando la actividad/, "the owner waits for the cast to end");
  assert.equal(W.sitios(A, "pesca").length, 1, "still unfolded");
  B.recoger(id); W.pump(3);
  assert.equal(A.de("pesca", "escape")?.motivo, "plegada", "the cast ends with its own reason, in words");
  assert.match(String(A.de("pesca", "escape")?.texto), /plegado de nuevo en su cápsula/);
  assert.deepEqual([W.sitios(A, "pesca"), W.sitios(A, "capsulas")], [[], []]);
  assert.match(String(A.ultimo("plegada")?.texto), /Quien dirige ha plegado/);
  // the board: the same
  W.pump(ENFRIA_TICKS);
  A.lanzar("diana"); W.pump(3);
  assert.equal(A.ultimo("desplegada")?.tipo, "diana");
  assert.deepEqual(A.s.features.send("dardos", "jugar", { sitio: id }), { ok: true }); W.pump(3);
  assert.equal(A.de("dardos", "rechazado"), undefined, "a turn started at the board the capsule unfolded");
  assert.equal(A.s.features.stateOf("dardos").get(id)?.ocupado, true, "the board is busy during the turn");
  A.recoger(); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /Alguien está usando la actividad/);
  B.recoger(id); W.pump(3);
  assert.equal(A.de("dardos", "fin")?.sitio, id, "the turn ended with its own `fin`");
  assert.deepEqual([W.sitios(A, "dardos"), W.sitios(A, "capsulas")], [[], []]);
  // and nothing stays busy or held: the box is whole, a new throw works
  W.pump(ENFRIA_TICKS);
  A.lanzar("estanque"); W.pump(3);
  assert.equal(A.ultimo("desplegada")?.tipo, "estanque");
  assert.equal(A.s.features.stateOf("pesca").get(id)?.ocupado, false, "a new pond is free");
});

test("capsulas: a world holds at most CAPSULAS_MAX at once", () => {
  const n = CAPSULAS_MAX + 2;
  const W = mundo(n, { activa: true, capacidad: n + 4 });
  W.pump(4);
  W.gente.forEach((p, i) => W.poner(p, i * 12 - 200, 0));
  W.pump(2);
  W.gente.forEach((p) => p.lanzar("estanque"));
  W.pump(4);
  const fuera = W.gente.filter((p) => p.cuantos("desplegada") === 1).length;
  assert.equal(fuera, CAPSULAS_MAX);
  const ultima = W.gente.find((p) => p.cuantos("desplegada") === 0 && p.cuantos("rechazado") > 0)!;
  assert.match(String(ultima.ultimo("rechazado")?.motivo), new RegExp(`ya tiene ${CAPSULAS_MAX} cápsulas`));
});

test("capsulas: what an agent or a screen reader gets — a card for the unfolded capsule with its place, in both languages", () => {
  const W = mundo(2, { activa: true });
  const [A, B] = W.gente; W.pump(4);
  W.poner(A, 0, 0); W.poner(B, 12, 0); W.pump(2);
  A.lanzar("diana", 90); W.pump(3);
  const c = B.s.features.cards().find((x) => x.feature === "capsulas");
  assert.ok(c, "a card");
  assert.match(c!.name, /^Cápsula de /);
  assert.match(String(c!.description), /Cápsula desplegada \(diana\).*recoger/);
  assert.ok(c!.at && Math.abs(c!.at.x - DISTANCIA_LANZAR_M) < 0.02);
  assert.match(String(c!.en?.description), /Unfolded capsule \(diana\).*picks it up/);
  // the throw is announced as text + sound to who is near, in the live region's words
  const dicho = B.s.features.announcements.map((a) => a.text).join(" | ");
  assert.match(dicho, /lanza una cápsula: se despliega una diana de dardos/);
});

test("capsulas: nothing a capsule does touches the simulation — the same fingerprint with the box on, off, thrown and folded", () => {
  const huella = (activa: boolean | undefined, acciones: boolean) => {
    const W = mundo(2, { activa });
    W.pump(4); W.poner(W.gente[0], 5, 5); W.poner(W.gente[1], 25, 25); W.pump(2);
    if (acciones) W.gente[0].lanzar("estanque");
    W.pump(3);
    if (acciones) W.gente[0].recoger();
    W.pump(60); // the same number of ticks either way: only what the box did differs
    return W.inst.hash();
  };
  assert.equal(huella(true, true), huella(undefined, false));
  assert.equal(huella(false, false), huella(undefined, false));
});

test("capsulas: nothing is saved — a pond capsule never reaches pesca.json, and the box's own state starts empty after a restart", () => {
  const archivos = new Map<string, unknown>();
  const W = mundo(1, { activa: true, archivos });
  const [A] = W.gente; W.pump(4);
  A.lanzar("estanque"); W.pump(3);
  assert.equal(A.cuantos("desplegada"), 1);
  W.pump(ENFRIA_TICKS); A.recoger(); W.pump(3);
  assert.equal(A.cuantos("plegada"), 1);
  for (const [k, v] of archivos) assert.equal(JSON.stringify(v).includes(PREFIJO_CAPSULA), false, `${k}: a capsule site is never written into the world's files`);
  assert.equal(esDeCapsula(`${PREFIJO_CAPSULA}7`), true);
  assert.equal(esDeCapsula("estanque"), false);
});

test("capsulas: capsulas.json — only `activa: true` turns it on; a wrong file is left off with its reason; no file = off", () => {
  assert.equal(leerCapsulas(undefined), null);
  assert.deepEqual(leerCapsulas({ activa: true }), { valor: { activa: true }, problemas: [] });
  assert.deepEqual(leerCapsulas({}), { valor: { activa: false }, problemas: [] });
  assert.equal(leerCapsulas({ activa: "si" })?.valor.activa, false);
  assert.match(leerCapsulas({ activa: "si" })!.problemas[0], /true o false/);
  assert.match(leerCapsulas([1])!.problemas[0], /objeto/);
});

test("capsulas: the words — Spanish and English have the same keys, every one says something, an unknown language reads English, `{x}` is filled", () => {
  const es = Object.keys(TEXTOS_CAPSULAS.es).sort(), en = Object.keys(TEXTOS_CAPSULAS.en).sort();
  assert.deepEqual(es, en);
  for (const k of es) { assert.ok(TEXTOS_CAPSULAS.es[k].length > (k.startsWith("tipo_") ? 3 : 8), k); assert.ok(TEXTOS_CAPSULAS.en[k].length > (k.startsWith("tipo_") ? 3 : 8), k); } // `tipo_*` are the kinds' names (a word), the rest are sentences
  assert.equal(textoCapsula("fr", "enfria", {}), TEXTOS_CAPSULAS.en.enfria);
  assert.equal(textoCapsula("es", "ya_tienes", { tipo: "diana" }), "Ya tienes una cápsula fuera (diana): recógela antes de lanzar otra.");
  assert.equal(textoCapsula("es", "no-existe"), "no-existe", "never empty");
  for (const k of es.filter((x) => /^(no_|agua|objeto|ya_tienes|enfria|demasiadas|en_uso|apagadas|sin_)/.test(x))) {
    assert.match(TEXTOS_CAPSULAS.es[k], /[:.]\s/, `${k}: says what stopped it and what to do`);
  }
});

test("capsulas (CAP2): `porPersona` lets a person keep several out; «pick up all» folds only THEIR capsules, never somebody else's", () => {
  const W = mundo(2, { activa: true, porPersona: 3 });
  const [A, B] = W.gente; W.pump(4);
  assert.equal(A.ultimo("caja")?.max, 3);
  W.poner(B, 200, 200); W.pump(2);
  const ids: string[] = [];
  for (const [x, tipo] of [[0, "estanque"], [20, "diana"], [40, "estanque"]] as const) {
    W.poner(A, x, 0); W.pump(ENFRIA_TICKS + 2);
    A.lanzar(tipo); W.pump(3);
    ids.push(String(A.ultimo("desplegada")?.id));
  }
  assert.deepEqual(ids, [`cap-${A.s.entity}`, `cap-${A.s.entity}-1`, `cap-${A.s.entity}-2`], "three distinct ids, the first as before");
  assert.equal(new Set(W.sitios(A, "capsulas")).size, 3);
  assert.equal(A.ultimo("caja")?.afuera, ids.map((id, k) => `${id}:${["estanque", "diana", "estanque"][k]}`).join(","));
  // a fourth is refused with the number, not with a kind
  W.poner(A, 60, 0); W.pump(ENFRIA_TICKS + 2); A.lanzar("diana"); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /Ya tienes 3 cápsulas fuera/);
  // B has one of their own; it must survive A's «pick up all»
  W.poner(B, 200, 200); W.pump(ENFRIA_TICKS + 2); B.lanzar("estanque"); W.pump(3);
  assert.equal(B.cuantos("desplegada"), 1);
  assert.deepEqual(A.recogerTodas(), { ok: true }); W.pump(3);
  assert.equal(A.cuantos("plegada"), 3);
  assert.equal(A.ultimo("caja")?.afuera, "");
  assert.deepEqual([W.sitios(A, "capsulas"), W.sitios(B, "capsulas")], [[], [`cap-${B.s.entity}`]], "only B's is left");
  assert.equal(B.cuantos("plegada"), 0, "B was not told anything about it");
  // nothing out: a reason, not silence
  A.recogerTodas(); W.pump(3);
  assert.match(String(A.ultimo("rechazado")?.motivo), /No tienes ninguna cápsula fuera/);
  // `recoger` with no id folds the last one thrown
  W.poner(A, 0, 0); W.pump(ENFRIA_TICKS + 2); A.lanzar("estanque"); W.pump(3);
  W.poner(A, 30, 0); W.pump(ENFRIA_TICKS + 2); A.lanzar("diana"); W.pump(3);
  A.recoger(); W.pump(3);
  assert.deepEqual(W.sitios(A, "capsulas"), [`cap-${A.s.entity}`], "the first stays, the last went");
});

test("capsulas (CAP2): the default is still ONE capsule per person, `recogerTodas` works with it, and a wrong `porPersona` is left at 1 with its reason", () => {
  const W = mundo(1, { activa: true });
  const [A] = W.gente; W.pump(4);
  assert.equal(A.ultimo("caja")?.max, 1);
  A.lanzar("estanque"); W.pump(3);
  assert.deepEqual(A.recogerTodas(), { ok: true }); W.pump(3);
  assert.deepEqual([W.sitios(A, "pesca"), W.sitios(A, "capsulas"), A.ultimo("caja")?.afuera], [[], [], ""]);
  assert.deepEqual(leerCapsulas({ activa: true, porPersona: 3 }), { valor: { activa: true, porPersona: 3 }, problemas: [] });
  for (const mal of [0, 4, 1.5, "2"]) {
    const r = leerCapsulas({ activa: true, porPersona: mal })!;
    assert.equal(r.valor.porPersona, undefined); assert.match(r.problemas[0], /porPersona/);
  }
});
