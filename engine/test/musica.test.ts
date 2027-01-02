// musica (PZ2): the music player, headless. The SERVER decides what plays and from which second, so the tests drive a real Instance:
// the file is read with each wrong line left out with its reason; a person who arrives late is told the second the others are at;
// pause keeps the place and resume goes on from it; only who directs or rules may play or pause for everybody; a world without
// altavoces.json is off (no state, no events, nothing sent, the simulation fingerprint unchanged); the Features switch (who may, the
// file, off, back on); the world's file travels in the zip as every entorno/*.json does; the page's pure helpers (where in the track, which
// speakers are heard from here). The sound itself (the `<audio>` element, the bus gain) is the browser leg tools/e2e-piernas/musica.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { TOPES_MB } from "../packages/net/src/ficheros.ts";
import { conMundo } from "../features/mundo.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { crearDirector } from "../features/director/server.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { crearBaculo } from "../features/baculo/server.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { ALTAVOCES_MAX, PISTA_MAX_MB, PISTA_RE, RADIO_MAX_M, TICK_HZ as TICK_HZ_DECL, musica } from "../features/musica/feature.ts";
import { crearMusica, leerAltavoces, posicionMs, textoEstado } from "../features/musica/server.ts";
import { crearCliente, caja, MODELO_CAJA } from "../features/musica/client.ts";
import { TICK_HZ as TICK_HZ_PISTA, enPista, posicionS, seOye } from "../features/musica/pista.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { NO_PUEDE } from "../features/interruptor.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const ADMIN = "codigo-de-administracion-largo";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const PISTA = `${sha("pista-uno")}.mp3`, PISTA2 = `${sha("pista-dos")}.ogg`;
type Alt = { id?: string; pista?: unknown; x?: number; z?: number; [k: string]: unknown };
const ALT: Alt[] = [{ id: "a1", nombre: "Altavoz del patio", pista: PISTA, titulo: "Canción de prueba", credito: "CC0", x: 10, z: 10, radio: 20 }];

/** A headless world: n people with the music page; speakers from `altavoces` (null = no altavoces.json). `activos` = the files the world holds. */
function mundo(n: number, o: { altavoces?: Alt[] | null; archivos?: Map<string, unknown>; activa?: boolean; activos?: string[] } = {}) {
  const archivos = o.archivos ?? new Map<string, unknown>();
  const log: string[] = [], reloj = { ms: Date.parse("2026-12-10T12:00:00Z") };
  let tics = 0;                                 // the server's ticks so far (the pages' own clocks follow real time, which a fast test does not)
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), ahora: () => reloj.ms, log: (l) => log.push(l) });
  const altavoces = o.altavoces === undefined ? ALT : o.altavoces;
  const activos = new Set(o.activos ?? [PISTA, PISTA2]);
  const leido = archivos.get("altavoces.json") ? leerAltavoces(archivos.get("altavoces.json")) : altavoces ? leerAltavoces({ activa: o.activa, altavoces }) : null;
  const inst: Instance = new Instance({ seed: 1, capacity: 32, k: 50, snapshotEvery: 2, features: [chatServer, crearEntorno({ schema: "numinia-engine/entorno@1", suelo: { tipo: "hierba" } }), crearDirector({ escenas: [] }), crearBaculo(null), crearMusica(leido?.valor ?? null, io), roles.part], log: (l) => log.push(l), identitySign: sign, puede: (who, accion) => roles.puede(who, accion), activo: (h, ext) => activos.has(`${h}.${ext}`) });
  const gente: Gente[] = [];
  const unirse = () => {
    const i = gente.length, t = inst.join(i), c = crearChat(() => reloj.ms), p = crearCliente();
    const vistas: string[] = [], etiquetas: string[] = [], eventos: { e: string; m: Record<string, unknown> }[] = [];
    const s = new ClientSession(t, { features: [c.part, p.parts[0]], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, place: (k, v) => { vistas.push(`${k}:${v ? "puesto" : "quitado"}`); }, tag: (k, v) => { etiquetas.push(`${k}:${v ? `${v.text}|${v.sub}` : "quitado"}`); } } });
    s.features.tap((f, e, m) => { if (f === "musica") eventos.push({ e, m: m as Record<string, unknown> }); });
    const g = { t, s, chat: c.chat, p, vistas, etiquetas, eventos };
    gente.push(g); return g;
  };
  type Gente = { t: ReturnType<Instance["join"]>; s: ClientSession; chat: ReturnType<typeof crearChat>["chat"]; p: ReturnType<typeof crearCliente>; vistas: string[]; etiquetas: string[]; eventos: { e: string; m: Record<string, unknown> }[] };
  const pump = (ticks = 2) => { for (let k = 0; k < ticks; k++) { for (const c of gente) { c.t.flush(); c.s.tick(0, 0); } inst.tick(); tics++; for (const c of gente) c.t.flush(); reloj.ms += 1000 / TICK_HZ; } };
  for (let i = 0; i < n; i++) unirse();
  pump(3);                                    // the entities exist after the first ticks
  const ir = (p: Gente, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const decir = (p: Gente, texto: string) => { assert.deepEqual(p.chat.decir(texto), { ok: true }, texto); pump(TICK_HZ + 2); };
  /** The second of the track the world is at for this person, from the server's tick (the page's real clock is `session.relojServidorMs`, measured in the browser leg). */
  const pos = (p: Gente, id = "a1") => posicionS(p.p.musica.uno(id)!, (tics * 1000) / TICK_HZ);
  return { inst, gente, pump, ir, decir, unirse, pos, log, archivos, roles, leido };
}
const direccion = (W: ReturnType<typeof mundo>, p: ReturnType<typeof mundo>["gente"][number]) => { W.decir(p, `/dueño ${ADMIN}`); };

