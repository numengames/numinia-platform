// A live change of the world's content (an AI writes its layer while people play): discoveries already earned are not
// announced again, and the group report reads the words now in use. Two synthetic sessions and a synthetic author.
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { enTrozos } from "../packages/agent/src/contenido-mcp.ts";
import { crearInformes } from "../features/misiones/informes.ts";
import { nuevoProgreso } from "../features/misiones/maquina.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { crearBotones } from "../features/botones/server.ts";
import { carpeta } from "./util/tmp.ts";

const bea = { formato: "pnj@1", id: "bea", nombre: "Bea", posicion: { x: 0, z: 0 }, radio: 8, dialogo: { entradas: [{ nodo: "hi" }], nodos: { hi: { texto: "Hello", opciones: [{ texto: "I accept", accion: { tipo: "dar_mision", mision: "extra" } }] } } } };
const extra = (texto: string) => ({ formato: "mision@1", id: "extra", titulo: "Extra", descripcion: "An extra", pasos: [{ id: "press", tipo: "hace", accion: "pulsa_boton", cual: "blue", texto }], recompensas: [{ tipo: "insignia", id: "x", nombre: "X" }] });

function play() {
  const parts = crearMisiones({ aventura: { misiones: [], pnj: [], cosas: [] } });
  const achievements = [{ id: "first", accion: "pulsa_boton", cual: "red", en: "Switch", es: "Interruptor" }];
  parts[1].world!.load({ read: (f: string) => (f === "logros.json" ? achievements : undefined), log: assert.fail } as never);
  const buttons = crearBotones({ botones: ["red", "blue"].map((id) => ({ id, nombre: id, x: 1, z: 1, radio: 3 })) });
  const dir = carpeta("aprender-178-"), storage = new FileStorage(dir, () => {});
  const saved = async () => { await storage.flush(); return readdirSync(dir).filter((f) => f.startsWith("misiones.")).sort().map((f) => [f, readFileSync(`${dir}/${f}`, "utf8")]); };
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [buttons, ...parts], log: () => {}, storage, identitySign: signer("a-test-guest-key"), puede: () => true,
    credencial: (_e, p) => (p === "a.b.c" ? { id: "ia-a_test", nombre: "Author", ia: true } : null) });
  const links: { flush(): void }[] = [];
  const pump = (n = 4) => { for (let i = 0; i < n; i++) { for (const l of links) l.flush(); inst.tick(); for (const l of links) l.flush(); } };
  const join = (lang: "en" | "es", pase?: string) => {
    const link = inst.join(0); let token: string | null = null;
    links.push(link);
    const page = crearCliente(), heard: { event: string; msg: Record<string, unknown> }[] = [];
    page.misiones.leerEn(lang);
    const s = new ClientSession(link, { features: page.parts, pase, identity: { load: () => token, save: (t) => { token = t; } } });
    s.features.tap((_f, event, msg) => heard.push({ event, msg }));
    pump();
    inst.sim.tf.cols.x[s.entity] = fx(1); inst.sim.tf.cols.z[s.entity] = fx(1); pump(12);
    const notices = () => heard.filter((h) => h.event === "aviso").map((h) => h.msg.texto);
    const press = (boton = "red") => { s.features.send("botones", "pulsar", { boton }); pump(30); };
    return { s, q: page.misiones, heard, notices, press };
  };
  const author = join("en", "a.b.c");
  let op = 0;
  const write = (ficheros: Record<string, unknown>) => {
    const parts = enTrozos(JSON.stringify({ ficheros }));
    op++; pump(60);
    parts.forEach((texto, n) => author.s.features.send("misiones", "contenidoTrozo", { op, n, texto }));
    author.s.features.send("misiones", "contenido", { op, accion: "aplicar", trozos: parts.length }); pump(8);
    const said = author.heard.findLast((h) => h.event === "contenidoDicho")?.msg;
    assert.deepEqual([said?.op, said?.ok], [op, true], JSON.stringify(said));
  };
  return { pump, join, write, saved, leave: (entity: number) => { inst.disconnect(entity); pump(); } };
}

test("a live content change does not announce an earned achievement again, in either session", () => {
  const w = play(), a = w.join("es"), b = w.join("en");
  a.press(); b.press();
  w.write({ "cosas/lamp.json": { formato: "cosa@1", id: "lamp", nombre: "Lamp", descripcion: "A lamp", posicion: { x: 40, z: 40 }, radio: 2, aviso: "light it" } });
  a.press(); b.press();
  a.q.leerEn("en"); w.pump(); a.press();
  assert.deepEqual(a.notices(), ["Logro: Interruptor"]);
  assert.deepEqual(b.notices(), ["Achievement: Switch"]);
});

test("the group report reads a step reworded while it is under way; nobody's progress moves", () => {
  const w = play();
  w.write({ "pnj/bea.json": bea, "misiones/extra.json": extra("Press the button") });
  const a = w.join("es"), chief = w.join("en");
  a.q.hablar("bea"); w.pump(); a.q.elegir(1); w.pump();
  assert.equal(a.q.libro()[0]?.estado, "activa");
  const report = () => { let d: any; const off = chief.q.informeTodos.alLlegar((x) => { d = x; }); w.pump(60); chief.q.informeTodos.pedir(); w.pump(8); off(); return d; };
  assert.match(JSON.stringify(report()), /Press the button/);
  w.write({ "misiones/extra.json": extra("Press the blue button") });
  const after = JSON.stringify(report());
  assert.match(after, /Press the blue button/);
  assert.doesNotMatch(after, /Press the button/);
  assert.deepEqual([a.q.libro()[0]?.estado, a.q.libro()[0]?.paso, chief.q.libro().length], ["activa", 0, 0]);
});

