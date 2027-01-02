// trampolin (PZ1, PZ1B): the jump pad, headless. The launch is decided INSIDE the simulation step (sim 12; the owner's page runs the same step, see
// test/trampolin-prediccion.test.ts), so the tests drive a real Instance: stand on a pad → rise to the height the builder set (apex measured from the simulation, within ±10 %); a short cooldown and
// one launch per touch; nothing happens switched off; a world without pads keeps the simulation fingerprint; wrong lines in the file are
// left out with their reason; the Features switch (who may, the file, off, back on); landing from the tallest pad is not a fall that hurts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { GRAVITY, PAD_ENFRIA_TICKS, PADS_MAX, TICK_HZ, onFloor } from "../packages/sim/src/index.ts";
import { conMundo } from "../features/mundo.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { crearDirector } from "../features/director/server.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { crearBaculo } from "../features/baculo/server.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { ALTURA_MAX_M, ALTURA_MIN_M, ENFRIA_TICKS, GRAVEDAD_M_S2, PLATAFORMAS_MAX, trampolin } from "../features/trampolin/feature.ts";
import { crearTrampolin, leerTrampolines } from "../features/trampolin/server.ts";
import { crearCliente, losa, GROSOR_M } from "../features/trampolin/client.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const ADMIN = "codigo-de-administracion-largo";
type Pad = { id: string; x: number; z: number; radio?: number; altura?: number; y?: number };
const PADS: Pad[] = [{ id: "p1", x: 10, z: 10, radio: 1.2, altura: 5 }, { id: "p2", x: 30, z: 10, radio: 1.2, altura: 10 }];

/** A headless world: n people with the pad's page; pads from `plataformas` (null = no trampolines.json). */
function mundo(n: number, o: { plataformas?: Pad[] | null; archivos?: Map<string, unknown>; activa?: boolean } = {}) {
  const archivos = o.archivos ?? new Map<string, unknown>();
  const log: string[] = [], reloj = { ms: Date.parse("2026-12-10T12:00:00Z") };
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), ahora: () => reloj.ms, log: (l) => log.push(l) });
  const plataformas = o.plataformas === undefined ? PADS : o.plataformas;
  const leido = archivos.get("trampolines.json") ? leerTrampolines(archivos.get("trampolines.json")) : plataformas ? leerTrampolines({ activa: o.activa, plataformas }) : null;
  const inst: Instance = new Instance({ seed: 1, capacity: 32, k: 50, snapshotEvery: 2, features: [chatServer, crearEntorno({ schema: "numinia-engine/entorno@1", suelo: { tipo: "hierba" } }), crearDirector({ escenas: [] }), crearBaculo(null), crearTrampolin(leido?.valor ?? null, io), roles.part], log: (l) => log.push(l), identitySign: sign, puede: (who, accion) => roles.puede(who, accion) });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearChat(() => reloj.ms), p = crearCliente();
    const vistas: string[] = [], eventos: { e: string; m: Record<string, unknown> }[] = [];
    const s = new ClientSession(t, { features: [c.part, p.parts[0]], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, place: (k, v) => { vistas.push(`${k}:${v ? "puesto" : "quitado"}`); }, tag() {} } });
    s.features.tap((f, e, m) => { if (f === "trampolin") eventos.push({ e, m: m as Record<string, unknown> }); });
    return { t, s, chat: c.chat, p, vistas, eventos };
  });
  const pump = (ticks = 2) => { for (let k = 0; k < ticks; k++) { for (const c of gente) { c.t.flush(); c.s.tick(0, 0); } inst.tick(); for (const c of gente) c.t.flush(); reloj.ms += 1000 / TICK_HZ; } };
  const poner = (p: { s: ClientSession }, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); };
  const y = (p: { s: ClientSession }) => fxToFloat(inst.sim.tf.cols.y[p.s.entity]);
  const decir = (p: (typeof gente)[number], texto: string) => { assert.deepEqual(p.chat.decir(texto), { ok: true }, texto); pump(TICK_HZ + 2); };
  /** Stand on a pad and run `ticks`: the highest the feet reach and the ticks at which they left the ground. */
  const volar = (p: (typeof gente)[number], pad: Pad, ticks = 140) => {
    poner(p, pad.x, pad.z);
    let max = 0; const salidas: number[] = []; let enSuelo = true;
    for (let k = 0; k < ticks; k++) {
      pump(1);
      const h = y(p); if (h > max) max = h;
      const suelo = onFloor(inst.sim, p.s.entity);
      if (enSuelo && !suelo) salidas.push(k);
      enSuelo = suelo;
    }
    return { max, salidas };
  };
  return { inst, gente, pump, poner, y, decir, volar, log, archivos, roles };
}

