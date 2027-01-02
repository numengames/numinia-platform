// cogibles: direct server-contract tests (headless, in-memory world, pages pumped by 20 Hz ticks). Each test is one rule of
// features/cogibles/server.ts: how a world's line is read, who may take a thing, the one-in-hand limit, the refusals with
// their reasons, drop rules (named, unnamed, /soltar from the chat, leaving the world), and where a dropped thing lands.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as clienteChat } from "../features/chat/client.ts";
import { cogibles, CERCA_M, EN_MANOS_MAX, NADIE } from "../features/cogibles/feature.ts";
import { crearCogibles, leerCosa, ID_RE } from "../features/cogibles/server.ts";
import type { Cosa } from "../features/cogibles/server.ts";
import { crearCliente } from "../features/cogibles/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const SHA = "ab".repeat(32);
const CAJA: Cosa = { id: "caja", nombre: "Caja", x: 0, z: 0 };
const LLAVE: Cosa = { id: "llave", nombre: "Llave", x: 1, z: 0 };

function mundo(n: number, cosas: Cosa[], activo?: (sha: string, ext: string) => boolean) {
  const log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearCogibles({ cosas })], log: (l) => log.push(l), identitySign: sign, activo });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearCliente(), ch = clienteChat(() => 1e9 * (i + 1));
    const s = new ClientSession(t, { identity: keeper(), features: [...c.parts, ch.part], view: { label() {}, bounce() {}, place() {}, lleva() {} } });
    return { t, s, c: c.cogibles, chat: ch.chat };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  return { inst, pages, pump, place, log };
}
const eventos = (s: ClientSession, ev: string) => s.features.log.filter((l) => l.feature === "cogibles" && l.event === ev);
const ultimoMotivo = (s: ClientSession) => String(eventos(s, "rechazado").at(-1)?.msg.motivo ?? "");

test("cogibles: the declaration meets the plug's rules; one thing in hand per person; nobody is -1", () => {
  assert.deepEqual(cogibles.issues, []);
  assert.equal(EN_MANOS_MAX, 1);
  assert.equal(NADIE, -1);
});

test("cogibles: leerCosa rejects a bad id, position or model hash with a reason, and clamps the numbers", () => {
  for (const id of ["", "Caja", "-a", "a b", "x".repeat(17)]) assert.equal(typeof leerCosa({ id, x: 0, z: 0 }), "string", id);
  assert.match(String(leerCosa({ id: "c", x: "no", z: 0 })), /x y z/);
  assert.match(String(leerCosa({ id: "c", x: 0, z: 0, modelo: "abc" })), /sha256/);
  assert.match(String(leerCosa({ id: "c", x: 0, z: 0, modelo: "AB".repeat(32) })), /sha256/, "upper case is not a sha256 as written by the library");
  const ok = leerCosa({ id: "c", x: 0, z: 0, modelo: SHA, escala: 99, radio: 0, y: -999, nombre: "" }) as Cosa;
  assert.deepEqual([ok.modelo, ok.escala, ok.radio, ok.y, ok.nombre], [SHA, 4, 1, -100, "Cosa"]);
  assert.equal((leerCosa({ id: "c", x: 0, z: 0 }) as Cosa).modelo, "", "no model = the house box");
  assert.ok(ID_RE.test("caja-1") && !ID_RE.test("Caja"));
});

test("cogibles: a bad line is left out with a logged reason; a model the server lacks falls back to the house box", () => {
  const { log, pages: [a], pump } = mundo(1, [{ id: "Mala!", nombre: "x", x: 0, z: 0 }, { ...CAJA, modelo: SHA }, { ...LLAVE, modelo: SHA }], (sha) => false);
  pump(3);
  assert.ok(log.some((l) => /cogibles: id «Mala!».*no se pone/.test(l)), log.join("\n"));
  assert.ok(log.some((l) => /cogibles: 2 cosa\(s\)/.test(l)));
  assert.ok(log.some((l) => /«caja»: este servidor no tiene el modelo/.test(l)));
  assert.deepEqual(a.c.lista().map((c) => [c.id, c.modelo]), [["caja", ""], ["llave", ""]]);
});

test("cogibles: a model the server has is kept in the state", () => {
  const vistos: string[] = [];
  const { pages: [a], pump } = mundo(1, [{ ...CAJA, modelo: SHA }], (sha, ext) => { vistos.push(`${sha}.${ext}`); return true; });
  pump(3);
  assert.equal(a.c.lista()[0].modelo, SHA);
  assert.deepEqual(vistos, [`${SHA}.glb`], "asked as a .glb");
});

