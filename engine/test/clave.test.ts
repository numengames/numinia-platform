// clave (C03): a question with a written answer, checked on the server against salted hashes. Headless: in-memory world,
// pages pumped by 20 Hz ticks. Covers the normalisation, the file, the check, the wait, the two doors (a dialogue option and
// a lock of method `palabra`) and that no answer ever reaches a page or a card.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { clave as claveDecl, leerClaves, INTENTOS_MAX, ESPERA_S } from "../features/clave/feature.ts";
import { crearClave } from "../features/clave/server.ts";
import { crearCliente as clienteClave } from "../features/clave/client.ts";
import { normalizar } from "../features/clave/normalizar.ts";
import { crearCerradura } from "../features/cerradura/server.ts";
import { crearCliente as clienteCerradura } from "../features/cerradura/client.ts";
import { sellar } from "../features/cerradura/sello.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente as clienteMisiones } from "../features/misiones/client.ts";
import { leerPnj } from "../features/misiones/formato.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { carpeta } from "./util/tmp.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (id: string): GuestKeeper => ({ load: () => id, save: () => {} });
const hashes = (...respuestas: string[]) => respuestas.map((r) => sellar(normalizar(r), undefined, 50)); // few rounds: a test, not a world
const CLAVES = [
  { id: "guide", es: "¿Qué mecanismo aprende del pasado?", en: "Which mechanism learns from the past?", hash: hashes("modelo", "el modelo", "model") },
  { id: "console-1", es: "Teclea la palabra", en: "Type the word", hash: hashes("avatar") },
];
const PNJ = { formato: "pnj@1", id: "guide", nombre: "Guide", posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: "hola" }], nodos: {
  hola: { texto: "Answer me.", opciones: [{ texto: "Write the answer", responde: "guide", accion: { tipo: "dar_mision", mision: "m1" }, ir: "ok", ir_fallo: "no" }, { texto: "Bye", accion: { tipo: "despedir" } }] },
  ok: { texto: "Right.", opciones: [{ texto: "Bye", accion: { tipo: "despedir" } }] },
  no: { texto: "Not that.", opciones: [{ texto: "Bye", accion: { tipo: "despedir" } }] } } } };
const MIS = { formato: "mision@1", id: "m1", titulo: "Seed", descripcion: "d", textos: { aceptada: "Go", completada: "End" }, pasos: [{ id: "p0", tipo: "llega_a", texto: "Go", x: 50, z: 50, lugar: "far" }] };

function mundo(ids: string[]) {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, log: (l) => log.push(l), identitySign: sign, puede: () => true,
    features: [crearClave({ claves: CLAVES, idioma: "en" }), ...crearMisiones({ aventura: { misiones: [{ fichero: "m1.json", texto: JSON.stringify(MIS) }], pnj: [{ fichero: "guide.json", texto: JSON.stringify(PNJ) }], cosas: [] } }), crearCerradura({ idioma: "en" })] });
  const pages = ids.map((id, i) => {
    const t = inst.join(i), c = clienteClave(), l = clienteCerradura(), m = clienteMisiones();
    const s = new ClientSession(t, { identity: keeper(id), features: [c.part, l.part, ...m.parts], view: { label() {}, bounce() {}, place() {}, tag() {} } });
    return { t, s, c: c.clave, l: l.cerradura, m: m.misiones };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  pump(3);
  return { inst, pages, pump, log };
}

test("normalizar: accents, case, spaces, punctuation, emoji and NFC/NFD do not matter", () => {
  for (const v of ["modelo", " Módelo ", "MODELO!", "¿modelo?", "mo\u0301delo", "mód\u00e9lo".replace("d\u00e9", "de"), "  modelo  ", "modelo 🙂", "«modelo».", "\tmodelo\n"]) assert.equal(normalizar(v), "modelo", JSON.stringify(v));
  assert.equal(normalizar("El   Modelo, predictivo!"), "el modelo predictivo");
  assert.equal(normalizar("Ñandú"), "nandu");
  assert.equal(normalizar("日本語 テスト"), "日本語 テスト");
  assert.equal(normalizar("¿¡!?"), "");
  assert.equal(normalizar(undefined), "");
});

test("claves.json: a clear answer is refused with how to fix it; seals are accepted; the question falls back to the other language", () => {
  const ok = leerClaves({ schema: "numinia-engine/claves@1", claves: [{ id: "a", pregunta: { es: "¿Qué?" }, hash: hashes("x") }] });
  assert.deepEqual(ok.problemas, []);
  assert.deepEqual([ok.valor[0].es, ok.valor[0].en], ["¿Qué?", "¿Qué?"]);
  const mal = leerClaves({ claves: [{ id: "a", pregunta: { es: "q" }, hash: ["modelo"] }, { id: "B!", pregunta: { es: "q" }, hash: hashes("x") }, { id: "c", pregunta: {}, hash: hashes("x") }, { id: "d", pregunta: { en: "q" }, hash: [] }] });
  assert.equal(mal.valor.length, 0);
  assert.match(mal.problemas[0].message, /no van en claro.*clave-hash/);
  assert.equal(mal.problemas.length, 4);
  assert.deepEqual(leerClaves(undefined), { valor: [], problemas: [] });
});

test("clave: the declaration is valid and both lists carry it", () => {
  assert.deepEqual(claveDecl.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "clave") && paginas.some((f) => f.feature.id === "clave"));
});