test("credit earned before accepting survives an unrelated change, counts once, and is lost if the goal changes", () => {
  const quest = (cual: string) => ({ ...extra("Press"), pasos: [{ ...extra("Press").pasos[0], cual, logro: "Blue pressed" }] });
  const lamp = { formato: "cosa@1", id: "lamp", nombre: "Lamp", descripcion: "A lamp", posicion: { x: 40, z: 40 }, radio: 2, aviso: "light it" };
  const w = play();
  w.write({ "pnj/bea.json": bea, "misiones/extra.json": quest("blue") });
  const a = w.join("en"), b = w.join("es");
  a.press("blue"); b.press("blue");
  w.write({ "cosas/lamp.json": lamp });
  a.press("blue");
  assert.equal(a.notices().length, 1);
  a.q.hablar("bea"); w.pump(); a.q.elegir(1); w.pump(30);
  assert.equal(a.q.libro()[0]?.estado, "hecha");
  w.write({ "misiones/extra.json": quest("red") });
  b.q.hablar("bea"); w.pump(); b.q.elegir(1); w.pump(30);
  assert.deepEqual([b.q.libro()[0]?.estado, b.q.libro()[0]?.paso], ["activa", 0]);
});

test("the report words a player who left as the world reads now, without touching their record", () => {
  const w = play();
  w.write({ "pnj/bea.json": bea, "misiones/extra.json": extra("Press the button") });
  const gone = w.join("es"), chief = w.join("en");
  gone.q.hablar("bea"); w.pump(); gone.q.elegir(1); w.pump(30);
  const report = () => { let d: any; const off = chief.q.informeTodos.alLlegar((x) => { d = x; }); w.pump(60); chief.q.informeTodos.pedir(); w.pump(8); off(); return d.jugadores.find((j: any) => j.informe.aventuras.length).informe; };
  const before = report().aventuras[0];
  w.leave(gone.s.entity);
  w.write({ "misiones/extra.json": { ...extra("Press the blue button"), titulo: "Renamed" } });
  const r = report(), a = r.aventuras[0];
  assert.deepEqual([a.titulo, a.ultimo_paso, a.pasos_detalle[0].texto, r.pendientes[0].paso], ["Renamed", "Press the blue button", "Press the blue button", "Press the blue button"]);
  assert.deepEqual([a.estado, a.pasos_hechos, a.veces, a.pasos_detalle[0].inicio], [before.estado, before.pasos_hechos, before.veces, before.pasos_detalle[0].inicio]);
});

test("the report applies the rubric in use to a player who left; score, history and saved progress stay", async () => {
  const quest = (base: number, label: string) => ({ ...extra("Press"), evaluacion: { base, resta: { fotos_erroneas: 5 }, muestra: ["fotos_erroneas"], etiquetas: { fotos_erroneas: label } } });
  const w = play();
  w.write({ "pnj/bea.json": bea, "misiones/extra.json": quest(100, "Old label") });
  const gone = w.join("es"), chief = w.join("en");
  gone.q.hablar("bea"); w.pump(); gone.q.elegir(1); w.pump(30); gone.press("blue");
  const report = () => { let d: any; const off = chief.q.informeTodos.alLlegar((x) => { d = x; }); w.pump(60); chief.q.informeTodos.pedir(); w.pump(8); off(); return d.jugadores.find((j: any) => j.informe.aventuras.length).informe.aventuras[0]; };
  const before = report();
  assert.deepEqual([before.estado, before.puntos, before.base, before.filas[0].etiqueta], ["hecha", 100, 100, "Old label"]);
  w.leave(gone.s.entity);
  w.write({ "misiones/extra.json": quest(120, "New label") });
  const saved = await w.saved();
  assert.ok(saved.length);
  const after = report();
  assert.deepEqual([after.base, after.filas[0].etiqueta], [120, "New label"]);
  const history = ({ base: _, filas: __, ...rest }: any) => rest;
  assert.deepEqual(history(after), history(before));
  assert.deepEqual(await w.saved(), saved);
});

test("a translated reader also gets the new words of a player who left; a quest with another number of steps is not relabelled", () => {
  const world = (titulo: string, ...steps: string[]) => ({ misiones: new Map([["q", { id: "q", titulo, pasos: steps.map((texto) => ({ texto })) }]]), pnjs: new Map(), cosas: new Map(), dadores: new Map() }) as never;
  const reports = crearInformes(), p = nuevoProgreso();
  p.activas.q = { paso: 0, hechos: [] } as never;
  reports.libro("g:synthetic", "Guest", p, world("Old", "Old step"), "not started", 0);
  const read = (de: never, a: never) => JSON.parse(reports.trozos("now", { de, a, language: "es" }).join("")).jugadores[0].informe.aventuras[0];
  const es = read(world("New", "New step"), world("Nueva", "Paso nuevo"));
  assert.deepEqual([es.titulo, es.ultimo_paso, es.pasos_detalle[0].texto], ["Nueva", "Paso nuevo", "Paso nuevo"]);
  const grown = read(world("New", "Added", "New step"), world("Nueva", "Añadido", "Paso nuevo"));
  assert.deepEqual([grown.pasos, grown.ultimo_paso, grown.pasos_detalle[0].texto], [1, "Old step", "Old step"]);
});
