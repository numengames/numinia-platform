// puertas: direct server-contract tests (headless, in-memory world, pages pumped by 20 Hz ticks). Each test is one rule of
// features/puertas/server.ts: how a world's line is read, who may use a door and from how far, the toggle, the timer
// that closes it alone, who hears it, the button signal, and the rejections with their reasons.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { CERCA_M, CIERRA_MAX_S, puertas } from "../features/puertas/feature.ts";
import { crearPuertas, leerPuerta, cortar, ID_RE } from "../features/puertas/server.ts";
import type { Puerta } from "../features/puertas/server.ts";
import { crearCliente } from "../features/puertas/client.ts";
import { crearBotones } from "../features/botones/server.ts";
import { crearCliente as clienteBotones } from "../features/botones/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");

function mundo(n: number, lista: Puerta[]) {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearPuertas({ puertas: lista })], log: (l) => log.push(l), identitySign: sign });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearCliente();
    const s = new ClientSession(t, { identity: keeper(), features: c.parts, view: { label() {}, bounce() {}, place() {} } });
    return { t, s, p: c.puertas };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  return { inst, pages, pump, place, log };
}
const eventos = (s: ClientSession, ev: string) => s.features.log.filter((l) => l.feature === "puertas" && l.event === ev);
const ultimoMotivo = (s: ClientSession) => String(eventos(s, "rechazado").at(-1)?.msg.motivo ?? "");
const NORTE: Puerta = { id: "norte", nombre: "Puerta norte", x: 6, z: 0 };

test("puertas: the declaration meets the plug's rules and the constants are the documented ones", () => {
  assert.deepEqual(puertas.issues, []);
  assert.equal(CIERRA_MAX_S, 120);
  assert.ok(CERCA_M > 0);
});

test("puertas: leerPuerta rejects a bad id or position with a reason, and clamps every number into its range", () => {
  for (const id of ["", "Norte", "-a", "a b", "x".repeat(17)]) assert.equal(typeof leerPuerta({ id, x: 0, z: 0 }), "string", String(id));
  assert.match(String(leerPuerta({ id: "ok", x: "no", z: 0 })), /x y z/);
  assert.match(String(leerPuerta({ id: "ok", x: 0, z: undefined })), /x y z/);
  assert.equal(typeof leerPuerta(null), "string");
  const p = leerPuerta({ id: "ok", x: 1, z: 2, y: 9999, ry: -999, ancho: 0, alto: 99, radio: 0, cierraEn: -5, nombre: "" }) as Puerta;
  assert.deepEqual([p.y, p.ry, p.ancho, p.alto, p.radio, p.cierraEn, p.nombre], [500, -180, 0.5, 8, 1, 0, "Puerta"]);
  assert.equal(p.abierta, false, "only a literal true starts it open");
  assert.equal((leerPuerta({ id: "ok", x: 0, z: 0, abierta: "true" }) as Puerta).abierta, false);
  assert.equal((leerPuerta({ id: "ok", x: 0, z: 0, abierta: true }) as Puerta).abierta, true);
  assert.equal((leerPuerta({ id: "ok", x: 0, z: 0, cierraEn: 2.6 }) as Puerta).cierraEn, 3, "seconds are rounded");
  assert.ok(ID_RE.test("a-1") && !ID_RE.test("A"));
});

test("puertas: cortar flattens control characters and cuts by bytes with an ellipsis", () => {
  assert.equal(cortar("a\n\tb\u2028c", 40), "a b c");
  assert.equal(cortar("hola", 4), "hola");
  const largo = cortar("ñ".repeat(40), 20);
  assert.ok(new TextEncoder().encode(largo).length <= 20 && largo.endsWith("…"));
});

test("puertas: a bad line in the world's list is left out with a logged reason; the good ones stay", () => {
  const { log, pages: [a], pump } = mundo(1, [{ id: "Mala!", nombre: "x", x: 0, z: 0 }, NORTE]);
  pump(3);
  assert.ok(log.some((l) => /puertas: id «Mala!».*no se pone/.test(l)), log.join("\n"));
  assert.ok(log.some((l) => /puertas: 1 puerta\(s\)/.test(l)));
  assert.deepEqual(a.p.lista().map((p) => p.id), ["norte"]);
});

