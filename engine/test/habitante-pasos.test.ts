// An inhabitant checks what it did and goes on, inside ONE request. A real button and the real build feature;
// a scripted brain that reads the material like a model would. No model is ever called.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Guion, HZ } from "../packages/agent/src/guion.ts";
import { Mente } from "../packages/agent/src/mente.ts";
import { Topes } from "../packages/agent/src/cerebro.ts";
import { GASTO_ENCARGO, leerGasto, leerPasos, PASOS, PASOS_MAX, respuestaPasos } from "../packages/agent/src/pasos.ts";
import type { Cerebro, Llamada, Peticion } from "../packages/agent/src/cerebro.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import { TurnosDelDia } from "../packages/agent/src/tope-diario.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import chatServer from "../features/chat/server.ts";
import gestosServer from "../features/gestos/server.ts";
import { crearBotones } from "../features/botones/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearInventario } from "../features/inventario/server.ts";

const guests = signer("una-clave-de-invitados-larga"), agents = signer("otra-clave-de-agentes-larga");
const NOW = Date.parse("2026-12-24T12:00:00Z");
const LIA = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const BIBLIOTECA = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as { id: string; nombre: string; modelo: string }[];
const BOTON = { x: 8, z: 0 };
const rolesFalso = serverPart(defineFeature({ id: "roles", version: 1, describe: "test stand-in for the roles feature's event «ia»",
  events: { ia: { describe: "an AI is here", fields: { quien: { kind: "int", min: 0, max: 65535 }, escalon: { kind: "int", min: 0, max: 4, default: 0 } }, announce: "silent" } } }),
(api: ServerApi) => { api.onIdentify((e, w) => { if (w.id === "ia-lia") api.emit("ia", { quien: e, escalon: 4 }, "server"); }); });
/** Test donor: Lía arrives with a sword in her Bag. */
const regalo = serverPart(defineFeature({ id: "regalo", version: 1, describe: "test donor",
  intents: { dame: { describe: "ask", spoken: "pedir un objeto", fields: { clase: { describe: "what", kind: "text", maxBytes: 32 } } } },
  events: { otorga: { describe: "gives", fields: { quien: { kind: "int", min: 0, max: 65535 }, tipo: { kind: "enum", values: ["arma", "reliquia", "token"] }, clase: { kind: "text", maxBytes: 32 }, nombre: { kind: "text", maxBytes: 40 } }, announce: "silent" } } }),
(api: ServerApi) => { api.on("dame", (e, m) => { api.emit("otorga", { quien: e, tipo: "reliquia", clase: String(m.clase), nombre: String(m.clase) }, "server"); }); });

type Plan = { texto: string; acciones: Llamada[] };
type Piensa = (material: string, n: number) => Plan;
const USAR: Llamada = { nombre: "usar", entrada: { cosa: "botones/rojo" } }, IR: Llamada = { nombre: "ir_a", entrada: BOTON };
const pon = (x: number, nombre: string): Llamada => ({ nombre: "colocar", entrada: { modelo: "bloque", x, z: 3, nombre } });
/** Decides only from what it reads: try, walk if too far, press, and check. */
const lista: Piensa = (m) => {
  const pasos = m.slice(m.indexOf("Lo que llevas de ESTE encargo"));
  if (!m.includes("Lo que llevas de ESTE encargo")) return { texto: "Hecho, pulsado.", acciones: [USAR] };
  if (/usar botones\/rojo · hecho/.test(pasos)) return { texto: "Listo.", acciones: [] };
  return /ir a x 8 z 0 · hecho/.test(pasos) ? { texto: "Pulsado.", acciones: [USAR] } : { texto: "Voy.", acciones: [IR] };
};