test("musica: the declaration meets the plug's rules, is in both lists and its caps are the upload door's", () => {
  assert.deepEqual(musica.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "musica"));
  assert.ok(paginas.some((f) => f.feature.id === "musica"));
  assert.equal(PISTA_MAX_MB, TOPES_MB.mp3);
  assert.equal(PISTA_MAX_MB, TOPES_MB.ogg);
  assert.ok(RADIO_MAX_M < 64, "a speaker is heard only where its state reaches (64 m)");
  assert.ok(PISTA_RE.test(PISTA) && PISTA_RE.test(PISTA2));
  for (const mala of [`${sha("x")}.wav`, `${sha("x")}.opus`, `${sha("x")}.mp4`, `${sha("x")}.OGG`, `${sha("x").slice(1)}.mp3`, `../${PISTA}`, `${PISTA}x`]) assert.ok(!PISTA_RE.test(mala), mala);
});

test("altavoces.json: a wrong line is left out with its reason and how to fix it; the rest is used; no file = off", () => {
  assert.equal(leerAltavoces(undefined), null, "no file, no speakers");
  const ok = leerAltavoces({ altavoces: [{ pista: PISTA, x: 1, z: 2 }, { id: "b", pista: PISTA2, x: 3, y: 1, z: 4, radio: 8, titulo: "Dos", credito: "Alguien (CC0)", bucle: false, sonando: false, volumen: 0.5 }, { id: "amb", pista: PISTA, ambiente: true }] })!;
  assert.deepEqual(ok.problemas, []);
  assert.equal(ok.valor.activa, true);
  assert.deepEqual(ok.valor.altavoces!.map((a) => [a.id, a.radio, a.bucle, a.sonando, a.volumen, a.ambiente]), [["a1", 20, true, true, 0.8, false], ["b", 8, false, false, 0.5, false], ["amb", 20, true, true, 0.8, true]]);
  const ko = leerAltavoces({ altavoces: [{ pista: `${sha("w")}.wav`, x: 1, z: 1 }, { pista: "cancion.mp3", x: 1, z: 1 }, { id: "malo id!", pista: PISTA, x: 1, z: 1 }, { id: "r", pista: PISTA, x: 1, z: 1, radio: 99 }, { id: "q", pista: PISTA, x: 1 }, { id: "v", pista: PISTA, x: 1, z: 1, volumen: 3 }, { id: "z", pista: PISTA, x: 1, z: 1, bucle: "si" }, { id: "f", pista: PISTA, x: 5, z: 5 }, { id: "f", pista: PISTA, x: 6, z: 6 }, { id: "y", pista: PISTA, x: 1, z: 1, y: 9999 }] })!;
  assert.deepEqual(ko.valor.altavoces!.map((a) => a.id), ["f"]);
  const t = ko.problemas.join("\n");
  assert.match(t, /altavoces\[0\]\.pista.*"<sha256>\.ogg" o "<sha256>\.mp3"/);
  assert.match(t, /sha256sum/);
  assert.match(t, /no vale/);
  assert.match(t, /radio: de 2 a 60 metros/);
  assert.match(t, /x y z en metros/);
  assert.match(t, /volumen: de 0 a 1/);
  assert.match(t, /bucle: true/);
  assert.match(t, /repetido/);
  assert.match(t, /y: la altura/);
  assert.ok(ko.problemas.every((p) => p.startsWith("altavoces[")), ko.problemas.join("|"));
  // the shape itself
  assert.match(leerAltavoces([])!.problemas[0], /debe ser un objeto/);
  assert.match(leerAltavoces({ altavoces: 3 })!.problemas[0], /debe ser una lista/);
  assert.match(leerAltavoces({ activa: "si", altavoces: [] })!.problemas[0], /true o false/);
  // too many
  const muchos = leerAltavoces({ altavoces: Array.from({ length: ALTAVOCES_MAX + 3 }, (_, i) => ({ id: `s${i}`, pista: PISTA, x: i, z: 0 })) })!;
  assert.equal(muchos.valor.altavoces!.length, ALTAVOCES_MAX);
  assert.match(muchos.problemas.join("\n"), new RegExp(`como mucho ${ALTAVOCES_MAX}`));
  // long titles are cut, never thrown
  const largo = leerAltavoces({ altavoces: [{ pista: PISTA, x: 0, z: 0, titulo: "ñ".repeat(200), credito: "c".repeat(500) }] })!;
  assert.ok(new TextEncoder().encode(largo.valor.altavoces![0].titulo).length <= 80);
  assert.ok(new TextEncoder().encode(largo.valor.altavoces![0].credito).length <= 120);
});

