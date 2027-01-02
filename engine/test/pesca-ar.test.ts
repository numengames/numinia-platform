// pesca in AR (PES2): the pure placement maths and the AR line (features/pesca/ar.ts), and the server side headless: a private pond
// per person that only its owner hears, off unless the world says `"ar": true`, gone when the person leaves or the piece is switched
// off, and a full catch against it. What a headset really does (hit-test, trigger, a swing) is not covered here: see the QA mission.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearPesca, HZ } from "../features/pesca/server.ts";
import { crearCliente } from "../features/pesca/client.ts";
import { alejar, HUECO_DELANTE_M, cercaAR, esAR, idAR, lineaAR, ordenDePulsar, posaEstanque, puntoFlotador, DEBAJO_SIN_HIT_M, DELANTE_SIN_HIT_M, RADIO_AR_M } from "../features/pesca/ar.ts";

const pose = (x: number, y: number, z: number, ny = 1): number[] => [1, 0, 0, 0, 0, ny, 0, 0, 0, 0, 1, 0, x, y, z, 1];

test("pesca-ar: the pond goes where the gaze hits a floor; a wall, a ceiling, a table edge close to the eyes or nothing are refused with a reason", () => {
  const ojo = { x: 0, y: 1.6, z: 0 }, dir = { x: 0, z: -1 };
  assert.deepEqual(posaEstanque(pose(1, 0, -3), ojo, dir, false), { ok: true, posa: { x: 1, y: 0, z: -3 } });
  assert.deepEqual(posaEstanque(pose(1, 0, -2, 0.1), ojo, dir, false), { ok: false, why: "no-suelo" }); // a wall
  assert.deepEqual(posaEstanque(pose(1, 2.5, -2), ojo, dir, false), { ok: false, why: "no-suelo" }); // above the eyes
  assert.deepEqual(posaEstanque(pose(1, 1.4, -2), ojo, dir, false), { ok: false, why: "no-suelo" }); // 0.2 m below the eyes
  assert.deepEqual(posaEstanque(pose(1, 0.75, -3), ojo, dir, false), { ok: true, posa: { x: 1, y: 0.75, z: -3 } }); // a table
  assert.deepEqual(posaEstanque(null, ojo, dir, false), { ok: false, why: "no-superficie" });
  assert.deepEqual(posaEstanque(pose(NaN, 0, 0), ojo, dir, false), { ok: false, why: "no-superficie" });
});

test("pesca-ar: without hit-test the pond goes in front of the eyes at floor height, along the flattened look direction; no direction = ahead", () => {
  const ojo = { x: 2, y: 1.6, z: 3 };
  const r = posaEstanque(null, ojo, { x: 3, z: 4 }, true);
  assert.ok(r.ok);
  if (r.ok) {
    assert.ok(Math.abs(r.posa.x - (2 + 0.6 * DELANTE_SIN_HIT_M)) < 1e-9 && Math.abs(r.posa.z - (3 + 0.8 * DELANTE_SIN_HIT_M)) < 1e-9);
    assert.ok(Math.abs(r.posa.y - (1.6 - DEBAJO_SIN_HIT_M)) < 1e-9);
  }
  const s = posaEstanque(null, ojo, { x: 0, z: 0 }, true);
  assert.ok(s.ok && s.posa.z < 3, "a looking straight down still places it ahead, never on the head");
});

test("pesca-ar: the float rests toward the person, inside the pond; on top of the person it stays at the centre", () => {
  const f = puntoFlotador({ x: 0, y: 0, z: 0 }, { x: 4, y: 1.6, z: 0 });
  assert.ok(f.x > 0 && f.x <= RADIO_AR_M * 0.35 + 1e-9 && f.z === 0 && f.y === 0);
  assert.deepEqual(puntoFlotador({ x: 1, y: 0, z: 1 }, { x: 1, y: 1.6, z: 1 }), { x: 1, y: 0, z: 1 });
});

