// The refusals of fighting and climbing follow the world's language (B5-01): English in an `en` world, today's Spanish otherwise.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ServerPart } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import luchaDeCasa, { crearLucha } from "../features/lucha/server.ts";
import { conMundo } from "../features/mundo.ts";
import { crearCliente as crearClienteLucha } from "../features/lucha/client.ts";
import { crearTrepar } from "../features/trepar/server.ts";
import { crearCliente as crearClienteTrepar } from "../features/trepar/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const G = { id: "g1", especie: "guardian-crisalida", x: 10, z: 0, y: 0 };

/** One person in a world with the given pieces; `refusals` collects every reason the server gave them. */
function world(features: ServerPart[], mayFlip: boolean) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features, log: () => {}, identitySign: sign, puede: () => mayFlip });
  const t = inst.join(0), lucha = crearClienteLucha(), trepar = crearClienteTrepar(), refusals: string[] = [];
  const s = new ClientSession(t, { features: [lucha.part, trepar.parts[0]], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, place() {}, tag() {}, numero() {}, here: () => ({ x: 11, y: 0, z: 0 }) } });
  s.features.tap((_f, e, m) => { if (e === "rechazado") refusals.push(String(m.motivo)); });
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  const send = (feature: string, intent: string, msg: Record<string, unknown>) => { s.features.send(feature, intent, msg); pump(3); };
  pump(2);
  return { send, refusals };
}

/** Every refusal these two pieces can give a lone person, in a fixed order. */
function refusalsIn(idioma: string | undefined): string[] {
  const out: string[] = [];
  const fight = world([crearLucha({ criaturas: [G], semilla: 7, pvp: false, idioma })], true);
  fight.send("lucha", "golpear", { objetivo: "p:999" });
  fight.send("lucha", "golpear", { objetivo: "c:nobody" });
  fight.send("lucha", "habilidad", { objetivo: "c:nobody", cual: "corte-breve" });
  fight.send("lucha", "habilidad", { objetivo: "c:g1", cual: "discontinuidad" });
  out.push(...fight.refusals);
  const stranger = world([crearTrepar(null, undefined, idioma)], false);
  stranger.send("trepar", "encender", { activa: true });
  stranger.send("trepar", "trepar", { on: true });
  out.push(...stranger.refusals);
  const director = world([crearTrepar(null, undefined, idioma)], true);
  director.send("trepar", "encender", { activa: false });
  director.send("trepar", "encender", { activa: true });
  director.send("trepar", "encender", { activa: true });
  out.push(...director.refusals);
  const broken = world([crearTrepar(null, { leer: () => [], escribir: () => {} }, idioma)], true);
  broken.send("trepar", "encender", { activa: true });
  out.push(...broken.refusals);
  return out;
}

const ENGLISH = [
  "There is nobody to strike there.",
  "There is no creature «c:nobody».",
  "There is no creature «c:nobody».",
  "Not enough Charge for Discontinuidad (0/55).", // the ability's own name stays
];

test("an English world hears every fighting and climbing refusal in English", () => {
  const got = refusalsIn("en");
  assert.deepEqual(got.slice(0, ENGLISH.length), ENGLISH);
  assert.equal(got.length, 9, got.join("\n"));
  const spanish = refusalsIn("es");
  got.forEach((r, i) => { assert.notEqual(r, spanish[i]); assert.doesNotMatch(r, /[áéíóúñ¿¡]/i, r); });
});

test("a world without a language, or in Spanish, hears the same Spanish as before", () => {
  const got = refusalsIn(undefined);
  assert.deepEqual(refusalsIn("es"), got);
  assert.equal(got.length, 9, got.join("\n"));
  assert.equal(got[0], "Ahí no hay nadie a quien golpear.");
  assert.equal(got[4], "Encender o apagar una pieza del mundo es cosa de quien dirige aquí (permiso «Gestionar rituales», o el báculo del Director) o de quien manda en el mundo.".slice(0, got[4].length));
  assert.equal(got.at(-1), "trepar.json no es un objeto JSON: arréglalo a mano antes de usar el interruptor.".slice(0, got.at(-1)!.length));
});

test("a world's own language reaches both pieces through the world loader, with no file of theirs", () => {
  const parts = conMundo([luchaDeCasa, crearTrepar()], () => undefined, () => {}, undefined, { idioma: "en" });
  const w = world(parts, false);
  w.send("lucha", "golpear", { objetivo: "p:999" });
  w.send("trepar", "trepar", { on: true });
  assert.deepEqual(w.refusals, ["There is nobody to strike there.", "Climbing is switched off in this world (whoever directs switches it on in Features)."]);
});