test("trampolin: the declaration meets the plug's rules, is in both lists and its numbers match the simulation", () => {
  assert.deepEqual(trampolin.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "trampolin"));
  assert.ok(paginas.some((f) => f.feature.id === "trampolin"));
  assert.ok(Math.abs(GRAVEDAD_M_S2 - fxToFloat(GRAVITY) * TICK_HZ * TICK_HZ) < 0.01, "the pad gravity is the simulation one");
  assert.equal(ENFRIA_TICKS, PAD_ENFRIA_TICKS, "the cooldown the feature documents is the simulation's");
  assert.equal(PLATAFORMAS_MAX, PADS_MAX, "the simulation holds as many pads as the feature lists");
});

test("trampolines.json: a wrong line is left out with its reason and how to fix it; the rest is used; no file = off", () => {
  assert.equal(leerTrampolines(undefined), null, "no file, no pads");
  const ok = leerTrampolines({ plataformas: [{ id: "a", x: 1, z: 2 }, { x: 3, y: 1, z: 4, altura: 12, radio: 2, etiqueta: "Alta" }] })!;
  assert.deepEqual(ok.problemas, []);
  assert.deepEqual(ok.valor.plataformas, [
    { id: "a", x: 1, y: 0, z: 2, radio: 1.2, altura: 5, etiqueta: "Plataforma de salto 1" },
    { id: "p2", x: 3, y: 1, z: 4, radio: 2, altura: 12, etiqueta: "Alta" }]);
  const ko = leerTrampolines({ plataformas: [{ id: "a", x: 1 }, { id: "malo id!", x: 1, z: 1 }, { id: "b", x: 1, z: 1, altura: 0.5 }, { id: "c", x: 1, z: 1, altura: 26 }, { id: "d", x: 1, z: 1, radio: 9 }, { id: "e", x: 1, z: 1, altura: "alta" }, { id: "f", x: 5, z: 5 }, { id: "f", x: 6, z: 6 }] })!;
  assert.deepEqual(ko.valor.plataformas!.map((p) => p.id), ["f"]);
  const t = ko.problemas.join("\n");
  assert.match(t, /plataformas\[0\].*x y z/);
  assert.match(t, /no vale/);
  assert.match(t, new RegExp(`altura: de ${ALTURA_MIN_M} a ${ALTURA_MAX_M} metros`));
  assert.match(t, /radio: de/);
  assert.match(t, /repetido/);
  assert.equal(ko.problemas.filter((p) => /altura/.test(p)).length, 3, "0.5, 21 and «alta»");
  assert.deepEqual(leerTrampolines({})!.valor, { activa: true, plataformas: [] });
  assert.equal(leerTrampolines({ activa: false, plataformas: [] })!.valor.activa, false);
  assert.ok(leerTrampolines("hola")!.problemas.length);
  assert.ok(leerTrampolines({ activa: "si" })!.problemas.some((p) => /activa/.test(p)));
  const muchas = leerTrampolines({ plataformas: Array.from({ length: PLATAFORMAS_MAX + 3 }, (_, i) => ({ id: `q${i}`, x: i, z: 0 })) })!;
  assert.equal(muchas.valor.plataformas!.length, PLATAFORMAS_MAX);
  assert.match(muchas.problemas.join("\n"), new RegExp(`como mucho ${PLATAFORMAS_MAX}`));
});