test("musica: where in the track the world is — pure helpers agree (playing, paused, late, loop, end)", () => {
  assert.equal(posicionMs({ sonando: true, desde: 100, quieto: 0 }, 160), 3000, "60 ticks at 20 Hz = 3 s");
  assert.equal(posicionMs({ sonando: true, desde: 100, quieto: 0 }, 90), 0, "never negative");
  assert.equal(posicionMs({ sonando: false, desde: 100, quieto: 4500 }, 999), 4500);
  assert.equal(posicionS({ sonando: true, desde: 100, quieto: 0 }, 8000), 3, "clock 8 s = tick 160");
  assert.equal(posicionS({ sonando: true, desde: 100, quieto: 0 }, null), 0, "no clock yet: the start, never NaN");
  assert.equal(posicionS({ sonando: false, desde: 0, quieto: 2500 }, null), 2.5);
  assert.deepEqual(enPista(23, 10, true), { t: 3, fin: false }, "a loop wraps");
  assert.deepEqual(enPista(7, 10, false), { t: 7, fin: false });
  assert.deepEqual(enPista(23, 10, false), { t: 10, fin: true }, "no loop: over");
  assert.deepEqual(enPista(5, 0, true), { t: 5, fin: false }, "length not known yet");
  assert.deepEqual(enPista(5, Number.NaN, true), { t: 5, fin: false });
  const a = { ambiente: false, x: 10, z: 10, radio: 20 };
  assert.equal(seOye(a, { x: 10, z: 25 }), true);
  assert.equal(seOye(a, { x: 10, z: 31 }), false);
  assert.equal(seOye(a, { x: 10, z: 31 }, 2), true, "the margin keeps the edge from flickering");
  assert.equal(seOye(a, null), false);
  assert.equal(seOye({ ...a, ambiente: true }, null), true, "an ambient speaker is heard everywhere");
  const c = caja({ x: 3, y: 1, z: 4 });
  assert.deepEqual([c.model, c.x, c.z, c.sy], [MODELO_CAJA, 3, 4, 0.8]);
  assert.ok(Math.abs(c.y - 1.4) < 1e-9, "stands on its y");
  assert.deepEqual(textoEstado("Pista", "CC0", true), { es: "suena «Pista» (CC0)", en: 'playing "Pista" (CC0)' });
  assert.equal(textoEstado("Pista", "", false).es, "en pausa «Pista»");
});

