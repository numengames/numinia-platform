// The refusals of spaces, environment, base space, functions and world settings are said in the WORLD's language: with
// the world in English none comes out in Spanish, and with no language they stay exactly as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Msg, ServerApi, ServerPart } from "../packages/feature/src/index.ts";
import { conMundo } from "../features/mundo.ts";
import espacios, { crearEspacios } from "../features/espacios/server.ts";
import entorno from "../features/entorno/server.ts";
import espacioBase from "../features/espaciobase/server.ts";
import funciones from "../features/funciones/server.ts";
import fichaMundo from "../features/ficha-mundo/server.ts";

// words only Spanish has; order names and file names that are the same in both languages are not in the list
const CASTELLANO = /[áéíóúñ¿]|(?<![/\w])(el|los|las|una|que|del|para|mundo|espacio|quien|hay|ya|puedes)(?![-.\w])/i;

/** The piece started on a bare server: every order can be given and every refusal read. */
function arrancar(part: ServerPart, puede: (accion: string) => boolean) {
  const motivos: string[] = [], ordenes = new Map<string, (e: number, m: Msg) => unknown>(), cables = new Map<string, (m: Msg) => unknown>();
  const nada = (): undefined => undefined;
  const fijo: Record<string, unknown> = {
    on: (i: string, fn: (e: number, m: Msg) => unknown) => ordenes.set(i, fn),
    listen: (f: string, i: string, fn: (m: Msg) => unknown) => cables.set(`${f}.${i}`, fn),
    emit: (ev: string, m: Msg) => { if (ev === "rechazado") motivos.push(String(m.motivo)); return 0; },
    puede: (_e: number, accion: string) => puede(accion),
    players: () => [1], who: () => ({ id: "p-1", nombre: "Ana" }), position: () => ({ x: 0, y: 0, z: 0 }),
    state: { get: nada, set: () => true, delete: nada, keys: () => [], onChange: nada },
    store: { get: nada, set: () => true, keys: () => [] },
  };
  part.setup(new Proxy(fijo, { get: (o, k) => o[k as string] ?? nada }) as unknown as ServerApi);
  return { motivos, pedir: (i: string, m: Msg = {}) => { ordenes.get(i)!(1, m); }, chat: (texto: string) => { cables.get("chat.orden")!({ quien: 1, texto }); } };
}

/** One refusal of every family of each piece, with the world in `idioma` (omitted = the house parts). */
function rechazos(idioma?: string): string[] {
  const [eEspacios, eEntorno, eBase, eFunciones, eFicha] = conMundo([espacios, entorno, espacioBase, funciones, fichaMundo], () => undefined, () => {}, () => {}, { idioma });
  const nadie = () => false, todo = () => true, out: string[] = [];
  const s = arrancar(eEspacios!, nadie);
  s.pedir("encender", { activa: true }); s.pedir("entrar", { id: "x" }); s.chat("espacio");
  const lista = idioma === undefined ? crearEspacios({ espacios: [{ id: "a", nombre: "A", x: 0, y: undefined, z: 0, radio: 8, tope: 5 }] }) : crearEspacios({ idioma, espacios: [{ id: "a", nombre: "A", x: 0, y: undefined, z: 0, radio: 8, tope: 5 }] });
  const t = arrancar(lista, nadie);
  for (const i of ["asignar", "liberar"]) t.pedir(i, { id: "a" });
  for (const i of ["nombrar", "invitar", "quitar", "colocar", "retirar"]) t.pedir(i, { id: "a" });
  t.pedir("entrar", { id: "zz" }); t.chat("espacio"); t.chat("espacio a bailar");
  const en = arrancar(eEntorno!, nadie);
  en.pedir("restaurar");
  const dirige = arrancar(eEntorno!, todo);
  dirige.pedir("preset", { nombre: "zz" });
  const b = arrancar(eBase!, nadie);
  for (const i of ["encender", "semilla", "restaurar"]) b.pedir(i);
  const bs = arrancar(eBase!, todo);
  bs.pedir("semilla", { semilla: -1 });
  const f = arrancar(eFunciones!, nadie);
  for (const funcion of ["normas", "dardos"]) f.pedir("poner", { funcion, activa: true });
  const fd = arrancar(eFunciones!, todo);
  for (const funcion of ["zz", "normas", "dardos"]) fd.pedir("poner", { funcion, activa: true });
  const fm = arrancar(eFicha!, nadie);
  fm.pedir("compartir", { quien: "todos" });
  const fmd = arrancar(eFicha!, todo);
  fmd.pedir("compartir", { quien: "todos" });
  for (const x of [s, t, en, dirige, b, bs, f, fd, fm, fmd]) out.push(...x.motivos);
  return out;
}

test("with the world in English no refusal comes out in Spanish", () => {
  const en = rechazos("en");
  assert.equal(en.length, 26, en.join("\n"));
  for (const m of en) assert.ok(!CASTELLANO.test(m), m);
});

test("with no language, or Spanish, every refusal is the Spanish one", () => {
  const es = rechazos();
  assert.deepEqual(es, rechazos("es"));
  assert.equal(es.length, 26);
  for (const m of es) assert.ok(CASTELLANO.test(m), m);
});

test("no refusal of these pieces is written at the call", () => {
  for (const pieza of ["espacios", "entorno", "espaciobase", "funciones", "ficha-mundo"]) {
    const codigo = readFileSync(new URL(`../features/${pieza}/server.ts`, import.meta.url), "utf8");
    assert.deepEqual(codigo.match(/rechazar\([a-z]+, (cerca\.length \? )?["`].*/g), null, pieza);
  }
});