test("trampolin: stepping on a pad throws you to the height it says, ±10 % (the apex is read from the simulation); people nearby are told", () => {
  for (const altura of [1, 3, 5, 10, 14, 20, 22, 24, ALTURA_MAX_M]) {
    const W = mundo(2, { plataformas: [{ id: "p1", x: 10, z: 10, altura }] });
    const [A, B] = W.gente;
    W.pump(3); W.poner(B, 12, 10); // B watches from 2 m
    const r = W.volar(A, { id: "p1", x: 10, z: 10 });
    assert.ok(r.max >= altura * 0.9 && r.max <= altura * 1.1, `a ${altura} m pad: the apex was ${r.max.toFixed(2)} m`);
    assert.ok(r.salidas.length >= 1, "left the ground");
    assert.equal(A.eventos.filter((v) => v.e === "lanzado").length >= 1, true, "A is told");
    assert.equal(A.eventos.find((v) => v.e === "lanzado")!.m.altura, altura);
    const visto = B.eventos.find((v) => v.e === "lanza");
    assert.ok(visto, "B, 2 m away, sees A fly");
    assert.equal(visto!.m.quien, A.s.entity);
    assert.equal(visto!.m.cosa, "p1");
    assert.equal(A.eventos.some((v) => v.e === "lanza"), false, "A is not told twice (the notice to the person says it)");
  }
});

test("trampolin: the apex follows the height the builder sets — two pads, two heights, the taller one goes higher", () => {
  const W = mundo(2);
  const [A, B] = W.gente;
  W.pump(3);
  const a = W.volar(A, PADS[0]), b = W.volar(B, PADS[1]);
  assert.ok(a.max > 4.5 && a.max < 5.5, `5 m pad → ${a.max.toFixed(2)}`);
  assert.ok(b.max > 9 && b.max < 11, `10 m pad → ${b.max.toFixed(2)}`);
});

test("trampolin: one launch per touch — a short cooldown, and no new launch until the feet have left and returned to the ground", () => {
  const W = mundo(1, { plataformas: [{ id: "p1", x: 10, z: 10, altura: 2 }] });
  const A = W.gente[0];
  W.pump(3);
  const r = W.volar(A, { id: "p1", x: 10, z: 10 }, 200);
  // 2 m up and down takes ~1.3 s (26 ticks): in 200 ticks the person lands on the pad again and bounces, but never twice in a row from the ground
  assert.ok(r.salidas.length >= 2, `bounces on landing: ${r.salidas.length}`);
  for (let i = 1; i < r.salidas.length; i++) assert.ok(r.salidas[i] - r.salidas[i - 1] >= ENFRIA_TICKS, `the gap ${r.salidas[i] - r.salidas[i - 1]} ticks`);
  const lanzados = A.eventos.filter((v) => v.e === "lanzado").length;
  assert.ok(lanzados < r.salidas.length, "the notice is said at most every 3 s (bouncing does not flood a screen reader)");
  assert.ok(A.eventos.every((v) => v.e !== "lanza"));
});

test("trampolin: who walks past (not on) a pad, who stands above it, and who is seated or reading is not thrown", () => {
  const W = mundo(2);
  const [A, B] = W.gente;
  W.pump(3);
  W.poner(A, 10 + 1.6, 10); // outside the 1.2 m radius
  W.pump(10);
  assert.equal(W.y(A), 0);
  assert.deepEqual(A.eventos.filter((v) => v.e === "lanzado"), []);
  // standing 1 m above the pad (a ledge over it) is not «on» it: a pad is touched with the feet
  W.poner(B, 10, 10); W.inst.sim.tf.cols.y[B.s.entity] = fx(1); // in the air
  W.pump(1);
  assert.equal(B.eventos.some((v) => v.e === "lanzado"), false);
});

test("trampolin: with no trampolines.json the piece is off — standing where a pad would be does nothing, no state, nothing drawn", () => {
  const W = mundo(1, { plataformas: null });
  const A = W.gente[0];
  W.pump(3);
  const r = W.volar(A, PADS[0], 40);
  assert.equal(r.max, 0);
  assert.deepEqual(A.eventos.filter((v) => v.e !== "permiso" && v.e !== "encendido"), []);
  assert.equal(A.p.trampolin.plataformas().length, 0);
  assert.deepEqual(A.vistas, []);
  assert.equal(A.p.trampolin.interruptor.activa(), false);
});