async function mundo(piensa: (material: string, n: number) => Plan | Promise<Plan>, o: { porMinuto?: number; pasos?: number; gasto?: number; tokens?: number; topeDiario?: number; alDia?: number } = {}) {
  const permiso = { construir: true }, reloj = { ms: 0 };
  const inst = new Instance({ seed: 3, capacity: 16, k: 8, snapshotEvery: 2, features: [chatServer, gestosServer, crearBotones({ botones: [{ id: "rojo", nombre: "Botón rojo", ...BOTON }] }), crearObjetos(), rolesFalso, regalo, crearInventario({ donantes: [["regalo", "otorga"]], objetos: () => [] })], log: () => {}, identitySign: guests, now: () => NOW,
    agentes: { sign: agents, nombre: (id) => (id === "lia" ? "Lía" : null) }, puede: (w, accion) => accion === "construir" && !!w && permiso.construir });
  const t = inst.join(0), s = new ClientSession(t, { identity: { load: () => null, save: () => {} } }), oye: string[] = [];
  s.features.tap((f, e, m) => { if (f === "chat" && e === "dicho" && String(m.nombre).startsWith("Lía")) oye.push(String(m.texto)); });
  const c = new Cuerpo(inst.join(0), emitirAgente(agents, "lia", today(NOW)));
  const h: Habitante = { ...LIA, escalon: 4, saludo: { ...LIA.saludo, radio: 0 }, cerebro: { persona: LIA.cerebro!.persona, obraPorPersona: 20, ...(o.topeDiario === undefined ? {} : { topeDiario: o.topeDiario }) } };
  const g = new Guion(c, h), vistas: Peticion[] = [], log: string[] = [], turnos = new TurnosDelDia();
  const usos: string[] = [], use = c.s.features.use.bind(c.s.features);
  c.s.features.use = (f, k) => { usos.push(`${f}/${k}`); return use(f, k); };
  const cerebro: Cerebro = { nombre: "guion", async pensar(p) {
    vistas.push(p);
    return { ...await piensa(p.mensajes.at(-1)!.content, vistas.length), uso: { entrada: o.tokens ?? 0, salida: 0, cache: 0 } };
  } };
  const topes = new Topes({ porMinuto: o.porMinuto ?? 50, ...(o.alDia ? { alDia: o.alDia } : {}) });
  const mente = new Mente({ guion: g, cerebro, topes, turnos, biblioteca: BIBLIOTECA, ahora: () => NOW + reloj.ms, log: (l) => log.push(l), ...(o.pasos ? { pasos: o.pasos } : {}), ...(o.gasto ? { gastoEncargo: o.gasto } : {}) });
  const vivir = async (ticks: number, hasta: () => boolean = () => false) => {
    for (let k = 0; k < ticks && !hasta(); k++) { t.flush(); s.tick(0, 0); g.paso(); inst.tick(); await new Promise((r) => setImmediate(r)); }
  };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  await vivir(4); place(c.entidad, 0, 0); place(s.entity, 2, 0); g.modo = "quieta"; await vivir(HZ * 3);
  const decir = (texto: string) => assert.ok(s.features.send("chat", "decir", { texto }).ok);
  return {
    c, mente, vistas, log, oye, usos, permiso, reloj, turnos, decir, vivir,
    pulsaciones: () => Number(c.s.features.stateOf("botones").get("rojo")?.pulsaciones ?? 0),
    objetos: () => [...c.s.features.stateOf("objetos").values()].map((v) => String(v.nombre)),
    pedir: async (texto: string) => {
      decir(texto); await vivir(HZ, () => mente.ocupada);
      for (let k = 0; k < 2400 && mente.ocupada; k++) { await vivir(1); await new Promise((r) => setTimeout(r, 1)); }
      assert.equal(mente.ocupada, false, "the request ended"); await vivir(6);
    },
  };
}

test("1 · four steps: it tries, walks, presses the button and checks it, in one request", async () => {
  const m = await mundo(lista, { pasos: 4 });
  await m.pedir("Lía, pulsa el botón rojo");
  assert.equal(m.vistas.length, 4, m.log.join("\n"));
  assert.equal(m.pulsaciones(), 1, "pressed once, by the world's count");
  assert.deepEqual(m.usos, ["botones/rojo"], "out of reach it is not even sent");
  assert.match(m.vistas[1].mensajes.at(-1)!.content, /SIN HACER: no la tengo al alcance/);
  assert.match(m.oye.at(-1)!, /Usé «Botón rojo»/);
  assert.doesNotMatch(m.oye.at(-1)!, /No pude|Paro aquí/, "a failure put right later is not told");
});

test("2 · born at one step: one call, nothing about steps in the prompt; the variables are read with care", async () => {
  const m = await mundo(lista);
  await m.pedir("Lía, pulsa el botón rojo");
  assert.equal(m.vistas.length, 1);
  assert.doesNotMatch(m.vistas[0].sistema + m.vistas[0].mensajes.at(-1)!.content, /por pasos|ESTE encargo/);
  assert.equal(m.pulsaciones(), 0);
  assert.equal(PASOS, 1);
  assert.deepEqual([undefined, "", "0", "-2", "2.5", "x", "4", "999"].map(leerPasos), [1, 1, 1, 1, 1, 1, 4, PASOS_MAX]);
  assert.deepEqual([undefined, "0", "9000"].map(leerGasto), [GASTO_ENCARGO, GASTO_ENCARGO, 9000]);
});