test("pesca-ar: a press means cast at rest, reel at the bite and in the fight, nothing while waiting; the AR line says what to do, in both languages", () => {
  assert.deepEqual((["nada", "espera", "mordisqueo", "picada", "pelea"] as const).map(ordenDePulsar), ["lanzar", "nada", "nada", "recoger", "recoger"]);
  const base = { colocado: true, fase: "nada" as const, tension: 0, arrancada: "no" as const };
  assert.match(lineaAR({ ...base, colocado: false, porqueNo: "no-suelo" }, "en"), /not the floor/i);
  assert.match(lineaAR({ ...base, colocado: false, porqueNo: "listo" }, "es"), /gatillo/);
  assert.match(lineaAR({ ...base, fase: "picada" }, "en"), /PULL UP/);
  assert.match(lineaAR({ ...base, fase: "pelea", tension: 90 }, "es"), /Suelta/);
  assert.match(lineaAR({ ...base, apagada: true }, "en"), /not available/);
  assert.notEqual(lineaAR(base, "en"), lineaAR(base, "es"));
});

test("pesca-ar: ids, and who is near their pond", () => {
  assert.equal(idAR(12), "ar-12"); assert.ok(esAR("ar-12") && !esAR("estanque") && !esAR("ar-") && !esAR("ar-x"));
  assert.ok(cercaAR({ x: 0, z: 0 }, { x: 4, z: 0 }) && !cercaAR({ x: 0, z: 0 }, { x: 6, z: 0 }));
});

// ---- the server, headless ----
const sign = signer("una-clave-de-prueba-larga");
type Keeper = GuestKeeper & { token: string | null };
const keeper = (): Keeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
const SITIO = { id: "estanque", nombre: "Estanque", x: 10, z: 0, y: 0, radio: 3 };
function mundo(ar: boolean, n = 2) {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearPesca({ sitios: [SITIO], semilla: 7, ar })], log: () => {}, identitySign: sign });
  const pages = Array.from({ length: n }, (_, i) => {
    const eventos: { event: string; msg: Record<string, unknown> }[] = [];
    const t = inst.join(i), cli = crearCliente((event, msg) => eventos.push({ event, msg })), k = keeper();
    const s = new ClientSession(t, { features: cli.parts, identity: k, view: { label: () => {}, bounce: () => {} } });
    return { t, s, p: cli.pesca, eventos };
  });
  const pump = (ticks = 1) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  const evs = (c: (typeof pages)[number], ev: string) => c.eventos.filter((x) => x.event === ev).map((x) => x.msg);
  return { inst, pages, pump, place, evs };
}

test("pesca-ar: a world without `ar` offers nothing and refuses the private pond; the shared pond works as ever", () => {
  const W = mundo(false), [A] = W.pages;
  W.pump(2); W.place(A.s.entity, 8, 0); W.pump(12);
  assert.equal(A.p.ar().disponible, false);
  A.p.estanqueAR(true); W.pump(3);
  assert.equal(A.p.ar().activo, false);
  assert.ok(W.evs(A, "rechazado").length >= 1);
  A.p.lanzar(); W.pump(3);
  assert.equal(A.p.estado().fase, "espera");
});

test("pesca-ar: a private pond is at my place, only I hear of it and of my casts, and I catch a fish in it", () => {
  const W = mundo(true), [A, B] = W.pages;
  W.pump(2); W.place(A.s.entity, 40, 40); W.place(B.s.entity, 41, 40); W.pump(12); // far from the world's pond: only the private one is near
  assert.equal(A.p.ar().disponible, true);
  A.p.estanqueAR(true); W.pump(3);
  assert.deepEqual({ ...A.p.ar() }, { disponible: true, activo: true, sitio: idAR(A.s.entity), radio: 3 });
  assert.equal(B.p.ar().activo, false, "the neighbour does not get my pond");
  assert.equal(A.p.lanzar("estanque").ok, true); W.pump(2); // the world's pond is too far
  assert.equal(A.p.estado().fase, "nada");
  A.p.lanzar(A.p.ar().sitio); W.pump(2);
  assert.equal(A.p.estado().fase, "espera");
  assert.equal(W.evs(B, "lanzado").length, 0, "nobody else sees the cast at a private pond");
  let n = 0; while (A.p.estado().fase !== "picada" && n++ < 300) W.pump();
  assert.equal(A.p.estado().fase, "picada");
  W.pump(4); A.p.recoger(true); n = 0;
  while (A.p.estado().fase !== "nada" && n++ < 60 * HZ) {
    const e = A.p.estado();
    if (e.fase === "pelea") { if (e.tension > 65 && e.recogiendo) A.p.recoger(false); else if (e.tension < 35 && !e.recogiendo) A.p.recoger(true); }
    W.pump();
  }
  assert.equal(W.evs(A, "captura").length, 1, `escape: ${JSON.stringify(W.evs(A, "escape"))}`);
  assert.equal(W.evs(B, "fin").length, 0);
});