test("trampolin: `activa: false` in the file keeps the pads in the file but off — nobody is thrown", () => {
  const W = mundo(1, { activa: false });
  const A = W.gente[0];
  W.pump(3);
  assert.equal(W.volar(A, PADS[0], 40).max, 0);
  assert.equal(A.p.trampolin.plataformas().length, 0);
});

test("trampolin: a world without the file keeps the simulation fingerprint — the piece on the list changes nothing; a run with pads is repeatable", () => {
  const huella = (con: boolean) => {
    const lista = conMundo(con ? funciones : funciones.filter((f) => f.feature.id !== "trampolin"), (_f: string) => undefined, () => {});
    const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: lista, log: () => {}, identitySign: sign });
    const t = inst.join(0), s = new ClientSession(t, { identity: keeper(), features: paginas });
    for (let i = 0; i < 40; i++) { t.flush(); inst.tick(); t.flush(); }
    return { hash: inst.hash(), keys: [...s.features.stateOf("trampolin").keys()] };
  };
  const con = huella(true), sin = huella(false);
  assert.equal(con.hash, sin.hash);
  assert.deepEqual(con.keys, []);
  const corrida = () => { const W = mundo(1); W.pump(3); W.volar(W.gente[0], PADS[1], 100); return W.inst.hash(); };
  assert.equal(corrida(), corrida(), "bit for bit");
});

test("trampolin (R-1): a world whose ONLY change is trampolines.json shows the pads where the file says and throws whoever steps on one", () => {
  const ficheros: Record<string, unknown> = { "trampolines.json": { plataformas: [{ id: "a", x: 4, y: 0, z: 6, altura: 8, radio: 1.5, etiqueta: "Mi trampolín" }] } };
  const log: string[] = [];
  const inst = new Instance({ seed: 9, capacity: 8, k: 50, snapshotEvery: 2, features: conMundo(funciones, (f) => ficheros[f], (l) => log.push(l)), log: (l) => log.push(l), identitySign: sign });
  const t = inst.join(0), puestos: string[] = [];
  const s = new ClientSession(t, { identity: keeper(), features: paginas, view: { label() {}, bounce() {}, place: (k, p) => { if (p) puestos.push(`${k}@${p.x},${p.z},${p.sx}`); }, tag() {} } });
  for (let i = 0; i < 6; i++) { t.flush(); inst.tick(); t.flush(); }
  assert.deepEqual(puestos.filter((v) => v.startsWith("trampolin:")), ["trampolin:a@4,6,3"], "the slab is as wide as the pad");
  assert.equal(s.features.stateOf("trampolin").get("a")?.altura, 8);
  inst.sim.tf.cols.x[s.entity] = fx(4); inst.sim.tf.cols.z[s.entity] = fx(6);
  let max = 0;
  for (let i = 0; i < 100; i++) { t.flush(); s.tick(0, 0); inst.tick(); t.flush(); max = Math.max(max, fxToFloat(inst.sim.tf.cols.y[s.entity])); }
  assert.ok(max > 7.2 && max < 8.8, `${max}`);
  assert.ok(s.stats.corrections <= 6, `the page was corrected ${s.stats.corrections} times in a whole flight`);
  assert.match(log.join("\n"), /lanzado a 8 m \(a\)/);
  // and an agent reads it: a card per pad
  assert.match(JSON.stringify([...s.features.stateOf("trampolin").entries()]), /"altura":8/);
});

