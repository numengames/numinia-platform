// Two QA sessions in a row are two world folders: the second keeps the tester's name, quests and bag, and nothing else. Synthetic ids only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { leerFoto, repetirDiario } from "../packages/server/src/datos.ts";
import type { Plegado } from "../packages/server/src/datos.ts";
import { ajustarLibro, ajustarPruebas, continuar, NOTA, ordenActual } from "../tools/qa-continuar.ts";
import { CLAVES_QA } from "../packages/server/src/qa-aventura.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const YO = "aaaabbbbcccc", ORDEN = { "qa-pruebas-x": ["uno", "dos", "tres"] };
const carpeta = () => carpetaTemporal("qa-continuar-");
const sesion = (raiz: string, s: string) => { mkdirSync(join(raiz, s, "mundo", "datos"), { recursive: true }); return join(raiz, s, "mundo"); };
const diario = (mundo: string, id: string, store: Record<string, unknown>) => writeFileSync(join(mundo, "datos", `${id}.jsonl`), Object.entries(store).map(([key, value]) => JSON.stringify({ t: "2026-01-01T00:00:00Z", v: 3, op: "k", key, value }) + "\n").join(""));
const leer = (mundo: string, id: string): Plegado => { const m: Plegado = { version: 0, state: new Map(), store: new Map() }; repetirDiario(readFileSync(join(mundo, "datos", `${id}.jsonl`), "utf8"), m); return m; };
const libro = (paso: number, hechos: string[] = []) => ({ v: 1, activas: { "qa-pruebas-x": { paso, tiene: [], hechos }, pasarela: { paso: 1, tiene: [], hechos: [] } }, hechas: ["cable-lista"], seguida: "qa-pruebas-x" });

test("the next session keeps the name, the quest book, the bag, the goods and the house avatar; not roles, bans, places nor what was built", () => {
  const raiz = carpeta(), a = sesion(raiz, "2026-01-01-0900"), b = sesion(raiz, "2026-01-01-1000");
  diario(a, "misiones", { [`p:${YO}`]: libro(1), [`c:pasarela:${YO}`]: { estado: "concedida" } });
  diario(a, "inventario", { [`i:${YO}`]: { objetos: [1] }, [`b:${YO}`]: { huecos: [] } });
  diario(a, "bienes", { "b:1": { id: "1", dueno: YO }, [`d:${YO}`]: ["b:1"], [`l:${YO}`]: { id: "1" }, i: 1 });
  diario(a, "roles", { [`n:${YO}`]: "Probadora Uno", duenos: [{ id: YO }], [`m:${YO}`]: ["x"], [`veto:${YO}`]: {}, [`ap:${YO}`]: { x: 1, y: 0, z: 1 } });
  diario(a, "avatar", { [`id:${YO}`]: { tipo: "casa", modelo: 2 }, "id:ddddeeeeffff": { tipo: "subido", sha: "0" } });
  diario(a, "pesca", { [`c:${YO}`]: { peces: {} } });
  diario(a, "qa-auto", { [`qa:${YO}`]: { pasos: { uno: { veredicto: { v: "bien" } } }, hechas: ["qa-pruebas-x"] } });
  diario(a, "objetos", { o1: { x: 1 } });
  writeFileSync(join(a, NOTA), JSON.stringify({ pruebas: ORDEN }));
  const r = continuar(raiz, "2026-01-01-1000", ORDEN);
  assert.deepEqual(r, { ok: true, de: "2026-01-01-0900", entradas: 11 });
  assert.deepEqual(leer(b, "misiones").store.get(`p:${YO}`), libro(1));
  assert.equal(leer(b, "misiones").version, 3, "the data keeps the version it was written with");
  assert.deepEqual([...leer(b, "roles").store], [[`n:${YO}`, "Probadora Uno"]]);
  assert.deepEqual([...leer(b, "inventario").store.keys()], [`i:${YO}`, `b:${YO}`]);
  assert.deepEqual([...leer(b, "bienes").store.keys()], ["b:1", `d:${YO}`, `l:${YO}`]);
  assert.deepEqual([...leer(b, "avatar").store.keys()], [`id:${YO}`], "an uploaded body stays with its session: its file is there");
  assert.equal(leer(b, "pesca").store.size, 1);
  assert.deepEqual(leer(b, "qa-auto").store.get(`qa:${YO}`), { pasos: { uno: { veredicto: { v: "bien" } } }, hechas: [] }, "a list with tests left is not finished");
  assert.equal(existsSync(join(b, "datos", "objetos.jsonl")), false, "the world itself starts new");
});