test("3a · cancelling while it walks ends the request: no more calls, no press, the body stops", async () => {
  const m = await mundo(lista, { pasos: 4 });
  m.decir("Lía, pulsa el botón rojo");
  await m.vivir(HZ * 5, () => m.c.meta?.tipo === "ir" && m.c.posicion().x > 1);
  assert.equal(m.c.meta?.tipo, "ir");
  m.decir("Lía, cancela");
  await m.vivir(HZ * 6);
  assert.equal(m.mente.ocupada, false);
  assert.equal(m.vistas.length, 2); assert.equal(m.pulsaciones(), 0); assert.equal(m.c.meta, null);
  assert.ok(m.c.posicion().x < 7, "it did not get there");
  assert.match(m.oye.at(-1)!, /Cancelo lo pendiente/);
});

test("3b · losing the permission half way ends it before the next call, and the receipt keeps what was done", async () => {
  const m = await mundo((_, n) => { if (n === 2) m.permiso.construir = false; return { texto: "Puestos los tres.", acciones: [pon(n, `pieza ${n}`)] }; }, { pasos: 4 });
  await m.pedir("Lía, pon tres bloques");
  assert.equal(m.vistas.length, 2, "it was not asked a third time");
  assert.deepEqual(m.objetos(), ["pieza 1"]);
  assert.match(m.oye.at(-1)!, /He puesto.*pieza 1.*Paro aquí/s);
  assert.doesNotMatch(m.oye.at(-1)!, /Puestos los tres/);
});

test("4a · every step counts in the inhabitant's day: with 2 left it takes 2, and says why it stops", async () => {
  const m = await mundo(lista, { pasos: 4, topeDiario: 2 });
  await m.pedir("Lía, pulsa el botón rojo");
  assert.equal(m.vistas.length, 2); assert.equal(m.turnos.usados("lia", NOW), 2);
  assert.match(m.oye.at(-1)!, /Paro aquí: llegué a mi tope de hoy/);
  const s = await mundo(lista, { pasos: 4, alDia: 3 }); // the service's own daily cap
  await s.pedir("Lía, pulsa el botón rojo");
  assert.equal(s.vistas.length, 3);
  assert.match(s.oye.at(-1)!, /Paro aquí: llegué a mi tope de consultas/);
});

test("4b · a request has its own spending cap, and a brain that never finishes stops at its steps", async () => {
  const m = await mundo(lista, { pasos: 8, tokens: 400, gasto: 1000 });
  await m.pedir("Lía, pulsa el botón rojo");
  assert.equal(m.vistas.length, 2, "a third call would have made 1,200 of 1,000");
  assert.match(m.oye.at(-1)!, /Paro aquí: llegué al tope de gasto de este encargo/);
  const b = await mundo((_, n) => ({ texto: "Sigo.", acciones: [{ nombre: "ir_a", entrada: { x: n % 2, z: 1 } }] }), { pasos: 3 });
  await b.pedir("Lía, da vueltas");
  assert.equal(b.vistas.length, 3);
  assert.match(b.oye.at(-1)!, /Paro aquí: he usado mis 3 pasos/);
});

test("5 · the last words add up what the world confirmed in all the steps, not what the brain claims", async () => {
  const planes: Plan[] = [{ texto: "Pongo.", acciones: [pon(1, "mesa")] }, { texto: "Otra.", acciones: [pon(3, "silla"), pon(400, "torre")] }, { texto: "He puesto las tres.", acciones: [] }];
  const m = await mundo((_, n) => planes[n - 1], { pasos: 4 });
  await m.pedir("Lía, pon una mesa, una silla y una torre");
  assert.equal(m.vistas.length, 3); assert.deepEqual(m.objetos().sort(), ["mesa", "silla"]);
  const dicho = m.oye.at(-1)!;
  assert.match(dicho, /mesa/); assert.match(dicho, /silla/); assert.match(dicho, /No (he podido|pude)[^.]*torre/);
  assert.doesNotMatch(dicho, /las tres/);
});

test("5b · its own Bag: «done» only when the Bag shows the new slot", async () => {
  const m = await mundo((_, n) => (n === 1 ? { texto: "Ya.", acciones: [{ nombre: "ordenar", entrada: { id: m.c.bolsa().objetos[0].id, hueco: 5 } }] } : { texto: "Colocada.", acciones: [] }), { pasos: 2 });
  m.c.hacer("regalo", "dame", { clase: "espada" }); await m.vivir(8);
  await m.pedir("Lía, pon la espada en el hueco 5");
  assert.equal(m.c.bolsa().objetos[0].hueco, 4);
  assert.match(m.vistas[1].mensajes.at(-1)!.content, /ordenar espada al hueco 5 · hecho/);
  assert.match(m.oye.at(-1)!, /Colocada\. Ordené «espada»/);
});