test("interruptor trampolin: only who directs or rules may flip it; first time with no pads one appears beside who turns it on and trampolines.json is written; off keeps them", () => {
  const W = mundo(3, { plataformas: null });
  const [A, B, C] = W.gente;
  W.pump(4);
  B.p.trampolin.interruptor.poner(true); W.pump(3);
  assert.match(B.p.trampolin.interruptor.estado.ultimoRechazo, /Encender o apagar una pieza/);
  assert.equal(W.archivos.size, 0, "nothing written for someone who may not");
  W.decir(A, `/dueño ${ADMIN}`);
  W.poner(A, 20, 5); W.poner(B, 40, 40); W.poner(C, 20, 30);
  W.pump(3);
  assert.deepEqual(A.p.trampolin.interruptor.poner(true), { ok: true }); W.pump(4);
  const escrito = W.archivos.get("trampolines.json") as { schema: string; activa: boolean; plataformas: { id: string; x: number; z: number; altura: number }[] };
  assert.equal(escrito.schema, "numinia-engine/trampolines@1");
  assert.equal(escrito.activa, true);
  assert.deepEqual([escrito.plataformas.length, escrito.plataformas[0].x, escrito.plataformas[0].z, escrito.plataformas[0].altura], [1, 22, 5, 5], "2 m beside who turned it on");
  assert.equal(C.p.trampolin.interruptor.activa(), true);
  assert.ok(C.vistas.some((v) => v.startsWith("trampolin:p1:puesto")));
  // C steps on it: thrown
  assert.ok(W.volar(C, { id: "p1", x: 22, z: 5 }, 60).max > 4.4);
  W.poner(C, 40, 40); W.pump(120); // C walks off and lands
  // off: no pads, nobody thrown, the pad stays in the file; on again: the same pad, no new one
  assert.deepEqual(A.p.trampolin.interruptor.poner(false), { ok: true }); W.pump(4);
  assert.equal(C.p.trampolin.plataformas().length, 0);
  assert.equal(C.p.trampolin.interruptor.activa(), false);
  assert.equal(W.volar(C, { id: "p1", x: 22, z: 5 }, 40).max, 0);
  assert.equal((W.archivos.get("trampolines.json") as { activa: boolean; plataformas: unknown[] }).activa, false);
  assert.equal((W.archivos.get("trampolines.json") as { plataformas: unknown[] }).plataformas.length, 1);
  assert.match(W.log.join("\n"), /apaga las plataformas de salto/);
  assert.deepEqual(A.p.trampolin.interruptor.poner(true), { ok: true }); W.pump(4);
  assert.equal(C.p.trampolin.plataformas().length, 1);
  assert.equal((W.archivos.get("trampolines.json") as { plataformas: unknown[] }).plataformas.length, 1);
  A.p.trampolin.interruptor.poner(true); W.pump(3);
  assert.match(A.p.trampolin.interruptor.estado.ultimoRechazo, /ya están encendidas/);
});

test("trampolin: from the tallest pad you come down to the ground, on your feet, and can walk — no fall damage, nothing stuck", () => {
  const W = mundo(1, { plataformas: [{ id: "p1", x: 10, z: 10, altura: 20 }] });
  const A = W.gente[0];
  W.pump(3);
  W.poner(A, 10, 10);
  let max = 0, aterrizo = -1;
  for (let k = 0; k < 400; k++) {
    W.pump(1);
    max = Math.max(max, W.y(A));
    if (k > 20 && aterrizo < 0 && onFloor(W.inst.sim, A.s.entity)) { aterrizo = k; W.poner(A, 20, 20); } // walk off before it bounces again
  }
  assert.ok(max > 18 && max < 22, `${max}`);
  assert.ok(aterrizo > 0 && aterrizo < 200, `landed at tick ${aterrizo}`);
  assert.equal(W.y(A), 0);
  assert.ok(onFloor(W.inst.sim, A.s.entity));
});

test("trampolin: leaving the world forgets the person; a hall of 32 pads fits", () => {
  const W = mundo(2, { plataformas: Array.from({ length: PLATAFORMAS_MAX }, (_, i) => ({ id: `q${i}`, x: i * 2 - 31, z: 10, altura: 3 })) });
  W.pump(3);
  assert.equal(W.gente[0].p.trampolin.plataformas().length, PLATAFORMAS_MAX);
  W.volar(W.gente[0], { id: "q4", x: -23, z: 10 }, 10);
  W.inst.disconnect(W.gente[0].s.entity);
  W.pump(10);
  assert.deepEqual(W.log.filter((l) => /trampolin.*(falló|error)/i.test(l)), [], "the server did not trip over the person who left");
  assert.ok(W.gente[1].p.trampolin.plataformas().length >= PLATAFORMAS_MAX - 2, "the others still see the pads near them");
});

