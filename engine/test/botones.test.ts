// botones: direct server-contract tests (headless, in-memory world, pages pumped by 20 Hz ticks). Each test is one rule of
// features/botones/server.ts: how a world's line is read, range check, the press counter, the light that goes out after
// LUZ_TICKS, who hears it, the refusals, and the server-only `senal` (never sent to a page) with the door it names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { botones, CERCA_M, LUZ_TICKS } from "../features/botones/feature.ts";
import { crearBotones, leerBoton, ID_RE } from "../features/botones/server.ts";
import type { Boton } from "../features/botones/server.ts";
import { crearCliente } from "../features/botones/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const ROJO: Boton = { id: "rojo", nombre: "Botón rojo", x: 0, z: 0 };

type Senal = Record<string, unknown>;
function mundo(n: number, lista: Boton[]) {
  const log: string[] = [];
  const senales: Senal[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearBotones({ botones: lista }), escucha(senales)], log: (l) => log.push(l), identitySign: sign });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearCliente();
    const s = new ClientSession(t, { identity: keeper(), features: c.parts, view: { label() {}, bounce() {}, place() {} } });
    return { t, s, b: c.botones };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  return { inst, pages, pump, place, log, senales };
}
const eventos = (s: ClientSession, ev: string) => s.features.log.filter((l) => l.feature === "botones" && l.event === ev);
const ultimoMotivo = (s: ClientSession) => String(eventos(s, "rechazado").at(-1)?.msg.motivo ?? "");

test("botones: the declaration meets the plug's rules; the light lasts one second (20 ticks)", () => {
  assert.deepEqual(botones.issues, []);
  assert.equal(LUZ_TICKS, 20);
  assert.ok(CERCA_M > 0);
});

test("botones: leerBoton rejects a bad id, position or door name with a reason, and clamps the numbers", () => {
  for (const id of ["", "Rojo", "-a", "a b", "x".repeat(17)]) assert.equal(typeof leerBoton({ id, x: 0, z: 0 }), "string", id);
  assert.match(String(leerBoton({ id: "b", x: "no", z: 0 })), /x y z/);
  assert.match(String(leerBoton({ id: "b", x: 0, z: 0, puerta: "La Puerta" })), /puerta/);
  const b = leerBoton({ id: "b", x: 1, z: 2, y: 9999, radio: 99, nombre: "" }) as Boton;
  assert.deepEqual([b.y, b.radio, b.nombre, b.puerta], [500, 16, "Botón", ""]);
  assert.equal((leerBoton({ id: "b", x: 0, z: 0, puerta: "norte" }) as Boton).puerta, "norte");
  assert.equal((leerBoton({ id: "b", x: 0, z: 0, puerta: "" }) as Boton).puerta, "", "an empty door name is no door");
  assert.ok(ID_RE.test("rojo-1") && !ID_RE.test("Rojo"));
});

test("botones: a bad line is left out with a logged reason; the good ones stay with their starting state", () => {
  const { log, pages: [a], pump } = mundo(1, [{ id: "Malo!", nombre: "x", x: 0, z: 0 }, { ...ROJO, puerta: "norte" }]);
  pump(3);
  assert.ok(log.some((l) => /botones: id «Malo!».*no se pone/.test(l)), log.join("\n"));
  assert.ok(log.some((l) => /botones: 1 botón\(es\)/.test(l)));
  assert.deepEqual(a.b.lista().map((b) => [b.id, b.pulsado, b.pulsaciones, b.puerta]), [["rojo", false, 0, "norte"]]);
});

test("botones: pulsar from close by counts the press, lights the button, and tells who is near with the count and a sentence", () => {
  const { pages: [a, b], pump, place } = mundo(2, [ROJO]);
  pump(3); place(a.s.entity, 1, 0.5); place(b.s.entity, 8, 0); pump(4);
  assert.ok(a.b.pulsar("rojo").ok); pump(2);
  const bt = b.b.lista()[0];
  assert.equal(bt.pulsaciones, 1); assert.equal(bt.pulsado, true, "everyone sees it lit");
  const ev = eventos(b.s, "pulsado").at(-1)!.msg;
  assert.equal(ev.quien, a.s.entity); assert.equal(ev.boton, "rojo"); assert.equal(ev.n, 1); assert.equal(ev.nombre, "Botón rojo");
  assert.match(String(ev.texto), /pulsa Botón rojo$/);
});