test("musica: the world sees the speaker (card «Altavoz · suena …», cabinet, name over it) and is told when it starts", () => {
  const W = mundo(2);
  const [A, B] = W.gente;
  W.ir(A, 12, 12); W.ir(B, 14, 14);
  W.pump(6);
  const v = A.p.musica.uno("a1")!;
  assert.deepEqual([v.nombre, v.titulo, v.credito, v.sonando, v.bucle, v.ambiente, v.radio], ["Altavoz del patio", "Canción de prueba", "CC0", true, true, false, 20]);
  assert.ok(A.vistas.includes("musica:a1:puesto"), "the cabinet is drawn");
  assert.ok(A.etiquetas.some((e) => e === "musica:a1:Altavoz del patio|♪ Canción de prueba"), A.etiquetas.join("|"));
  // an agent reads a card, the same as a page (STD-050: it is text of the world)
  const ficha = JSON.stringify([...A.s.features.stateOf("musica").entries()]);
  assert.match(ficha, /"estado":"suena «Canción de prueba» \(CC0\)"/);
  assert.match(ficha, /"estadoEn":"playing \\"Canción de prueba\\" \(CC0\)"/);
  assert.equal(A.p.musica.activa(), true);
  assert.equal(A.p.musica.altavoces().length, 1);
});

test("musica: a person who arrives late starts where the others are (the server keeps when the track began)", () => {
  const W = mundo(1);
  const [A] = W.gente;
  W.ir(A, 12, 12);
  W.pump(TICK_HZ * 12);                       // the world has listened 12 s
  const B = W.unirse(); W.pump(3); W.ir(B, 11, 11);
  W.pump(6);
  const a = W.pos(A), b = W.pos(B);
  assert.ok(a > 11.5 && a < 13, `A is at ${a}`);
  assert.ok(Math.abs(a - b) < 0.35, `A at ${a}, the latecomer at ${b}`);
  W.pump(TICK_HZ * 5);
  assert.ok(Math.abs(W.pos(A) - W.pos(B)) < 0.35 && W.pos(B) > 16.5, `${W.pos(B)}`);
  // a loop: a 10 s track, 17 s in → second 7
  const p = W.pos(B);
  assert.ok(Math.abs(enPista(p, 10, true).t - (p % 10)) < 1e-9);
});

test("musica: pause keeps the place and resume goes on from it; the near are told, the far are not; an ambient speaker tells everybody", () => {
  const W = mundo(3, { altavoces: [...ALT, { id: "amb", pista: PISTA2, ambiente: true, titulo: "Ambiente", nombre: "Ambiente" }] });
  const [A, B, C] = W.gente;
  W.ir(A, 12, 12); W.ir(B, 20, 10); W.ir(C, 300, 300);
  W.pump(2);
  direccion(W, A);
  W.pump(TICK_HZ * 3);
  const antes = W.pos(A);
  assert.deepEqual(A.p.musica.parar("a1"), { ok: true }); W.pump(4);
  const q = A.p.musica.uno("a1")!;
  assert.equal(q.sonando, false);
  assert.ok(Math.abs(q.quieto / 1000 - antes) < 0.8, `paused at ${q.quieto / 1000}, it was at ${antes}`);
  assert.match(JSON.stringify([...B.s.features.stateOf("musica").entries()]), /"estado":"en pausa «Canción de prueba» \(CC0\)"/);
  const quieto = q.quieto;
  W.pump(TICK_HZ * 4);                         // 4 s in silence
  assert.equal(A.p.musica.uno("a1")!.quieto, quieto, "pausing does not creep");
  assert.deepEqual(A.p.musica.poner("a1"), { ok: true }); W.pump(4);
  const r = W.pos(A);
  assert.ok(Math.abs(r - quieto / 1000) < 0.5, `resumed at ${r}, paused at ${quieto / 1000}`);
  W.pump(TICK_HZ * 2);
  assert.ok(Math.abs(W.pos(B) - (quieto / 1000 + 2.2)) < 0.8, `${W.pos(B)}`);
  assert.deepEqual(A.p.musica.parar("a1"), { ok: true }); W.pump(2);
  // who was told: the near got pausa/suena for a1; C, 300 m away, only the ambient speaker's own
  const de = (g: typeof A, id: string) => g.eventos.filter((v) => v.m.cosa === id).map((v) => v.e);
  assert.deepEqual(de(B, "a1"), ["pausa", "suena", "pausa"]);
  assert.deepEqual(de(C, "a1"), [], "far from the speaker, nothing said");
  assert.equal(C.p.musica.uno("a1"), null, "its state does not even reach them");
  A.p.musica.parar("amb"); W.pump(3);
  assert.deepEqual(de(C, "amb"), ["pausa"], "an ambient speaker reaches the whole world");
  assert.equal(C.p.musica.uno("amb")!.ambiente, true);
  // asking for what is already so is told
  A.p.musica.parar("amb"); W.pump(3);
  assert.match(A.p.musica.estado.ultimoRechazo, /Ya está parada/);
  A.p.musica.poner("nada"); W.pump(3);
  assert.match(A.p.musica.estado.ultimoRechazo, /No hay un altavoz/);
  // "" = all of them
  assert.deepEqual(A.p.musica.poner(), { ok: true }); W.pump(3);
  assert.deepEqual(A.p.musica.altavoces().map((s) => s.sonando), [true, true]);
});