test("cogibles: coger from close by hands it over, announces it to who is near, and the thing moves to the carrier", () => {
  const { pages: [a, b], pump, place } = mundo(2, [CAJA]);
  pump(3); place(a.s.entity, 1, 1); place(b.s.entity, -3, 0); pump(4);
  assert.deepEqual(a.c.lista().map((c) => [c.portador, c.x, c.z, c.radio]), [[NADIE, 0, 0, 2]], "on the floor, offered from 2 m");
  assert.ok(a.c.coger("caja").ok); pump(3);
  const c = b.c.lista()[0];
  assert.equal(c.portador, a.s.entity);
  assert.equal(c.radio, 0, "no one is offered «coger» while it is carried");
  assert.ok(Math.abs(c.x - 1) < 0.05 && Math.abs(c.z - 1) < 0.05, `follows the carrier: ${c.x}, ${c.z}`);
  const ev = eventos(b.s, "cambio").at(-1)!.msg;
  assert.equal(ev.quien, a.s.entity); assert.equal(ev.cosa, "caja"); assert.equal(ev.que, "cogida"); assert.match(String(ev.texto), /coge Caja$/);
});

test("cogibles: an unknown id is refused to the sender only, with the id in the reason", () => {
  const { pages: [a, b], pump, place } = mundo(2, [CAJA]);
  pump(3); place(a.s.entity, 1, 0); place(b.s.entity, 1, 0); pump(4);
  assert.ok(a.c.coger("fantasma").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /No hay ninguna cosa «fantasma»/);
  assert.equal(eventos(b.s, "rechazado").length, 0);
  assert.deepEqual(a.c.mias(), []);
});

test("cogibles: too far is refused with the thing's name and it stays on the floor", () => {
  const { pages: [a], pump, place } = mundo(1, [CAJA]);
  pump(3); place(a.s.entity, 50, 0); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /Acércate a Caja para cogerla/);
  assert.equal(a.c.lista()[0].portador, NADIE);
});

test("cogibles: a double take by the same person is refused («Ya llevas»), the thing stays with them", () => {
  const { pages: [a], pump, place } = mundo(1, [CAJA]);
  pump(3); place(a.s.entity, 1, 0); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  pump(10);
  assert.ok(a.c.coger("caja").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /Ya llevas Caja/);
  assert.deepEqual(a.c.mias(), ["caja"]);
});

test("cogibles: a thing someone else carries is refused naming the carrier; it does not change hands", () => {
  const { pages: [a, b], pump, place } = mundo(2, [CAJA]);
  pump(3); place(a.s.entity, 1, 0); place(b.s.entity, 1, 1); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  assert.ok(b.c.coger("caja").ok); pump(3);
  assert.match(ultimoMotivo(b.s), /Caja la lleva Persona \d+|Caja la lleva .+\./);
  assert.equal(b.c.lista()[0].portador, a.s.entity);
  assert.deepEqual(b.c.mias(), []);
});

test("cogibles: with one thing in hand a second one is refused until the first is dropped", () => {
  const { pages: [a], pump, place } = mundo(1, [CAJA, LLAVE]);
  pump(3); place(a.s.entity, 0.5, 0); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  pump(10);
  assert.ok(a.c.coger("llave").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /Ya llevas algo: suéltalo antes/);
  assert.deepEqual(a.c.mias(), ["caja"]);
  pump(10);
  assert.ok(a.c.soltar().ok); pump(3);
  pump(10);
  assert.ok(a.c.coger("llave").ok); pump(3);
  assert.deepEqual(a.c.mias(), ["llave"]);
});

test("cogibles: soltar leaves the thing where the carrier stands, with its radius back, and tells who is near", () => {
  const { pages: [a, b], pump, place } = mundo(2, [CAJA]);
  pump(3); place(a.s.entity, 1, 0); place(b.s.entity, 2, 2); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  place(a.s.entity, -4, 7); pump(2);
  pump(10);
  assert.ok(a.c.soltar("caja").ok); pump(3);
  const c = b.c.lista()[0];
  assert.equal(c.portador, NADIE); assert.equal(c.radio, 2, "its own radius is back");
  assert.ok(Math.abs(c.x + 4) < 0.05 && Math.abs(c.z - 7) < 0.05, `dropped at (-4, 7): ${c.x}, ${c.z}`);
  assert.ok(c.y >= 0, "never below the floor");
  const ev = eventos(a.s, "cambio").at(-1)!.msg;
  assert.equal(ev.que, "soltada"); assert.match(String(ev.texto), /suelta Caja$/);
});