// The money: a brain that never says it is done, and every way a step can go wrong. No path may ask more than its caps allow.
const NUNCA: [string, Llamada][] = [
  ["a walk", IR], ["a walk too far", { nombre: "ir_a", entrada: { x: 900, z: 0 } }], ["a use out of reach", USAR],
  ["a thing that is not there", { nombre: "usar", entrada: { cosa: "botones/azul" } }], ["a broken build", { nombre: "colocar", entrada: {} }],
  ["a move of nothing", { nombre: "mover", entrada: { id: "o999" } }], ["an empty Bag", { nombre: "ordenar", entrada: {} }], ["an undo of nothing", { nombre: "deshacer", entrada: {} }],
];
const siempre = (l: Llamada) => (): Plan => ({ texto: "Sigo.", acciones: [l] });

test("6 · a brain that is never done asks at most the steps of the request, whatever fails; no caller can open the loop", async () => {
  for (const [que, l] of NUNCA) {
    const m = await mundo(siempre(l), { pasos: 3 });
    await m.pedir("Lía, hazlo");
    assert.equal(m.vistas.length, 3, que);
  }
  for (const [pasos, tope] of [[999, PASOS_MAX], [Infinity, 1], [NaN, 1], [2.5, 1], [-1, 1]]) {
    const m = await mundo(async () => { await new Promise((r) => setTimeout(r, 30)); return siempre(USAR)(); }, { pasos }); // as slow as a model, so the world keeps the permission renewals
    await m.pedir("Lía, hazlo");
    assert.equal(m.vistas.length, tope, `pasos ${pasos}`);
  }
});

test("7 · a failed call is never retried, and a usage that is not a number stops the request", async () => {
  for (const falla of [1, 2, 3]) {
    const m = await mundo((_, n) => { if (n === falla) throw new Error("HTTP 529"); return siempre(USAR)(); }, { pasos: 8 });
    await m.pedir("Lía, hazlo"); await m.vivir(HZ * 3);
    assert.equal(m.vistas.length, falla);
    if (falla > 1) assert.match(m.oye.at(-1)!, /Paro aquí: no pude pensar el paso siguiente/);
  }
  const m = await mundo(siempre(USAR), { pasos: 8, tokens: NaN });
  await m.pedir("Lía, hazlo");
  assert.equal(m.vistas.length, 1);
});

test("8 · request after request, the daily and per-minute caps hold", async () => {
  for (const o of [{ topeDiario: 5 }, { alDia: 5 }]) {
    const m = await mundo(siempre(USAR), { pasos: 4, ...o });
    for (let k = 0; k < 4; k++) { await m.pedir("Lía, hazlo"); await m.vivir(HZ * 3); m.reloj.ms += 61_000; } // a minute later: only the caps under test are left
    assert.equal(m.vistas.length, 5, JSON.stringify(o));
  }
});

test("9 · cancelled or forbidden while the model thinks: nothing of that answer is sent and nothing more is asked", async () => {
  for (const cortar of ["cancel", "permission"]) {
    let soltar = () => {};
    const m = await mundo((_, n) => (n === 1 ? siempre(USAR)() : new Promise<Plan>((ok) => { soltar = () => ok(siempre(pon(1, "tarde"))()); })), { pasos: 4 });
    m.decir("Lía, hazlo");
    for (let k = 0; k < 400 && m.vistas.length < 2; k++) { await m.vivir(1); await new Promise((r) => setTimeout(r, 1)); }
    assert.equal(m.vistas.length, 2);
    if (cortar === "cancel") m.decir("Lía, cancela"); else m.permiso.construir = false;
    await m.vivir(HZ);
    soltar(); await m.vivir(HZ * 4, () => !m.mente.ocupada);
    assert.equal(m.mente.ocupada, false, cortar); assert.equal(m.vistas.length, 2, cortar); assert.deepEqual(m.objetos(), [], cortar);
  }
});

test("10 · what stopped a walk is said in the asker's language", () => {
  const h = [{ accion: "ir a x 8 z 0", ok: false, motivo: "me quedé a 3.0 m", cuerpo: { tipo: "ir" as const, nombre: "" } }];
  assert.equal(respuestaPasos("", h, "", 4, "en", 190), "I couldn't get there: I stopped 3.0 m short.");
});

test("8b · within one minute, a request's steps use up the person's and the service's minute", async () => {
  for (const [o, total] of [[{}, 4], [{ porMinuto: 5 }, 4], [{ porMinuto: 2 }, 2]] as const) {
    const m = await mundo(siempre(USAR), { pasos: 4, ...o });
    for (let k = 0; k < 3; k++) { await m.pedir("Lía, hazlo"); await m.vivir(HZ * 3); }
    assert.equal(m.vistas.length, total, JSON.stringify(o));
  }
});