test("botones: the light goes out after LUZ_TICKS, not before; the count stays", () => {
  const { pages: [a], pump, place } = mundo(1, [ROJO]);
  pump(3); place(a.s.entity, 1, 0); pump(4);
  assert.ok(a.b.pulsar("rojo").ok); pump(2);
  pump(LUZ_TICKS - 6);
  assert.equal(a.b.lista()[0].pulsado, true, "still lit well inside the second");
  pump(10);
  assert.equal(a.b.lista()[0].pulsado, false, "out");
  assert.equal(a.b.lista()[0].pulsaciones, 1);
});

test("botones: each press adds one, and a press while lit relights it for a full second again", () => {
  const { pages: [a], pump, place } = mundo(1, [ROJO]);
  pump(3); place(a.s.entity, 1, 0); pump(4);
  assert.ok(a.b.pulsar("rojo").ok); pump(2);
  pump(12);
  assert.ok(a.b.pulsar("rojo").ok); pump(2);
  assert.equal(a.b.lista()[0].pulsaciones, 2);
  assert.equal(eventos(a.s, "pulsado").at(-1)!.msg.n, 2);
  pump(12); // 14 ticks after the second press, 28 after the first: lit only because the second one restarted the light
  assert.equal(a.b.lista()[0].pulsado, true);
  pump(10);
  assert.equal(a.b.lista()[0].pulsado, false);
});

test("botones: an unknown id is refused to the sender only, with the id in the reason; no count, no light", () => {
  const { pages: [a, b], pump, place } = mundo(2, [ROJO]);
  pump(3); place(a.s.entity, 1, 0); place(b.s.entity, 1, 0); pump(4);
  assert.ok(a.b.pulsar("fantasma").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /No hay ningún botón «fantasma»/);
  assert.equal(eventos(b.s, "rechazado").length, 0);
  assert.deepEqual([a.b.lista()[0].pulsaciones, a.b.lista()[0].pulsado], [0, false]);
});

test("botones: too far is refused naming the button; nothing counts and nothing is lit", () => {
  const { pages: [a, b], pump, place } = mundo(2, [ROJO]);
  pump(3); place(a.s.entity, 50, 0); place(b.s.entity, 1, 0); pump(4);
  assert.ok(a.b.pulsar("rojo").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /Acércate a Botón rojo para pulsarlo/);
  assert.deepEqual([b.b.lista()[0].pulsaciones, b.b.lista()[0].pulsado], [0, false]);
  assert.equal(eventos(b.s, "pulsado").length, 0);
});

test("botones: the press event reaches only who is within CERCA_M; the state is still visible from afar", () => {
  const { pages: [a, cerca, lejos], pump, place } = mundo(3, [ROJO]);
  pump(3); place(a.s.entity, 1, 0); place(cerca.s.entity, CERCA_M - 5, 0); place(lejos.s.entity, CERCA_M + 25, 0); pump(4);
  assert.ok(a.b.pulsar("rojo").ok); pump(2);
  assert.equal(eventos(cerca.s, "pulsado").length, 1);
  assert.equal(eventos(lejos.s, "pulsado").length, 0);
  assert.equal(lejos.b.lista()[0].pulsaciones, 1, "the count reached the far page through the state");
});

test("botones: the press fires a server-only signal with who, which button and which door; a page never receives it", () => {
  const { pages: [a], pump, place, senales } = mundo(1, [{ ...ROJO, puerta: "norte" }, { id: "azul", nombre: "Botón azul", x: 0, z: 1 }]);
  pump(3); place(a.s.entity, 0.5, 0.5); pump(4);
  assert.ok(a.b.pulsar("rojo").ok); pump(3);
  pump(10);
  assert.ok(a.b.pulsar("azul").ok); pump(3);
  assert.deepEqual(senales, [
    { quien: a.s.entity, boton: "rojo", nombre: "Botón rojo", puerta: "norte" },
    { quien: a.s.entity, boton: "azul", nombre: "Botón azul", puerta: "" },
  ]);
  assert.equal(a.s.features.log.filter((l) => l.event === "senal").length, 0, "no page ever receives `senal`");
});

test("botones: a refused press (too far or unknown) emits no signal", () => {
  const { pages: [a], pump, place, senales } = mundo(1, [{ ...ROJO, puerta: "norte" }]);
  pump(3); place(a.s.entity, 60, 0); pump(4);
  assert.ok(a.b.pulsar("rojo").ok); pump(3);
  pump(10);
  assert.ok(a.b.pulsar("fantasma").ok); pump(3);
  assert.deepEqual(senales, []);
});

/** A bare server part that only hears what the buttons say (the way the door feature does) and keeps it. */
function escucha(senales: Senal[]) {
  const oyente = defineFeature({ id: "oyente", version: 1, level: "base", describe: "Prueba: oye la señal de los botones." });
  return serverPart(oyente, (api) => { api.listen("botones", "senal", (m) => { senales.push({ ...m }); return true; }); });
}
