// A world whose ficha says English reads English refusals from the Game Director, the web screens and the cable's undo
// and editor too; a Spanish world, or a caller that gives no language, keeps the Spanish ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import { crearCliente as clienteDirector } from "../features/director/client.ts";
import { crearCliente as clienteWeb } from "../features/web/client.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { RECEPTORES_MAX } from "../features/disparadores/feature.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import type { ClientPart, ServerPart } from "../packages/feature/src/index.ts";

const sign = signer("una-clave-de-prueba-larga");

function mundo(features: ServerPart[], clientes: () => ClientPart[], puede: (e: number) => boolean = () => false) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features, identitySign: sign, puede: (_w, _a, e) => puede(e) });
  const pages = [0, 1].map((i) => {
    const t = inst.join(i);
    let k: string | null = null;
    return { t, s: new ClientSession(t, { identity: { load: () => k, save: (x) => { k = x; } }, features: clientes() }) };
  });
  const pump = (n = 40) => { for (let i = 0; i < n; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  pump();
  const pide = (i: number, pieza: string, verbo: string, m: Record<string, unknown>) => { const r = pages[i]!.s.features.send(pieza, verbo, m as never); assert.equal(r.ok, true, `${pieza}.${verbo}: ${JSON.stringify(r)}`); pump(); };
  const ultimo = (i: number, pieza: string) => String(pages[i]!.s.features.log.filter((l) => l.feature === pieza && l.event === "rechazado").at(-1)?.msg.motivo ?? "");
  return { pide, ultimo };
}

function rechazos(idioma: string | undefined) {
  const partes = conMundo(funciones, () => undefined, () => {}, undefined, idioma === undefined ? {} : { idioma }).filter((p) => p.feature.id === "director" || p.feature.id === "web");
  const m = mundo(partes, () => [clienteDirector().part as ClientPart, clienteWeb().part as ClientPart]);
  m.pide(0, "director", "narrar", { texto: "x" });
  m.pide(0, "web", "quitar", { id: "w1" });
  return { director: m.ultimo(0, "director"), web: m.ultimo(0, "web") };
}

test("conMundo: an English (or unknown-language) world's director and web screens refuse in English", () => {
  for (const idioma of ["en", "pt-br"]) {
    const r = rechazos(idioma);
    assert.match(r.director, /^Directing needs/, idioma);
    assert.match(r.web, /^Putting up or taking down web screens/, idioma);
  }
});

test("conMundo: a Spanish world, or no language, keeps the Spanish director and web refusals", () => {
  for (const idioma of ["es", undefined]) {
    const r = rechazos(idioma);
    assert.match(r.director, /^Para dirigir hace falta/, String(idioma));
    assert.match(r.web, /^Poner o quitar pantallas web/, String(idioma));
  }
});

test("English world: the cable's blocked undo and the editor's too-many-receivers refusal are in English", () => {
  const cable = { id: "uno", nombre: "uno", tipo: "boton", x: 1, y: 0, z: 0, frase: "E", receptores: [{ accion: "suena", sonido: "din" }] };
  const m = mundo([crearObjetos(), crearDisparadores({ disparadores: leerDisparadores({ disparadores: [cable] }).disparadores, idioma: "en" })], () => [...clienteDisparadores().parts, clienteObjetos().part as ClientPart], () => true);
  const editar = (nombre: string, n = 1) => ({ disparador: "uno", nombre, tipo: "boton", senal: "", cooldown: 0, unSoloUso: false, invisible: false, mover: false, x: 0, y: 0, z: 0, receptores: JSON.stringify(Array.from({ length: n }, () => ({ accion: "suena", sonido: "din" }))) });
  m.pide(0, "disparadores", "editarDisparador", editar("x", RECEPTORES_MAX + 1));
  assert.equal(m.ultimo(0, "disparadores"), `receptores: a cable takes at most ${RECEPTORES_MAX}; remove one.`);
  m.pide(0, "disparadores", "editarDisparador", editar("mine"));
  m.pide(1, "disparadores", "editarDisparador", editar("theirs"));
  m.pide(0, "objetos", "deshacer", {});
  assert.match(m.ultimo(0, "disparadores"), /^Not undone: somebody else changed the cable «uno»/);
});