test("trampolin: the slab is drawn flat over the pad, as wide as its diameter, its top 4 cm above the surface", () => {
  const l = losa({ x: 3, y: 2, z: 4, radio: 1.5 });
  assert.deepEqual([l.x, l.z, l.sx, l.sz, l.sy], [3, 4, 3, 3, GROSOR_M]);
  assert.ok(Math.abs(l.y + GROSOR_M / 2 - 2.04) < 1e-9);
});

// ---- height up to 25 m, opt-out of the generated slab, and a pad on a solid model's own surface ----
import { buildBvh } from "../packages/sim/src/bvh.ts";
import { createSim, spawnAvatar, step, setMesh, setPads, padsFrom, getBody, setBody, groundHeight, STEP_UP } from "../packages/sim/src/index.ts";

test("trampolines.json: `losa: false` keeps the pad but not its generated slab; default draws it; a non-boolean is left out with its reason", () => {
  const r = leerTrampolines({ plataformas: [{ id: "a", x: 1, z: 2 }, { id: "b", x: 3, z: 4, losa: false }, { id: "c", x: 5, z: 6, losa: true }, { id: "d", x: 7, z: 8, losa: "no" }] })!;
  assert.deepEqual(r.valor.plataformas!.map((p) => [p.id, p.losa]), [["a", undefined], ["b", false], ["c", undefined]], "only an explicit false is kept");
  assert.match(r.problemas.join("\n"), /plataformas\[3\]\.losa: true o false/);
  assert.equal(leerTrampolines({ plataformas: [{ id: "h", x: 1, z: 1, altura: ALTURA_MAX_M }] })!.problemas.length, 0, "the new maximum is accepted");
});

test("trampolin: a pad with `losa: false` is in the state (so the simulation has it) but its page draws no slab; the others still do", () => {
  const W = mundo(1, { plataformas: [{ id: "con", x: 10, z: 10, altura: 24 }, { id: "sin", x: 14, z: 10, altura: 20, losa: false } as Pad] });
  W.pump(6);
  const A = W.gente[0];
  assert.ok(A.vistas.includes("trampolin:con:puesto"), "the default pad is drawn");
  assert.ok(!A.vistas.some((v) => v.startsWith("trampolin:sin:puesto")), "the no-slab pad is not drawn");
  const r = W.volar(A, { id: "sin", x: 14, z: 10 });
  assert.ok(r.max >= 20 * 0.9 && r.max <= 20 * 1.1, `the no-slab pad still throws: ${r.max.toFixed(2)} m`);
});

test("trampolin: the page's value of `losa` survives the wire (state roundtrip) and `altura` 24 / 25 keep their exact 0.1 steps", () => {
  const W = mundo(1, { plataformas: [{ id: "a24", x: 10, z: 10, altura: 24 }, { id: "a25", x: 14, z: 10, altura: ALTURA_MAX_M, losa: false } as Pad] });
  W.pump(6);
  const est = W.gente[0].p.trampolin.plataformas() as { id: string; altura: number; losa: boolean }[];
  assert.equal(est.find((p) => p.id === "a24")!.altura, 24);
  assert.equal(est.find((p) => p.id === "a25")!.altura, ALTURA_MAX_M);
  assert.equal(est.find((p) => p.id === "a25")!.losa, false);
  assert.equal(est.find((p) => p.id === "a24")!.losa, true);
});

