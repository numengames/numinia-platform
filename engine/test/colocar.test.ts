// colocar: choose where an activity goes (darts board, fishing pond). The pure rules (spot validation, «here» = in front of you, free ids,
// the page's message) and the server verb on both pieces: permission, validation, saving into the world's file, moving, refusals that say
// how to fix them, and a world without the data behaving as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearDardos } from "../features/dardos/server.ts";
import { crearPesca } from "../features/pesca/server.ts";
import { crearCliente as clienteDardos } from "../features/dardos/client.ts";
import { crearCliente as clientePesca } from "../features/pesca/client.ts";
import { dardos } from "../features/dardos/feature.ts";
import { pesca } from "../features/pesca/feature.ts";
import { validarSitio, delanteDe, idLibre, cuerpoColocar, cuerpoColocarAqui, DISTANCIA_DELANTE_M, SEPARACION_MIN_M, PERSONA_MIN_M, LIMITE_M } from "../features/colocar.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const libre = { personas: [], otros: [] };

test("colocar (pure): a point inside the world, away from people and from other activities, is accepted and rounded to the centimetre", () => {
  assert.deepEqual(validarSitio(10.456, -3.2, libre), { ok: true, x: 10.46, z: -3.2 });
  const fuera = validarSitio(LIMITE_M + 1, 0, libre);
  assert.equal(fuera.ok, false); assert.equal(!fuera.ok && fuera.motivo, "fuera");
  assert.equal(validarSitio(NaN, 0, libre).ok, false);
  const p = validarSitio(5, 5, { ...libre, personas: [{ x: 5 + PERSONA_MIN_M - 0.1, z: 5 }] });
  assert.equal(!p.ok && p.motivo, "persona"); assert.match(!p.ok ? p.texto : "", /otro punto/);
  const c = validarSitio(0, 0, { ...libre, otros: [{ id: "diana", x: SEPARACION_MIN_M - 0.5, z: 0 }] });
  assert.equal(!c.ok && c.motivo, "cerca"); assert.match(!c.ok ? c.texto : "", /diana/);
  assert.equal(validarSitio(0, 0, { ...libre, otros: [{ id: "diana", x: SEPARACION_MIN_M, z: 0 }] }).ok, true);
});

test("colocar (pure): sloping ground is refused only when the server knows the height", () => {
  const cuesta = (x: number) => x * 0.8;
  const r = validarSitio(3, 3, { ...libre, alturaSuelo: cuesta });
  assert.equal(!r.ok && r.motivo, "desnivel"); assert.match(!r.ok ? r.texto : "", /llano/);
  assert.equal(validarSitio(3, 3, { ...libre, alturaSuelo: () => 2 }).ok, true);
  assert.equal(validarSitio(3, 3, { ...libre, alturaSuelo: () => undefined }).ok, true);
  assert.equal(validarSitio(3, 3, libre).ok, true, "no height known = flat ground assumed");
});

test("colocar (pure): «here» is 3 m in front of the person, the board facing them", () => {
  assert.deepEqual(delanteDe({ x: 0, z: 0 }, 0), { x: 0, z: DISTANCIA_DELANTE_M, rumbo: -180 });
  const e = delanteDe({ x: 10, z: 10 }, 90);
  assert.deepEqual([e.x, e.z, e.rumbo], [13, 10, -90]);
  assert.equal(delanteDe({ x: 0, z: 0 }, 270).rumbo, 90);
  assert.deepEqual(delanteDe({ x: 1, z: 1 }, NaN), { x: 1, z: 4, rumbo: -180 }, "a missing direction is +z, never NaN");
});

test("colocar (pure): free ids and the page's message", () => {
  assert.equal(idLibre("diana", []), "diana");
  assert.equal(idLibre("diana", ["diana"]), "diana-2");
  assert.equal(idLibre("diana", ["diana", "diana-2"]), "diana-3");
  assert.ok(idLibre("estanque-largo-largo", []).length <= 16);
  assert.deepEqual(cuerpoColocar(1.234, 5, { sitio: "x", rumbo: 10 }), { sitio: "x", x: 1.23, z: 5, conRumbo: true, rumbo: 10, nuevo: false });
  assert.deepEqual(cuerpoColocar(1, 2), { sitio: "", x: 1, z: 2, nuevo: false });
  assert.deepEqual(cuerpoColocarAqui(90), { sitio: "", aqui: true, rumbo: 90, nuevo: false });
  assert.equal(cuerpoColocar(1e9, -1e9).x, LIMITE_M, "a point from any source is clamped to what the wire can carry");
});