test("musica: only who directs or rules may play or pause for the whole world; everybody may mute it for themselves (never sent)", () => {
  const W = mundo(2);
  const [A, B] = W.gente;
  W.ir(A, 12, 12); W.ir(B, 12, 14);
  W.pump(4);
  const n = W.log.length;
  B.p.musica.parar("a1"); W.pump(3);
  assert.equal(B.p.musica.estado.ultimoRechazo, NO_PUEDE);
  assert.equal(A.p.musica.uno("a1")!.sonando, true, "still playing for everybody");
  B.p.musica.poner(); W.pump(3);
  assert.equal(B.p.musica.estado.ultimoRechazo, NO_PUEDE);
  assert.equal(B.eventos.filter((v) => v.e === "pausa").length, 0);
  assert.ok(!W.log.slice(n).some((l) => /para la música/.test(l)));
  // the local mute
  assert.equal(B.p.musica.silenciado(), false);
  B.p.musica.silenciar(true);
  assert.equal(B.p.musica.silenciado(), true);
  W.pump(3);
  assert.equal(A.p.musica.silenciado(), false, "mine, not the world's");
  assert.equal(A.p.musica.uno("a1")!.sonando, true);
  // a director can
  direccion(W, A);
  assert.equal(A.p.musica.interruptor.estado.puede, true);
  assert.deepEqual(A.p.musica.parar("a1"), { ok: true }); W.pump(3);
  assert.equal(B.p.musica.uno("a1")!.sonando, false);
  assert.match(W.log.join("\n"), /pa(ra|ro) la música|para la música \(a1\)/);
});

test("musica: with no altavoces.json the piece is off — no state, no events but who-may/on-off, nothing drawn, no work; the fingerprint is unchanged", () => {
  const W = mundo(2, { altavoces: null });
  const [A, B] = W.gente;
  W.pump(TICK_HZ * 2);
  assert.deepEqual(A.eventos.filter((v) => v.e !== "permiso" && v.e !== "encendido"), []);
  assert.equal(A.p.musica.altavoces().length, 0);
  assert.deepEqual(A.vistas.concat(A.etiquetas), []);
  assert.equal(A.p.musica.activa(), false);
  assert.deepEqual(A.p.musica.poner(), { ok: true }); W.pump(3);                   // a person asks anyway: refused, nothing changes
  assert.match(A.p.musica.estado.ultimoRechazo, /(Encender o apagar|apagada)/);
  assert.equal(B.p.musica.altavoces().length, 0);
  // the piece on the list changes nothing in the simulation
  const huella = (con: boolean) => {
    const lista = conMundo(con ? funciones : funciones.filter((f) => f.feature.id !== "musica"), (_f: string) => undefined, () => {});
    const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: lista, log: () => {}, identitySign: sign });
    const t = inst.join(0), s = new ClientSession(t, { identity: keeper(), features: paginas });
    for (let i = 0; i < 40; i++) { t.flush(); inst.tick(); t.flush(); }
    return { hash: inst.hash(), keys: [...s.features.stateOf("musica").keys()] };
  };
  const con = huella(true), sin = huella(false);
  assert.equal(con.hash, sin.hash);
  assert.deepEqual(con.keys, []);
});

test("musica: `activa: false` in the file keeps the speakers in the file but off; a track the world does not hold is said in the log, not played by a lie", () => {
  const W = mundo(1, { activa: false });
  W.pump(4);
  assert.equal(W.gente[0].p.musica.altavoces().length, 0);
  const V = mundo(1, { altavoces: [{ id: "x", pista: `${sha("no esta")}.mp3`, x: 1, z: 1 }] });
  V.pump(4);
  assert.match(V.log.join("\n"), /el altavoz «x» nombra .*no está en los ficheros del mundo/);
  assert.equal(V.gente[0].p.musica.uno("x")!.sonando, true, "it still tells the truth about what the file says; the page finds no file and stays silent");
});