test("only whoever has a tester record (qa-auto qa:) is carried: a visitor keeps nothing; a session with no record at all copies nothing and says so", () => {
  const raiz = carpeta(), a = sesion(raiz, "2026-01-01-0900"), b = sesion(raiz, "2026-01-01-1000"), OTRO = "ddddeeeeffff";
  const dos = (f: (id: string, n: number) => Record<string, unknown>) => ({ ...f(YO, 1), ...f(OTRO, 2) });
  diario(a, "misiones", dos((q) => ({ [`p:${q}`]: libro(0), [`c:pasarela:${q}`]: { estado: "concedida" } })));
  diario(a, "inventario", dos((q) => ({ [`i:${q}`]: { objetos: [] }, [`i:${q}:1`]: { objetos: [] }, [`b:${q}`]: { huecos: [] } })));
  diario(a, "bienes", dos((q, n) => ({ [`b:${n}`]: { dueno: q }, [`f:${n}`]: { dueno: q }, [`d:${q}`]: [`b:${n}`], [`d:${q}~2`]: [`f:${n}`], [`l:${q}`]: { id: String(n) } })));
  diario(a, "roles", dos((q) => ({ [`n:${q}`]: "x" })));
  diario(a, "avatar", dos((q) => ({ [`id:${q}`]: { tipo: "casa" } })));
  diario(a, "pesca", dos((q) => ({ [`c:${q}`]: { peces: {} } })));
  diario(a, "qa-auto", { [`qa:${YO}`]: { pasos: {}, hechas: [] } });
  assert.deepEqual(continuar(raiz, "2026-01-01-1000", ORDEN), { ok: true, de: "2026-01-01-0900", entradas: 14 });
  const copiado = ["misiones", "inventario", "bienes", "roles", "avatar", "pesca", "qa-auto"].flatMap((id) => [...leer(b, id).store]);
  assert.equal(JSON.stringify(copiado).includes(OTRO), false, "nothing of the visitor");
  assert.deepEqual([...leer(b, "bienes").store.keys()], ["b:1", "f:1", `d:${YO}`, `d:${YO}~2`, `l:${YO}`]);

  const sola = carpeta(), v = sesion(sola, "2026-01-01-0900"), w = sesion(sola, "2026-01-01-1000");
  diario(v, "roles", { [`n:${OTRO}`]: "x" });
  assert.deepEqual(continuar(sola, "2026-01-01-1000", ORDEN), { ok: true, de: null, entradas: 0, sinFicha: "2026-01-01-0900" });
  assert.equal(existsSync(join(w, "datos", "roles.jsonl")), false);
});

test("a second run (the unit restarts the world) copies nothing over newer progress; a session already played is refused; no world, a clear error", () => {
  const raiz = carpeta(), a = sesion(raiz, "2026-01-01-0900"), b = sesion(raiz, "2026-01-01-1000"), c = sesion(raiz, "2026-01-01-1100");
  diario(a, "roles", { [`n:${YO}`]: "Primera" });
  diario(a, "qa-auto", { [`qa:${YO}`]: { pasos: {}, hechas: [] } });
  assert.ok(continuar(raiz, "2026-01-01-1000", ORDEN).ok);
  diario(b, "roles", { [`n:${YO}`]: "Segunda" });
  assert.deepEqual(continuar(raiz, "2026-01-01-1000", ORDEN), { ok: true, de: null, entradas: 0, ya: true });
  assert.equal(leer(b, "roles").store.get(`n:${YO}`), "Segunda");
  diario(c, "misiones", { [`p:${YO}`]: libro(0) });
  assert.equal(continuar(raiz, "2026-01-01-1100", ORDEN).ok, false);
  assert.equal(continuar(raiz, "2026-01-01-1200", ORDEN).ok, false);
});