// A synthetic stand-in for a world's own launch pad model: a 0.35 m slab on a floor.
const U = 64; // 1/64 m units
const quad = (y: number, x0: number, z0: number, x1: number, z1: number): number[] => [x0 * U, y * U, z0 * U, x1 * U, y * U, z1 * U, x1 * U, y * U, z0 * U, x0 * U, y * U, z0 * U, x0 * U, y * U, z1 * U, x1 * U, y * U, z1 * U];
const cuboide = (h: number, s: number): number[] => [...quad(h, -s, -s, s, s),
  // four skirts: each wall as two triangles facing outwards (enough for a step to be a ledge)
  ...[[-s, -s, s, -s], [s, -s, s, s], [s, s, -s, s], [-s, s, -s, -s]].flatMap(([ax, az, bx, bz]) => [ax * U, 0, az * U, bx * U, h * U, bz * U, bx * U, 0, bz * U, ax * U, 0, az * U, ax * U, h * U, az * U, bx * U, h * U, bz * U])];

test("trampolin on a solid model: the pad sits at the model's surface — walking onto it launches; the floor beside and a body beneath do not; apex = height above the surface", () => {
  const TOP = 0.35, R = 0.8; // top at 0.35 m ≤ STEP_UP (0.4): a walker steps up onto it
  assert.ok(TOP < Number(STEP_UP) / 65536, "the surface is a step the body can climb");
  const mesh = buildBvh(new Int32Array([...quad(0, -8, -8, 8, 8), ...cuboide(TOP, 1.0)]));
  const build = (altura: number) => { const s = createSim(2, 1); setMesh(s, mesh); setPads(s, padsFrom([["trampolin:b", { x: 0, y: TOP, z: 0, radio: R, altura }]])!.pads); return s; };
  const correr = (altura: number, x0: number, z0: number, y0: number, camina: boolean, ticks: number) => {
    const s = build(altura), e = spawnAvatar(s, 0);
    setBody(s, e, { x: fx(x0), y: fx(y0), z: fx(z0), vy: 0, air: 0, buf: 0 });
    let max = -1e9, lanzado = false;
    for (let t = 0; t < ticks; t++) {
      const b = getBody(s, e), dx = -fxToFloat(b.x), dz = -fxToFloat(b.z), d = Math.hypot(dx, dz);
      step(s, new Int32Array([e, camina && !lanzado && d > 0.05 ? Math.round(dx / d * 127) : 0, camina && !lanzado && d > 0.05 ? Math.round(dz / d * 127) : 0, 0]));
      if (s.lanzamientos.length) lanzado = true;
      max = Math.max(max, fxToFloat(getBody(s, e).y));
    }
    return { lanzado, apex: max - TOP };
  };
  for (const altura of [24, 20, 22]) {
    for (const [x, z] of [[3, 0], [0, 3], [-3, 0], [0, -3]]) {
      const r = correr(altura, x, z, 0, true, 160);
      assert.ok(r.lanzado, `walking in from (${x},${z}) reaches the surface and launches (${altura} m)`);
      assert.ok(Math.abs(r.apex - altura) <= altura * 0.1, `apex ${r.apex.toFixed(2)} m above the surface, wanted ${altura}`);
    }
  }
  assert.ok(Math.abs(fxToFloat(groundHeight(fx(0), fx(0), build(5), fx(0.1))) - TOP) < 0.02, "the model is ground under the pad");
  for (const d of [1.3, 1.6]) assert.equal(correr(24, d + 0.5, 0, 0, false, 30).lanzado, false, `standing on the floor ${d} m out (inside the old 1.3 m pad disc) does not launch`);
  { // beneath: a body on the street under a raised pad (a roof 5 m up) is never thrown, even inside its disc
    const s2 = createSim(2, 1); setMesh(s2, mesh); setPads(s2, padsFrom([["trampolin:r", { x: 5, y: 5, z: 5, radio: R, altura: 24 }]])!.pads);
    const e = spawnAvatar(s2, 0); setBody(s2, e, { x: fx(5), y: fx(0), z: fx(5), vy: 0, air: 0, buf: 0 });
    for (let t = 0; t < 30; t++) step(s2, new Int32Array([e, 0, 0, 0]));
    assert.equal(s2.lanzamientos.length, 0, "no launch from beneath");
  }
});