test("interruptor musica: only who directs or rules may flip it; off removes the speakers and keeps them in the file; on again, they are back; no speakers → says how to add them", () => {
  const W = mundo(3);
  const [A, B, C] = W.gente;
  W.ir(A, 12, 12); W.ir(B, 40, 40); W.ir(C, 12, 14);
  W.pump(4);
  B.p.musica.interruptor.poner(false); W.pump(3);
  assert.match(B.p.musica.interruptor.estado.ultimoRechazo, /Encender o apagar una pieza/);
  assert.equal(W.archivos.size, 0, "nothing written for someone who may not");
  W.decir(A, `/dueño ${ADMIN}`);
  assert.deepEqual(A.p.musica.interruptor.poner(false), { ok: true }); W.pump(4);
  const escrito = W.archivos.get("altavoces.json") as { schema: string; activa: boolean };
  assert.equal(escrito.schema, "numinia-engine/altavoces@1");
  assert.equal(escrito.activa, false);
  assert.equal(C.p.musica.altavoces().length, 0);
  assert.equal(C.p.musica.interruptor.activa(), false);
  assert.ok(C.vistas.some((v) => v === "musica:a1:quitado"), "the cabinet goes");
  assert.match(W.log.join("\n"), /apaga la música/);
  A.p.musica.interruptor.poner(false); W.pump(3);
  assert.match(A.p.musica.interruptor.estado.ultimoRechazo, /ya está apagada/);
  assert.deepEqual(A.p.musica.interruptor.poner(true), { ok: true }); W.pump(4);
  assert.equal(C.p.musica.altavoces().length, 1);
  assert.equal(C.p.musica.interruptor.activa(), true);
  assert.equal((W.archivos.get("altavoces.json") as { activa: boolean }).activa, true);
  // a world with the switch on but no speakers: it says how to add them (to the one who flipped it), and writes nothing else
  const V = mundo(1, { altavoces: null });
  const [D] = V.gente;
  V.decir(D, `/dueño ${ADMIN}`);
  D.p.musica.interruptor.poner(true); V.pump(4);
  assert.ok(D.eventos.some((v) => v.e === "aviso" && /altavoces\.json/.test(String(v.m.texto))), JSON.stringify(D.eventos));
  assert.equal(D.p.musica.altavoces().length, 0);
  assert.equal(D.p.musica.interruptor.activa(), true);
});

test("musica (R-1): a world whose ONLY change is altavoces.json plays where the file says, and its file travels in the world zip like every entorno file", async () => {
  const ficheros: Record<string, unknown> = { "altavoces.json": { altavoces: [{ id: "k", pista: PISTA, x: 4, z: 6, radio: 10, titulo: "Mi canción", nombre: "Mi altavoz" }] } };
  const log: string[] = [];
  const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: conMundo(funciones, (f) => ficheros[f], (l) => log.push(l)), log: (l) => log.push(l), identitySign: sign, activo: (h, e) => `${h}.${e}` === PISTA });
  const t = inst.join(0), puestos: string[] = [];
  const s = new ClientSession(t, { identity: keeper(), features: paginas, view: { label() {}, bounce() {}, lleva() {}, place: (k, p) => { if (p) puestos.push(`${k}@${p.x},${p.z}`); }, tag() {} } });
  for (let i = 0; i < 6; i++) { t.flush(); inst.tick(); t.flush(); }
  assert.deepEqual(puestos.filter((v) => v.startsWith("musica:")), ["musica:k@4,6"]);
  assert.equal(s.features.stateOf("musica").get("k")?.titulo, "Mi canción");
  assert.match(log.join("\n"), /musica: 1 altavoz/);
  assert.equal(log.filter((l) => /no está en los ficheros/.test(l)).length, 0, "the file is in the world: no complaint");
  const { PARTES } = await import("../packages/server/src/mundo-zip.ts");
  assert.ok((PARTES as readonly string[]).includes("entorno"), "entorno/*.json travels in the zip");
});

test("the page's copy of the tick rate is the declaration's and the simulation's", () => {
  assert.equal(TICK_HZ_PISTA, TICK_HZ_DECL, "features/musica/pista.ts TICK_HZ must equal feature.ts TICK_HZ");
  assert.equal(TICK_HZ_DECL, TICK_HZ, "feature.ts TICK_HZ must equal the simulation's");
});