test("puertas: the starting state comes from the world's line (closed by default, open when asked) with the matching notice word", () => {
  const { pages: [a], pump } = mundo(1, [NORTE, { id: "sur", nombre: "Puerta sur", x: 0, z: 6, abierta: true }]);
  pump(4);
  const por = Object.fromEntries(a.p.lista().map((p) => [p.id, [p.abierta, p.aviso]]));
  assert.deepEqual(por, { norte: [false, "abrir"], sur: [true, "cerrar"] });
});

test("puertas: usar from close by opens a closed door and closes an open one, naming who did it", () => {
  const { pages: [a, b], pump, place } = mundo(2, [NORTE]);
  pump(3); place(a.s.entity, 7, 1); place(b.s.entity, 5, 0); pump(4);
  assert.ok(a.p.usar("norte").ok); pump(3);
  assert.equal(b.p.lista()[0].abierta, true);
  const abre = eventos(b.s, "cambio").at(-1)!.msg;
  assert.equal(abre.quien, a.s.entity); assert.equal(abre.puerta, "norte"); assert.equal(abre.abierta, true);
  assert.equal(abre.nombre, "Puerta norte"); assert.deepEqual([abre.x, abre.z], [6, 0]);
  assert.match(String(abre.texto), /abre Puerta norte$/);
  pump(10); // the intent is rate limited (2 per second, burst 4): let it breathe
  assert.ok(b.p.usar("norte").ok); pump(3);
  assert.equal(a.p.lista()[0].abierta, false, "a second use by someone else closes it");
  const cierra = eventos(a.s, "cambio").at(-1)!.msg;
  assert.equal(cierra.quien, b.s.entity); assert.equal(cierra.abierta, false); assert.match(String(cierra.texto), /cierra Puerta norte$/);
  assert.equal(a.p.lista()[0].aviso, "abrir");
});

test("puertas: an unknown door id is refused to the one who asked, with the id in the reason, and nothing else hears it", () => {
  const { pages: [a, b], pump, place } = mundo(2, [NORTE]);
  pump(3); place(a.s.entity, 7, 1); place(b.s.entity, 7, 1); pump(4);
  assert.ok(a.p.usar("fantasma").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /No hay ninguna puerta «fantasma»/);
  assert.equal(eventos(b.s, "rechazado").length, 0, "the refusal is for the sender only");
  assert.equal(eventos(a.s, "cambio").length, 0);
  assert.equal(a.p.lista()[0].abierta, false);
});

test("puertas: too far is refused naming the door and the action that would have happened (abrirla / cerrarla)", () => {
  const { pages: [a, cerca], pump, place } = mundo(2, [NORTE, { id: "sur", nombre: "Puerta sur", x: 0, z: 40, abierta: true }]);
  pump(3); place(a.s.entity, 6 + 50, 0); place(cerca.s.entity, 0, 40); pump(4);
  assert.ok(a.p.usar("norte").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /Acércate a Puerta norte para abrirla/);
  pump(10);
  assert.ok(a.p.usar("sur").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /Acércate a Puerta sur para cerrarla/);
  assert.equal(a.p.lista().find((p) => p.id === "sur")!.abierta, true, "still open");
  assert.equal(a.p.lista().find((p) => p.id === "norte")!.abierta, false, "still closed");
});

test("puertas: a door with cierraEn closes alone after that many seconds, a door without it stays as left", () => {
  const { pages: [a], pump, place } = mundo(1, [{ ...NORTE, cierraEn: 1 }, { id: "fija", nombre: "Puerta fija", x: 6, z: 1 }]);
  pump(3); place(a.s.entity, 6, 0.5); pump(4);
  assert.ok(a.p.usar("norte").ok); pump(2);
  assert.ok(a.p.usar("fija").ok); pump(2);
  const abiertas = () => a.p.lista().filter((p) => p.abierta).map((p) => p.id).sort();
  assert.deepEqual(abiertas(), ["fija", "norte"]);
  pump(8);
  assert.deepEqual(abiertas(), ["fija", "norte"], "about 0.6 s into its 1 s: still open");
  pump(12);
  assert.deepEqual(abiertas(), ["fija"], "norte closed alone; fija stays open");
  const sola = eventos(a.s, "cambio").filter((e) => e.msg.puerta === "norte").at(-1)!.msg;
  assert.equal(sola.quien, 0); assert.equal(sola.abierta, false); assert.match(String(sola.texto), /^Sola, se cierra Puerta norte$/);
  pump(60);
  assert.deepEqual(abiertas(), ["fija"], "it never reopens by itself");
});