test("pesca-ar: nobody can cast at another person's private pond or an invented one; walking off loses the line; taking the pond back stops the fishing", () => {
  const W = mundo(true), [A, B] = W.pages;
  W.pump(2); W.place(A.s.entity, 40, 40); W.place(B.s.entity, 41, 40); W.pump(12);
  A.p.estanqueAR(true); W.pump(3);
  assert.equal(B.p.lanzar(A.p.ar().sitio).ok, true); W.pump(2);
  assert.equal(B.p.estado().fase, "nada", "B's cast at A's pond is refused");
  assert.ok(W.evs(B, "rechazado").length >= 1);
  A.p.lanzar(A.p.ar().sitio); W.pump(2);
  assert.equal(A.p.estado().fase, "espera");
  W.place(A.s.entity, 60, 40); W.pump(HZ);
  assert.equal(A.p.estado().fase, "nada", "walking away loses the line");
  assert.deepEqual(W.evs(A, "escape").map((m) => m.motivo), ["lejos"]);
  W.place(A.s.entity, 40, 40); W.pump(12);
  A.p.lanzar(A.p.ar().sitio); W.pump(2);
  assert.equal(A.p.estado().fase, "espera");
  A.p.estanqueAR(false); W.pump(3);
  assert.equal(A.p.estado().fase, "nada");
  assert.equal(A.p.ar().activo, false);
});

test("pesca-ar: the QA Range template switches it on and its pesca.json still reads; the house world does not", async () => {
  const { readFileSync } = await import("node:fs");
  const { leerPeces } = await import("../features/pesca/esquema.ts");
  const qa = JSON.parse(readFileSync("plantillas/qa-range/entorno/pesca.json", "utf8"));
  assert.equal(qa.ar, true);
  const con = leerPeces({ schema: qa.schema, sitios: qa.sitios, ar: true, peces: [{ id: "a", nombre: "A", rareza: "comun", peso: 1, cm: [10, 20] }] });
  assert.equal(con.ok, true, JSON.stringify(con));
});

test("pesca-ar: the pond's near edge is never closer than HUECO_DELANTE_M to the person; a hit under the feet goes out along the line from the person (or ahead)", () => {
  const ojo = { x: 0, y: 1.6, z: 0 }, min = RADIO_AR_M + HUECO_DELANTE_M;
  const cerca = posaEstanque(pose(0.5, 0, -0.5), ojo, { x: 0, z: -1 }, false);
  assert.ok(cerca.ok);
  if (cerca.ok) { assert.ok(Math.abs(Math.hypot(cerca.posa.x, cerca.posa.z) - min) < 1e-9, "pushed out to the minimum"); assert.ok(cerca.posa.x > 0 && cerca.posa.z < 0, "along the same line"); assert.equal(cerca.posa.y, 0); }
  const lejos = posaEstanque(pose(0, 0, -4), ojo, { x: 0, z: -1 }, false); // already far: untouched
  assert.deepEqual(lejos, { ok: true, posa: { x: 0, y: 0, z: -4 } });
  assert.deepEqual(alejar({ x: 0, y: 0, z: 0 }, ojo, { x: 1, z: 0 }), { x: min, y: 0, z: 0 }, "on top of the person: straight ahead");
  assert.deepEqual(alejar({ x: 0, y: 0, z: 0 }, ojo, { x: 0, z: 0 }), { x: 0, y: 0, z: -min }, "no direction: ahead");
  const chico = posaEstanque(pose(0, 0, -0.5), ojo, { x: 0, z: -1 }, false, 0.4); // a compact pond (from a table capsule) keeps the same gap from ITS edge
  assert.ok(chico.ok && Math.abs(Math.hypot(chico.posa.x, chico.posa.z) - (0.4 + HUECO_DELANTE_M)) < 1e-9);
  const sin = posaEstanque(null, ojo, { x: 0, z: -1 }, true, 1.6); // no hit-test: ahead, past the edge
  assert.ok(sin.ok && -sin.posa.z >= min - 1e-9);
});