test("clave: right answer (any accepted form) → acierto; wrong → fallo; the solution is nowhere a page can read", () => {
  const W = mundo(["ana"]); const [A] = W.pages;
  assert.deepEqual(A.c.preguntas().map((p) => p.id), ["console-1", "guide"]);
  assert.equal(A.c.pregunta("guide", "es"), "¿Qué mecanismo aprende del pasado?");
  assert.equal(A.c.pregunta("guide", "en"), "Which mechanism learns from the past?");
  A.c.responder("guide", "dato"); W.pump();
  assert.equal(A.c.estado.ultimoFallo, "That is not it.");
  assert.equal(A.c.estado.ultimoAcierto, "");
  for (const bien of ["Módelo ", "EL MODELO!", "Model"]) { A.c.estado.ultimoAcierto = ""; A.c.responder("guide", bien); W.pump(40); assert.equal(A.c.estado.ultimoAcierto, "guide", bien); }
  const visto = JSON.stringify([[...A.s.features.stateOf("clave").keys()].map((k) => A.s.features.stateOf("clave").get(k)), A.s.features.cards(), A.s.features.log]);
  assert.ok(!/modelo|model\b|avatar|s1\$/i.test(visto.replace(/Which mechanism learns from the past\?|¿Qué mecanismo aprende del pasado\?/g, "")), "no answer, no hash on any page");
});

test("clave: empty text is not a try; an unknown clave is refused", () => {
  const W = mundo(["ana"]); const [A] = W.pages;
  A.c.responder("guide", " ¿!? "); W.pump();
  assert.match(A.c.estado.ultimoRechazo, /Write an answer/);
  A.c.responder("nada", "x"); W.pump();
  assert.match(A.c.estado.ultimoRechazo, /no question/);
  A.c.responder("guide", "x".repeat(70)); W.pump(); // longer than the field: the plug refuses it, never a hash
  assert.equal(A.c.estado.ultimoAcierto, "");
});

test(`clave: ${INTENTOS_MAX} wrong tries in a row → ${ESPERA_S} s wait for that person only; right answer clears the count`, () => {
  const W = mundo(["ana", "beto"]); const [A, B] = W.pages;
  for (let i = 0; i < INTENTOS_MAX; i++) { A.c.responder("guide", `no${i}`); W.pump(25); } // 1/s rate: pump a second between tries
  assert.equal(A.c.estado.ultimaEspera, ESPERA_S);
  assert.match(A.c.estado.ultimoFallo, new RegExp(`${ESPERA_S} s`));
  A.c.responder("guide", "modelo"); W.pump(25);
  assert.match(A.c.estado.ultimoRechazo, /Wait a little/, "even the right answer waits");
  assert.equal(A.c.estado.ultimoAcierto, "");
  B.c.responder("guide", "modelo"); W.pump(25);
  assert.equal(B.c.estado.ultimoAcierto, "guide", "another person is not blocked");
  W.pump(ESPERA_S * 20 + 5);
  A.c.responder("guide", "modelo"); W.pump(25);
  assert.equal(A.c.estado.ultimoAcierto, "guide", "after the wait it works");
});

test("lock of method `palabra`: a right answer opens it for everyone; the wrong ones and the verb `abrir` do not", () => {
  const W = mundo(["ana", "beto"]); const [A, B] = W.pages;
  A.l.poner({ id: "door-1", metodo: "palabra", clave: "console-1", nombre: "Door", x: 3, z: 3, evento: "door-open" }); W.pump();
  assert.deepEqual(A.l.cerradura("door-1"), { id: "door-1", metodo: "palabra", abierta: false, nombre: "Door", x: 3, y: 0, z: 3, evento: "door-open", clave: "console-1" });
  A.l.poner({ id: "bad", metodo: "palabra", clave: "", nombre: "x", x: 0, z: 0 }); W.pump();
  assert.match(A.l.estado.ultimoRechazo, /clave: the id/);
  B.l.abrir("door-1", "1234"); W.pump();
  assert.match(B.l.estado.ultimoRechazo, /writing the right word/);
  B.c.responder("console-1", "persona"); W.pump(25);
  assert.equal(A.l.cerradura("door-1")!.abierta, false);
  B.c.responder("console-1", "  ¡Avatar! "); W.pump(25);
  assert.equal(B.c.estado.ultimoAcierto, "console-1");
  assert.equal(B.l.estado.ultimaAbierta, "door-1");
  assert.equal(A.l.cerradura("door-1")!.abierta, true, "everyone sees it open");
});