test("the last session with anything of a person counts: an empty one in between loses nothing, a later one is never read; a snapshot reads too", () => {
  const raiz = carpeta(), a = sesion(raiz, "2026-01-01-0900"); sesion(raiz, "2026-01-01-1000"); const c = sesion(raiz, "2026-01-01-1100"), d = sesion(raiz, "2026-01-01-1200");
  writeFileSync(join(a, "datos", "roles.json"), JSON.stringify({ version: 1, state: [], store: [[`n:${YO}`, "Vieja"]] }));
  diario(a, "roles", { [`n:${YO}`]: "Probadora" });
  diario(d, "roles", { [`n:${YO}`]: "Futura" });
  diario(a, "qa-auto", { [`qa:${YO}`]: { pasos: {}, hechas: [] } });
  const foto: Plegado = { version: 0, state: new Map(), store: new Map() }; leerFoto(readFileSync(join(a, "datos", "roles.json"), "utf8"), foto);
  assert.equal(foto.store.size, 1);
  const r = continuar(raiz, "2026-01-01-1100", ORDEN);
  assert.ok(r.ok && r.de === "2026-01-01-0900");
  assert.equal(leer(c, "roles").store.get(`n:${YO}`), "Probadora");
  const vacia = carpeta(); sesion(vacia, "2026-01-01-0900");
  assert.deepEqual(continuar(vacia, "2026-01-01-0900", ORDEN), { ok: true, de: null, entradas: 0 }, "the first session ever");
});

test("the checklist changed between builds: back to the first test not done, never past one that was not; unknown order = that list starts again", () => {
  const paso = (antes: Record<string, string[]> | null, ahora: Record<string, string[]>, p: number) => (ajustarLibro(libro(p), antes, ahora) as ReturnType<typeof libro>);
  const act = (x: ReturnType<typeof libro>) => x.activas["qa-pruebas-x"];
  assert.equal(act(paso(ORDEN, ORDEN, 2)).paso, 2, "same order: untouched");
  assert.equal(act(paso(ORDEN, { "qa-pruebas-x": ["nueva", "uno", "dos", "tres"] }, 2)).paso, 0, "a new test at the front is asked");
  assert.equal(act(paso(ORDEN, { "qa-pruebas-x": ["dos", "tres"] }, 2)).paso, 1);
  assert.equal(act(paso(ORDEN, { "qa-pruebas-x": ["uno", "dos"] }, 2)), undefined, "all done: no longer in progress");
  const sin = paso(null, ORDEN, 2);
  assert.equal(act(sin), undefined);
  assert.equal(sin.seguida, "");
  assert.deepEqual([sin.activas.pasarela.paso, sin.hechas], [1, ["cable-lista"]], "the world's own quests are left alone");
  assert.deepEqual(Object.values(ordenActual()).flat().sort(), [...CLAVES_QA].sort(), "the order written down is the whole checklist");
});

test("the watcher's record: finished = every test the list has now was seen or answered; picking the first cube up alone never closes one", () => {
  const f = (pasos: object, orden: Record<string, string[]>) => (ajustarPruebas({ pasos, hechas: [] }, orden) as { hechas: string[] }).hechas;
  const todo = { uno: { auto: {} }, dos: { veredicto: {} }, tres: { auto: {} } };
  assert.deepEqual(f(todo, ORDEN), ["qa-pruebas-x"]);
  assert.deepEqual(f(todo, { "qa-pruebas-x": ["uno", "dos", "tres", "cuatro"] }), []);
  assert.deepEqual(f({ "primer-paso": { auto: {} } }, { m: ["primer-paso"] }), []);
  assert.equal(ajustarPruebas(null, ORDEN), null);
});