test("cogibles: soltar with an empty name drops what you carry; with nothing in hand, or a name you do not carry, it is refused", () => {
  const { pages: [a, b], pump, place } = mundo(2, [CAJA, LLAVE]);
  pump(3); place(a.s.entity, 0.5, 0); place(b.s.entity, 0.5, 0); pump(4);
  assert.ok(a.c.soltar().ok); pump(3);
  assert.match(ultimoMotivo(a.s), /^No llevas nada\.$/);
  assert.ok(a.c.coger("caja").ok); pump(3);
  pump(10);
  assert.ok(b.c.soltar("caja").ok); pump(3);
  assert.match(ultimoMotivo(b.s), /No llevas «caja»/, "b cannot drop what a carries");
  assert.equal(b.c.lista().find((c) => c.id === "caja")!.portador, a.s.entity);
  assert.ok(a.c.soltar("llave").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /No llevas «llave»/);
  pump(10);
  assert.ok(a.c.soltar().ok); pump(3);
  assert.equal(a.c.lista().find((c) => c.id === "caja")!.portador, NADIE);
});

test("cogibles: /soltar in the chat drops what you carry, and /soltar with nothing in hand answers «No llevas nada»", () => {
  const { pages: [a], pump, place } = mundo(1, [CAJA]);
  pump(3); place(a.s.entity, 0.5, 0); pump(4);
  assert.ok(a.chat.decir("/soltar").ok); pump(3);
  assert.match(ultimoMotivo(a.s), /^No llevas nada\.$/);
  assert.ok(a.c.coger("caja").ok); pump(3);
  assert.deepEqual(a.c.mias(), ["caja"]);
  assert.ok(a.chat.decir("/soltar", "zona").ok); pump(3);
  assert.deepEqual(a.c.mias(), [], "the chat order let go of it");
  assert.equal(a.c.lista()[0].portador, NADIE);
  assert.ok(!a.chat.lineas.some((l) => /Nadie atiende/.test(l.texto)), "the order was heard by this feature, not left unanswered");
});

test("cogibles: other chat orders are not taken (false: the chat tells the sender nobody answers)", () => {
  const { pages: [a], pump, place } = mundo(1, [CAJA]);
  pump(3); place(a.s.entity, 0.5, 0); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  assert.ok(a.chat.decir("/soltarlo todo").ok); pump(3);
  assert.deepEqual(a.c.mias(), ["caja"], "«soltarlo» is not «soltar»");
  assert.ok(a.chat.lineas.some((l) => /Nadie atiende/.test(l.texto)));
});

test("cogibles: leaving the world drops what you carry where you stood, silently for the log, and it can be taken again", () => {
  const { inst, pages: [a, b], pump, place, log } = mundo(2, [{ ...CAJA, x: 3, z: 4 }]);
  pump(3); place(a.s.entity, 3, 4); place(b.s.entity, 3, 5); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  assert.equal(b.c.lista()[0].portador, a.s.entity, "a carries it before leaving");
  place(a.s.entity, 5, 6); pump(2);
  const lineasAntes = log.filter((l) => /suelta Caja/.test(l)).length;
  inst.disconnect(a.s.entity); for (let i = 0; i < 3; i++) { b.t.flush(); inst.tick(); b.t.flush(); }
  const c = b.c.lista()[0];
  assert.equal(c.portador, NADIE);
  assert.ok(Math.abs(c.x - 5) < 0.05 && Math.abs(c.z - 6) < 0.05, `at (5, 6): ${c.x}, ${c.z}`);
  assert.equal(log.filter((l) => /suelta Caja/.test(l)).length, lineasAntes, "no log line for a drop caused by leaving");
  assert.equal(eventos(b.s, "cambio").at(-1)!.msg.que, "soltada", "but who is near still hears it");
  assert.ok(b.c.coger("caja").ok); pump(3);
  assert.deepEqual(b.c.mias(), ["caja"]);
});

test("cogibles: the take event reaches only who is within CERCA_M", () => {
  const { pages: [a, cerca, lejos], pump, place } = mundo(3, [CAJA]);
  pump(3); place(a.s.entity, 0.5, 0); place(cerca.s.entity, CERCA_M - 5, 0); place(lejos.s.entity, CERCA_M + 25, 0); pump(4);
  assert.ok(a.c.coger("caja").ok); pump(3);
  assert.equal(eventos(cerca.s, "cambio").length, 1);
  assert.equal(eventos(lejos.s, "cambio").length, 0);
});