test("dialogue door: an option with `responde` asks for the answer; right → its action and `ir`; wrong → `ir_fallo`", () => {
  const W = mundo(["ana"]); const [A] = W.pages;
  W.inst.sim.tf.cols.x[A.s.entity] = fx(1); W.inst.sim.tf.cols.z[A.s.entity] = fx(1); W.pump(12); // next to the guide
  let escrito = ""; A.m.alEscribe((pnj, clave) => { escrito = `${pnj}:${clave}`; });
  W.pump(3);
  A.m.hablar("guide"); W.pump(3);
  assert.equal(A.m.dialogo()?.texto, "Answer me.");
  A.m.elegir(1); W.pump(3);
  assert.equal(escrito, "guide:guide");
  assert.equal(A.m.libro().length, 0, "nothing is given before the answer");
  A.c.responder("guide", "nope"); W.pump(3);
  assert.equal(A.m.dialogo()?.texto, "Not that.");
  A.m.elegir(1); W.pump(3); // «Bye»
  A.m.hablar("guide"); W.pump(3);
  A.m.elegir(1); W.pump(25);
  A.c.responder("guide", "El modelo"); W.pump(25);
  assert.equal(A.m.dialogo()?.texto, "Right.");
  assert.deepEqual(A.m.libro().map((m) => m.id), ["m1"], "the right answer gave the quest");
});

test("dialogue door: a right answer with no conversation on that option does nothing to the quests", () => {
  const W = mundo(["ana"]); const [A] = W.pages;
  A.c.responder("guide", "modelo"); W.pump(25);
  assert.equal(A.c.estado.ultimoAcierto, "guide");
  assert.equal(A.m.libro().length, 0);
});

test("pnj@1: `responde` and `ir_fallo` are checked, with a path", () => {
  const sin = (op: Record<string, unknown>) => leerPnj({ ...PNJ, dialogo: { entradas: [{ nodo: "hola" }], nodos: { hola: { texto: "t", opciones: [{ texto: "x", ...op }] } } } });
  assert.ok(sin({ responde: "guide" }).ok);
  const a = sin({ responde: "Guide!" }); assert.ok(!a.ok && a.issues.some((i) => /responde/.test(i.path)));
  const b = sin({ ir_fallo: "hola" }); assert.ok(!b.ok && b.issues.some((i) => /ir_fallo/.test(i.path) && /solo vale con responde/.test(i.message)));
  const c = sin({ responde: "guide", ir_fallo: "nope" }); assert.ok(!c.ok && c.issues.some((i) => /ningún nodo/.test(i.message)));
});

test("tools/clave-hash.mjs: answers in, hashes out; creates and updates a file; the file reads back and checks", () => {
  const dir = carpeta("clave-");
  const lista = join(dir, "respuestas.txt"), destino = join(dir, "claves.json");
  writeFileSync(lista, "# accepted\nModelo\nel modelo!\n\nModel\n");
  const corre = (...args: string[]) => spawnSync(process.execPath, ["tools/clave-hash.mjs", ...args], { encoding: "utf8" });
  const r = corre("--id", "guide", "--es", "¿Qué?", "--en", "What?", "--respuestas", lista, "--en-fichero", destino);
  assert.equal(r.status, 0, r.stderr);
  const r2 = corre("--id", "other", "--es", "Otra", "--en", "Other", "word", "--en-fichero", destino);
  assert.equal(r2.status, 0, r2.stderr);
  const txt = readFileSync(destino, "utf8");
  assert.ok(!/modelo|word/i.test(txt), "no clear answer in the file");
  const leido = leerClaves(JSON.parse(txt));
  assert.deepEqual(leido.problemas, []);
  assert.deepEqual(leido.valor.map((c) => [c.id, c.hash.length]), [["guide", 3], ["other", 1]]);
  corre("--id", "guide", "--es", "¿Qué?", "--en", "What?", "solo", "--en-fichero", destino); // replaces, not duplicates
  assert.deepEqual(leerClaves(JSON.parse(readFileSync(destino, "utf8"))).valor.map((c) => [c.id, c.hash.length]), [["other", 1], ["guide", 1]]);
  const mal = corre("--id", "Guide!", "x");
  assert.equal(mal.status, 1); assert.match(mal.stderr, /--id/);
  const nada = corre("--id", "g", "--es", "q");
  assert.equal(nada.status, 1); assert.match(nada.stderr, /no accepted answer/);
});