test("puertas: closing by hand cancels the pending timer (no second close event later)", () => {
  const { pages: [a], pump, place } = mundo(1, [{ ...NORTE, cierraEn: 2 }]);
  pump(3); place(a.s.entity, 6, 0.5); pump(4);
  assert.ok(a.p.usar("norte").ok); pump(10);
  assert.ok(a.p.usar("norte").ok); pump(3);
  assert.equal(a.p.lista()[0].abierta, false);
  const antes = eventos(a.s, "cambio").length;
  pump(60);
  assert.equal(eventos(a.s, "cambio").length, antes, "the old timer did not fire");
});

test("puertas: an event reaches only who is within CERCA_M of the door; the state is still visible from afar", () => {
  const { pages: [a, cerca, lejos], pump, place } = mundo(3, [NORTE]);
  pump(3); place(a.s.entity, 7, 1); place(cerca.s.entity, 6 + CERCA_M - 5, 0); place(lejos.s.entity, 6 + CERCA_M + 25, 0); pump(4);
  assert.ok(a.p.usar("norte").ok); pump(3);
  assert.equal(eventos(cerca.s, "cambio").length, 1, "inside CERCA_M");
  assert.equal(eventos(lejos.s, "cambio").length, 0, "outside CERCA_M");
  assert.equal(lejos.p.lista()[0].abierta, true, "yet its state reached the far page (ALCANCE_M is wider)");
});

test("puertas: the signal from a button opens a closed door and keeps an open one open, restarting its timer", () => {
  const log: string[] = [];
  // a stand-in for the buttons feature: it emits the server-only `senal` the way features/botones does
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearPuertas({ puertas: [{ ...NORTE, cierraEn: 2 }] }), crearBotones({ botones: [{ id: "rojo", nombre: "Botón rojo", x: 6, z: 1, puerta: "norte" }, { id: "huerfano", nombre: "Botón suelto", x: 6, z: 2, puerta: "nada" }] })], log: (l) => log.push(l), identitySign: sign });
  const t = inst.join(0), c = crearCliente();
  const s = new ClientSession(t, { identity: keeper(), features: [...c.parts, ...clienteBotones().parts], view: { label() {}, bounce() {}, place() {} } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(3); inst.sim.tf.cols.x[s.entity] = fx(6); inst.sim.tf.cols.z[s.entity] = fx(1.5); pump(4);
  const abierta = () => c.puertas.lista()[0].abierta;
  const ev = (f: string, e: string) => s.features.log.filter((l) => l.feature === f && l.event === e);
  assert.ok(s.features.use("botones", "rojo").ok); pump(3);
  assert.equal(abierta(), true);
  assert.equal(ev("puertas", "cambio").at(-1)!.msg.quien, 0, "nobody opened it: a button did");
  assert.equal(ev("puertas", "cambio").at(-1)!.msg.texto, "Botón rojo abre Puerta norte");
  pump(20); // 1.15 s since opening: 0.85 s left of 2 s
  assert.equal(abierta(), true);
  pump(10); // press again: stays open, timer restarts, no new `cambio`
  const n = ev("puertas", "cambio").length;
  assert.ok(s.features.use("botones", "rojo").ok); pump(3);
  assert.equal(ev("puertas", "cambio").length, n, "an open door that is signalled does not announce again");
  pump(25); // 1.4 s after the second press: without a restart it would have closed by now
  assert.equal(abierta(), true, "the second press restarted the 2 s timer");
  pump(20);
  assert.equal(abierta(), false, "it closes 2 s after the last press");
  // a button that names a door this server does not have does nothing to ours
  assert.ok(s.features.use("botones", "huerfano").ok); pump(3);
  assert.equal(abierta(), false);
});