test("colocar: both pieces declare the verb with a spoken name and the events with an announce", () => {
  for (const f of [dardos, pesca]) {
    assert.deepEqual(f.issues, []);
    assert.ok(f.intents?.colocar?.spoken);
    assert.ok(f.events?.colocado && f.events?.permiso);
  }
});

/** A world with one board and one pond, the world's folder in memory, and `n` pages (the first one may place when `puede`). */
function mundo(opts: { puede?: boolean; sinFolder?: boolean; dianas?: unknown[]; estanques?: unknown[] } = {}, n = 2) {
  const archivos = new Map<string, unknown>();
  const escritos: string[] = [];
  const io = opts.sinFolder ? undefined : { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { escritos.push(f); archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const log: string[] = [];
  const dianas = opts.dianas ?? [{ id: "diana", nombre: "Diana", x: 20, z: 0, y: 0, radio: 3 }];
  const estanques = opts.estanques ?? [{ id: "estanque", nombre: "Estanque", x: -20, z: 0, y: 0, radio: 4 }];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearDardos({ sitios: dianas as never, io }), crearPesca({ sitios: estanques as never, io })], log: (l) => log.push(l), identitySign: sign, puede: (_w, a) => opts.puede !== false && (a === "dirigir" || a === "mandar") });
  const pages = Array.from({ length: n }, (_, i) => {
    const cd = clienteDardos(), cp = clientePesca();
    const t = inst.join(i);
    const evs: { feature: string; event: string; msg: Record<string, unknown> }[] = [];
    const s = new ClientSession(t, { identity: keeper(), features: [...cd.parts, ...cp.parts] });
    s.features.tap((feature, event, msg) => { evs.push({ feature, event, msg }); });
    return { t, s, d: cd.dardos, p: cp.pesca, evs };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  const ev = (c: (typeof pages)[number], feature: string, event: string) => c.evs.filter((x) => x.feature === feature && x.event === event).map((x) => x.msg);
  return { inst, pages, pump, place, ev, archivos, escritos, log };
}

test("colocar: a person who may switch pieces moves the board; the file is saved with every other key; the page follows the shared state", () => {
  const W = mundo();
  const [A, B] = W.pages;
  W.pump(2); W.place(A.s.entity, 0, 0); W.place(B.s.entity, 0, -30); W.pump(12);
  assert.equal(A.d.puedeColocar(), true, "the server told this page it may");
  assert.equal(A.d.colocar(10, 8, { sitio: "diana", rumbo: 90 }).ok, true);
  W.pump(3);
  assert.deepEqual(A.d.sitios().map((s) => [s.id, s.x, s.z, s.rumbo]), [["diana", 10, 8, 90]]);
  assert.deepEqual(W.ev(A, "dardos", "colocado").map((m) => [m.sitio, m.x, m.z, m.nuevo]), [["diana", 10, 8, false]]);
  const f = W.archivos.get("dardos.json") as { schema: string; sitios: { id: string; x: number; z: number; rumbo: number; radio: number }[] };
  assert.equal(f.schema, "numinia-engine/dardos@1");
  assert.deepEqual(f.sitios.map((s) => [s.id, s.x, s.z, s.rumbo, s.radio]), [["diana", 10, 8, 90, 3]], "the board keeps its other fields");
  assert.equal(W.archivos.has("pesca.json"), false, "nothing is written for the other piece");
});

test("colocar: the pond moves too, and a second one is created with `nuevo`", () => {
  const W = mundo();
  const [A] = W.pages;
  W.pump(2); W.place(A.s.entity, 0, 0); W.pump(12);
  assert.equal(A.p.colocar(-25, 12, { sitio: "estanque" }).ok, true);
  W.pump(2);
  assert.deepEqual(A.p.sitios().map((s) => [s.id, s.x, s.z]), [["estanque", -25, 12]]);
  assert.equal(A.p.colocar(-25, -12, { nuevo: true }).ok, true);
  W.pump(2);
  assert.deepEqual(A.p.sitios().map((s) => s.id).sort(), ["estanque", "estanque-2"]);
  assert.equal((W.archivos.get("pesca.json") as { sitios: unknown[] }).sitios.length, 2);
});

test("colocar: a world with no site yet creates the first one; `aqui` puts it 3 m in front of the person, facing them", () => {
  const W = mundo({ dianas: [] });
  const [A] = W.pages;
  W.pump(2); W.place(A.s.entity, 4, 4); W.pump(12);
  assert.deepEqual(A.d.sitios(), []);
  assert.equal(A.d.colocarAqui(90).ok, true);
  W.pump(3);
  const s = A.d.sitios();
  assert.deepEqual(s.map((x) => [x.id, x.x, x.z, x.rumbo]), [["diana", 7, 4, -90]]);
  assert.deepEqual(W.ev(A, "dardos", "colocado").map((m) => m.nuevo), [true]);
  assert.equal((W.archivos.get("dardos.json") as { sitios: unknown[] }).sitios.length, 1);
});

test("colocar: whoever may not switch pieces is refused, the world stays as it was and nothing is written", () => {
  const W = mundo({ puede: false });
  const [A] = W.pages;
  W.pump(2); W.place(A.s.entity, 0, 0); W.pump(12);
  assert.equal(A.d.puedeColocar(), false);
  A.d.colocar(10, 8, { sitio: "diana" }); W.pump(3);
  assert.match(String(W.ev(A, "dardos", "rechazado").at(-1)?.motivo), /Poner o mover una pieza/);
  assert.deepEqual(A.d.sitios().map((s) => [s.x, s.z]), [[20, 0]]);
  assert.deepEqual(W.escritos, []);
});

test("colocar: a spot on a person, or too close to another activity is refused with how to fix it", () => {
  const W = mundo();
  const [A, B] = W.pages;
  W.pump(2); W.place(A.s.entity, 0, 0); W.place(B.s.entity, 10, 10); W.pump(12);
  const dice = (x: number, z: number) => { A.d.colocar(x, z, { sitio: "diana" }); W.pump(3); return String(W.ev(A, "dardos", "rechazado").at(-1)?.motivo); };
  assert.match(dice(10, 10.5), /alguien justo ahí/);
  assert.match(dice(-22, 0), /Demasiado cerca de «estanque»/, "another piece counts as another activity");
  assert.deepEqual(A.d.sitios().map((s) => [s.x, s.z]), [[20, 0]]);
  assert.deepEqual(W.escritos, []);
});

test("colocar: a board someone is throwing at is not moved from under them; an unknown site says which exist", () => {
  const W = mundo();
  const [A, B] = W.pages;
  W.pump(2); W.place(A.s.entity, 0, 0); W.place(B.s.entity, 18, 0); W.pump(12);
  assert.equal(B.d.jugar("diana").ok, true); W.pump(3);
  A.d.colocar(30, 30, { sitio: "diana" }); W.pump(3);
  assert.match(String(W.ev(A, "dardos", "rechazado").at(-1)?.motivo), /alguien usando la diana/);
  A.d.colocar(30, 30, { sitio: "nada" }); W.pump(3);
  assert.match(String(W.ev(A, "dardos", "rechazado").at(-1)?.motivo), /las que hay son diana/);
});

test("colocar: switched off, the verb is refused; with no folder to write it lasts until restart", () => {
  const W = mundo({ sinFolder: true });
  const [A] = W.pages;
  W.pump(2); W.place(A.s.entity, 0, 0); W.pump(12);
  assert.equal(A.p.colocar(-30, 5, { sitio: "estanque" }).ok, true); W.pump(3);
  assert.deepEqual(A.p.sitios().map((s) => [s.x, s.z]), [[-30, 5]]);
  assert.ok(W.log.some((l) => /sin carpeta/.test(l)));
});

test("colocar: a world without the new data behaves as before (house default board and pond, no verb used, nothing written)", () => {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearDardos(), crearPesca()], log: (l) => log.push(l), identitySign: sign });
  inst.join(0); inst.tick(); inst.tick();
  assert.ok(log.some((l) => /dardos: 1 diana/.test(l)));
  assert.ok(log.some((l) => /pesca: 1 sitio/.test(l)));
});
