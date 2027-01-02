// One language per player: two sessions of one world read it in different languages, and changing one's words, live, touches nothing else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { lectorAventura } from "../packages/server/src/aventura.ts";
import { enPalabras, idiomaDelMundo } from "../packages/server/src/idiomas.ts";
import { AJUSTE_IDIOMA } from "../packages/client/src/ajustes-motor.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearBotones } from "../features/botones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { TEXTOS_MISIONES } from "../features/misiones/formato.ts";
import { armar } from "../apps/plaza/informe-armar.ts";
import { secciones } from "../apps/plaza/informe-html.ts";
import { recompensasDe } from "../apps/plaza/misiones.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { carpeta } from "./util/tmp.ts";
import { crearInforme, informeJugador } from "../apps/plaza/informe.ts";
import { crearEpisodios, crearRegistro } from "../apps/plaza/informe-episodios.ts";
import { armarEpisodio } from "../apps/plaza/informe-armar.ts";
import { createStepHelp } from "../apps/plaza/step-help.ts";

const quest = (es: boolean) => ({
  formato: "mision@1", id: "q", titulo: es ? "La prueba" : "The trial", descripcion: es ? "Una prueba corta" : "A short trial",
  pasos: [
    { id: "ask", tipo: "habla_con", texto: es ? "Conteste a Ada" : "Answer Ada", pnj: "ada", tema: es ? "Ríos" : "Rivers" },
    { id: "lamp", tipo: "usa", texto: es ? "Encienda la lámpara" : "Light the lamp", cosa: "lamp", antes: es ? "Hable antes con Ada" : "Talk to Ada first" },
  ],
  recompensas: [{ tipo: "insignia", id: "b", nombre: es ? "Sello" : "Seal" }],
  textos: { aceptada: es ? "Adelante" : "Go on", completada: es ? "Bien hecho" : "Well done" },
  evaluacion: { titulo: es ? "Su resultado" : "Your result", muestra: ["tiempo", "respuestas_erroneas"], resta: { respuestas_erroneas: 5 } },
});
const ada = (es: boolean) => ({
  formato: "pnj@1", id: "ada", nombre: es ? "Ada la guía" : "Ada the guide", descripcion: es ? "Guía" : "Guide", oficio: es ? "Guía" : "Guide", posicion: { x: 0, z: 0 }, radio: 8,
  dialogo: {
    entradas: [{ si: { mision: "q", estado: "activa", paso: "ask" }, nodo: "river" }, { nodo: "hi" }],
    nodos: {
      hi: { texto: es ? "Hola" : "Hello", opciones: [{ texto: es ? "Acepto" : "I accept", accion: { tipo: "dar_mision", mision: "q" }, ir: "river" }] },
      river: { texto: es ? "¿Qué río es?" : "Which river is it?", opciones: [{ texto: es ? "El pequeño" : "The small one", ir: "river" }, { texto: es ? "El grande" : "The big one", accion: { tipo: "avanzar_paso", mision: "q" } }] },
    },
  },
});
const lamp = (es: boolean) => ({ formato: "cosa@1", id: "lamp", nombre: es ? "Lámpara" : "Lamp", descripcion: es ? "De aceite" : "An oil lamp", posicion: { x: 1, z: 0 }, radio: 8, aviso: es ? "encender" : "light it" });

/** A world in English with its Spanish translation (`change` edits the translation before it is written). */
function world(change: (t: { quest: any; ada: any }) => void = () => {}): string {
  const d = carpeta("idioma-jugador-");
  for (const k of ["misiones", "pnj", "cosas", "idiomas"]) mkdirSync(join(d, k));
  const put = (f: string, v: unknown) => writeFileSync(join(d, f), JSON.stringify(v));
  put("ficha.json", { formato: "ficha@1", nombre: "T" });
  put("misiones/q.json", quest(false)); put("pnj/ada.json", ada(false)); put("cosas/lamp.json", lamp(false));
  const t = { quest: quest(true), ada: ada(true) };
  change(t);
  put("idiomas/es.misiones.q.json", t.quest); put("idiomas/es.pnj.ada.json", t.ada); put("idiomas/es.cosas.lamp.json", lamp(true));
  return d;
}
function play(dir: string, extra: ReturnType<typeof crearMisiones> = [], achievements?: unknown[]) {
  const sign = signer("una-clave-de-prueba-larga"), clock = { now: 1_000_000 };
  const parts = crearMisiones({ reloj: () => clock.now });
  if (achievements) parts[1].world!.load({ read: (file: string) => file === "logros.json" ? achievements : undefined, log: assert.fail } as never);
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, idioma: idiomaDelMundo(dir), features: [...extra, ...parts], log: () => {}, identitySign: sign, aventura: lectorAventura(dir), puede: () => true });
  const links: { flush(): void }[] = [];
  const pump = (n = 4) => { for (let i = 0; i < n; i++) { for (const l of links) l.flush(); inst.tick(); for (const l of links) l.flush(); } };
  const join1 = (lang?: "en" | "es") => {
    const link = inst.join(0); let token: string | null = null;
    links.push(link);
    const page = crearCliente(), heard: { event: string; msg: Record<string, unknown> }[] = [];
    if (lang) page.misiones.leerEn(lang);
    const s = new ClientSession(link, { features: page.parts, identity: { load: () => token, save: (t) => { token = t; } } });
    s.features.tap((_f, event, msg) => heard.push({ event, msg }));
    pump();
    inst.sim.tf.cols.x[s.entity] = fx(1); inst.sim.tf.cols.z[s.entity] = fx(1); pump(12); // beside Ada and the lamp
    return { s, q: page.misiones, heard, name: () => String(s.features.cards().find((c) => c.key === "ada")?.name) };
  };
  return { inst, clock, pump, join: join1 };
}
const words = (q: ReturnType<typeof crearCliente>["misiones"]) => { const m = q.libro()[0]; return m && [m.titulo, m.descripcion, ...m.lista.map((s) => s.texto), m.recompensa]; };
const EN = ["The trial", "A short trial", "Answer Ada", "Light the lamp", "Badge «Seal»"], ES = ["La prueba", "Una prueba corta", "Conteste a Ada", "Encienda la lámpara", "Insignia «Sello»"];

test("standalone achievements remain private and cannot be claimed a second time by switching language", () => {
  const buttons = crearBotones({ botones: [{ id: "red", nombre: "Red", x: 1, z: 1, radio: 3 }] });
  const w = play(world(), [buttons], [{ id: "first", accion: "pulsa_boton", cual: "red", en: "Switch", es: "Interruptor" }]);
  const a = w.join("es"), b = w.join("en");
  const press = (p: typeof a) => { p.s.features.send("botones", "pulsar", { boton: "red" }); w.pump(30); };
  const notices = (p: typeof a) => p.heard.filter(x => x.event === "aviso").map(x => x.msg.texto);
  press(a); assert.deepEqual(notices(b), []);
  a.q.leerEn("en"); w.pump(); press(a); press(b);
  assert.deepEqual(notices(a), ["Logro: Interruptor"]);
  assert.deepEqual(notices(b), ["Achievement: Switch"]);
  assert.deepEqual([a.q.libro(), b.q.libro()], [[], []]);
});

function learningWorld() {
  const dir = world();
  for (const es of [false, true]) {
    const q = quest(es);
    const first = { id: "press", tipo: "hace", accion: "pulsa_boton", cual: es ? "blue" : "red", texto: es ? "Pulsa" : "Try",
      logro: es ? "Interruptor" : "Switch", pista: es ? "Mira" : "Look", instruccion: es ? "Pulsa rojo" : "Press red" };
    const second = { ...q.pasos[0], texto: es ? "Pregunta" : "Try", pista: es ? "Después" : "Later" };
    writeFileSync(join(dir, es ? "idiomas/es.misiones.q.json" : "misiones/q.json"), JSON.stringify({ ...q, pasos: [first, second] }));
  }
  return play(dir, [crearBotones({ botones: ["red", "blue"].map(id => ({ id, nombre: id, x: 1, z: 1, radio: 3 })) })]);
}

test("only the right server action earns a private discovery, spent once even across language changes", () => {
  const w = learningWorld(), a = w.join("es"), b = w.join("en");
  const press = (boton: string) => { a.s.features.send("botones", "pulsar", { boton }); w.pump(30); };
  const notices = () => a.heard.filter(x => x.event === "aviso").map(x => x.msg.texto);
  press("blue"); assert.deepEqual(notices(), []);
  press("red"); press("red");
  assert.deepEqual(notices(), ["Descubrimiento espontáneo: Interruptor"]);
  assert.ok(!b.heard.some(x => x.event === "aviso"));
  a.q.leerEn("en"); w.pump();
  for (const player of [a, b]) { player.q.aceptar("q"); w.pump(); }
  assert.deepEqual([a.q.libro()[0]?.paso, b.q.libro()[0]?.paso], [1, 0]);
  assert.equal(a.q.libro()[0]?.lista[1]?.pista, "Later");
  a.q.abandonar("q"); w.pump(); a.q.aceptar("q"); w.pump();
  assert.equal(a.q.libro()[0]?.paso, 0);
});

test("a live translation preserves shared optional help, without leaking a future hint or counting repeats", () => {
  const w = learningWorld(), a = w.join("en"), b = w.join("es");
  crearInforme(a.q);
  const hints = informeJugador.actual!.hints;
  a.q.aceptar("q"); w.pump();
  const current = () => a.q.libro()[0]!;
  assert.equal(current().lista[0]?.pista, "Look");
  assert.equal(current().lista[1]?.pista, undefined);
  hints.request("q", current().titulo, 0, true);
  a.q.leerEn("es"); w.pump();
  assert.equal(hints.level("q", 0), 1);
  assert.deepEqual([current().lista[0]?.pista, current().lista[0]?.instruccion], ["Mira", "Pulsa rojo"]);
  assert.equal(hints.request("q", current().titulo, 0, true), 2);
  assert.equal(current().paso, 0); assert.deepEqual(b.q.libro(), []);
  const episodes = crearEpisodios(), time = new Date(w.clock.now).toISOString();
  episodes.observar([current()], null, time);
  const help = createStepHelp((id, aventura, hint) => episodes.ayuda(id, { aventura, hint, utc: time }));
  for (let n = 0; n < 3; n++) help.request("q", "The trial", 0, true);
  const report = armarEpisodio(episodes.lista()[0]!, [], time);
  assert.deepEqual(report.ayuda?.map(x => x.aventura), ["La prueba", "La prueba"]);
  try {
    fijarIdioma("es"); assert.match(JSON.stringify(secciones(report)), /Paso 1 · Asistido.*Paso 1 · Guiado/);
  } finally { fijarIdioma("en"); }
  assert.match(JSON.stringify(secciones(report)), /Step 1 · Assisted.*Step 1 · Guided/);
  a.s.features.send("botones", "pulsar", { boton: "red" }); w.pump();
  assert.equal(hints.level("q", 0), 0);
  assert.equal(current().paso, 1);
  informeJugador.actual = null;
});

test("the visit records one discovery per confirmed action, with the help used in that attempt only", () => {
  const w = learningWorld(), a = w.join("en"), b = w.join("es");
  const time = new Date(w.clock.now).toISOString();
  const track = (player: typeof a) => {
    const record = crearRegistro(player.q, () => {});
    player.q.alCambiar(key => {
      if (key === "libro") record.anotar(["libro", player.q.libro(), null, time]);
    });
    return record;
  };
  const record = track(a), other = track(b);
  const help = createStepHelp((id, title, hint) => record.anotar(["ayuda", id, title, time, hint]));
  const press = (boton: string) => { a.s.features.send("botones", "pulsar", { boton }); w.pump(30); };
  const accept = () => { a.q.aceptar("q"); w.pump(); };
  const restart = () => { record.anotar(["abandono", "q"]); a.q.abandonar("q"); w.pump(); help.refresh(a.q.libro()); accept(); };
  press("red"); accept();
  assert.deepEqual(record.informe().discoveries?.map(d => d.mode), ["spontaneous"]);
  restart();
  help.request("q", "The trial", 0, true); press("blue");
  assert.equal(record.informe(1).discoveries?.length ?? 0, 0);
  press("red"); restart();
  for (let n = 0; n < 3; n++) help.request("q", "The trial", 0, true);
  press("red"); press("red");
  const modes = ["spontaneous", "assisted", "guided"];
  assert.deepEqual(record.informe().discoveries?.map(d => d.mode), modes);
  assert.deepEqual(modes.map((_, n) => record.informe(n).discoveries?.map(d => d.mode)), modes.map(m => [m]));
  assert.equal(other.informe().discoveries?.length ?? 0, 0);
  assert.match(JSON.stringify(secciones(record.informe())), /Spontaneous.*Assisted.*Guided/);
  try {
    fijarIdioma("es"); a.q.leerEn("es"); w.pump();
    assert.deepEqual(record.informe().discoveries?.map(d => d.title), modes.map(() => "La prueba"));
    assert.match(JSON.stringify(secciones(record.informe())), /Espontáneo.*Asistido.*Guiado/);
  } finally { fijarIdioma("en"); }
  assert.deepEqual([a.q.libro()[0]?.paso, b.q.libro()], [1, []]);
});

test("the director resolves repeated source words by step, not the first dictionary match", () => {
  const w = learningWorld(), a = w.join("en"), chief = w.join("es");
  a.q.aceptar("q"); w.pump();
  let data = "";
  chief.q.informeTodos.alLlegar(x => { data = JSON.stringify(x); });
  chief.q.informeTodos.pedir(); w.pump(8);
  assert.match(data, /"texto":"Pulsa".*"texto":"Pregunta"/);
  assert.match(data, /"paso":"Pulsa".*"paso":"Pregunta"/);
  assert.equal(a.q.libro()[0]?.titulo, "The trial");
});

test("the page defaults to English even when the world runs in Spanish", () => {
  const dir = world();
  writeFileSync(join(dir, "ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "T", idioma: "es" }));
  assert.equal(AJUSTE_IDIOMA.defecto, "en");
  const W = play(dir), a = W.join("en"), b = W.join("es");
  assert.deepEqual([a.name(), b.name()], ["Ada the guide", "Ada la guía"]);
  a.q.hablar("ada"); W.pump(); a.q.elegir(1); W.pump();
  assert.deepEqual(words(a.q), EN);
  a.q.leerEn("es"); W.pump();
  assert.deepEqual(words(a.q), ES);
});

test("two sessions, one world: each reads its language, and a live change moves nobody's progress", () => {
  const W = play(world()), a = W.join(), b = W.join("es");
  assert.deepEqual([a.name(), b.name()], ["Ada the guide", "Ada la guía"], "English unless the player says otherwise");
  assert.deepEqual([a.q.catalogo()[0]?.titulo, b.q.catalogo()[0]?.titulo], ["The trial", "La prueba"]);

  for (const p of [a, b]) { p.q.hablar("ada"); W.pump(); }
  assert.deepEqual([a.q.dialogo()?.texto, a.q.dialogo()?.oferta?.titulo, a.q.dialogo()?.oferta?.premios], ["Hello", "The trial", "Badge «Seal»"]);
  assert.deepEqual([b.q.dialogo()?.texto, b.q.dialogo()?.oferta?.objetivos, b.q.dialogo()?.oferta?.premios], ["Hola", ["Conteste a Ada", "Encienda la lámpara"], "Insignia «Sello»"]);
  for (const p of [a, b]) { p.q.elegir(1); W.pump(); }
  assert.deepEqual([words(a.q), words(b.q)], [EN, ES]);

  // A misses once; then changes language with the question open
  a.q.elegir(1); W.pump();
  const before = structuredClone(a.q.libro()[0]!), other = structuredClone(b.q.libro()), heardB = b.heard.length;
  a.q.leerEn("es"); W.pump();
  assert.deepEqual(words(a.q), ES);
  assert.equal(a.name(), "Ada la guía");
  assert.deepEqual([a.q.dialogo()?.texto, a.q.dialogo()?.opciones], ["¿Qué río es?", ["El pequeño", "El grande"]], "the open question, same answers in the same order");
  const after = a.q.libro()[0]!;
  assert.deepEqual([after.paso, after.estado, after.seguida, after.cuenta, after.lista.map((s) => s.hecho)], [before.paso, before.estado, before.seguida, before.cuenta, before.lista.map((s) => s.hecho)]);
  assert.equal(after.cuenta?.respuestas_erroneas, 1, "nothing was counted twice");
  assert.deepEqual(b.q.libro(), other); assert.equal(b.heard.length, heardB, "the other session heard nothing");

  // a refusal and a notice in the reader's words
  a.q.usar("lamp"); W.pump(); assert.equal(a.q.estado.ultimoAviso, "Hable antes con Ada");
  a.q.leerEn("en"); W.pump(); W.clock.now += 6000;
  a.q.usar("lamp"); W.pump(); assert.equal(a.q.estado.ultimoAviso, "Talk to Ada first");
  a.q.aceptar("q"); W.pump(); assert.equal(a.q.estado.ultimoRechazo, "You already have «The trial» in your book.");

  // the answer chosen after the change is the one that was on screen
  a.q.elegir(2); W.pump(); a.q.usar("lamp"); W.pump();
  assert.equal(a.q.libro()[0]?.estado, "hecha");
  assert.ok(a.heard.some((h) => h.event === "completada" && h.msg.texto === "Well done" && h.msg.recompensa === "Badge «Seal»"));
  assert.equal(b.q.libro()[0]?.estado, "activa");
});

test("server evidence survives a language change; author notes stay off the wire", () => {
  const dir = world();
  for (const es of [false, true]) {
    const q = quest(es);
    const step = { id: "press", tipo: "hace", accion: "pulsa_boton", cual: "red", veces: es ? 1 : 2, texto: es ? "Pulse" : "Press" };
    writeFileSync(join(dir, es ? "idiomas/es.misiones.q.json" : "misiones/q.json"), JSON.stringify({ ...q, pasos: [q.pasos[0], step], aprendizaje: { evidencia: "author-only" } }));
  }
  const W = play(dir, [crearBotones({ botones: [{ id: "red", nombre: "Red", x: 1, z: 1, radio: 3 }] })]);
  const a = W.join("en"), b = W.join("es");
  for (const p of [a, b]) {
    p.q.hablar("ada"); W.pump(); p.q.elegir(1); W.pump(); p.q.elegir(2); W.pump();
    p.s.features.send("botones", "pulsar", { boton: "red" }); W.pump(30);
  }
  assert.deepEqual([a.q.estado.ultimoAviso, b.q.estado.ultimoAviso], ["1/2 · Press", "1/2 · Pulse"]);
  b.q.leerEn("en"); W.pump(); b.s.features.send("botones", "pulsar", { boton: "red" }); W.pump();
  assert.deepEqual([a.q.libro()[0]?.estado, b.q.libro()[0]?.estado], ["activa", "hecha"]);
  assert.doesNotMatch(JSON.stringify([a.heard, b.heard]), /author-only/);
});

test("the end card and both reports follow the language; the player's data does not change", () => {
  const W = play(world()), a = W.join("en"), chief = W.join("es");
  a.q.hablar("ada"); W.pump(); a.q.elegir(1); W.pump(); a.q.elegir(1); W.pump(); a.q.elegir(2); W.pump(); W.clock.now += 65_000; a.q.usar("lamp"); W.pump();
  const card = () => { const e = a.q.evaluacion("q")!; return [e.titulo, e.puntos, ...e.filas.map((f) => `${f.etiqueta}=${f.texto}`)]; };
  const report = () => JSON.stringify(secciones(armar(a.q.libro(), a.q.catalogo(), [], "2026-01-01T10:00:00.000Z")));
  const en = card(), enReport = report();
  assert.equal(en[0], "Your result"); assert.ok(en.includes("Wrong answers=1") && en.includes("To review=Rivers (1)") && en.some((x) => String(x).startsWith("Phase 1: Answer Ada")), en.join(" | "));
  assert.match(enReport, /The trial/);
  try {
    fijarIdioma("es"); a.q.leerEn("es"); W.pump();
    const es = card();
    assert.equal(es[0], "Su resultado"); assert.equal(es[1], en[1], "the same score");
    assert.ok(es.includes("Respuestas erróneas=1") && es.includes("Para repasar=Ríos (1)") && es.some((x) => String(x).startsWith("Fase 1: Conteste a Ada")), es.join(" | "));
    assert.match(report(), /La prueba.*Completada.*Respuestas erróneas.*Ríos/); assert.doesNotMatch(report(), /The trial|To review|Wrong answers/);
  } finally { fijarIdioma("en"); }

  // whoever directs reads everybody's results in their own language; what a person wrote is left as written
  a.q.informeTodos.nota("q", "Light the lamp"); W.pump();
  const all = (lang: "en" | "es") => { let d = ""; const off = chief.q.informeTodos.alLlegar((x) => { d = JSON.stringify(x); }); chief.q.leerEn(lang); W.pump(); W.pump(60); chief.q.informeTodos.pedir(); W.pump(8); off(); return d; };
  const heard = a.heard.length, es = all("es"), eng = all("en");
  assert.equal(a.heard.length, heard, "a director refreshing the report sends nothing to the player");
  for (const w of ["La prueba", "Encienda la lámpara", "¿Qué río es?", "El grande", "Ada la guía", "Ríos (1)"]) { assert.ok(es.includes(w), `${w} in ${es}`); assert.ok(!eng.includes(w), w); }
  for (const w of ["The trial", "Which river is it?", "The big one", "Rivers (1)"]) { assert.ok(eng.includes(w), w); assert.ok(!es.includes(w), w); }
  assert.ok(es.includes('"nota":"Light the lamp"'), "a person's note is never translated");
});

test("a translation only lends words: it cannot move a step, open an answer or reveal what the player has not reached", () => {
  const dir = world((t) => { t.quest.pasos[1].cosa = "other"; t.quest.pasos.push({ id: "x", tipo: "usa", texto: "Regalo", cosa: "lamp" }); t.ada.dialogo.nodos.river.opciones[0].accion = { tipo: "avanzar_paso", mision: "q" }; t.ada.posicion = { x: 90, z: 90 }; });
  const W = play(dir), b = W.join("es");
  b.q.hablar("ada"); W.pump();
  assert.ok(!JSON.stringify(b.heard).includes("¿Qué río es?"), "only the line being said travels");
  b.q.elegir(1); W.pump(); b.q.elegir(1); W.pump();
  const m = b.q.libro()[0]!;
  assert.deepEqual([m.pasos, m.paso, m.lista[1]?.que, m.cuenta?.respuestas_erroneas], [2, 0, "lamp", 1]);
  assert.equal(m.titulo, "La prueba");
});

test("without a translation the words are the world's, and a second page of the same world is not asked anything", () => {
  const dir = world();
  for (const f of ["misiones.q", "pnj.ada", "cosas.lamp"]) rmSync(join(dir, "idiomas", `es.${f}.json`));
  const W = play(dir), b = W.join("es");
  assert.equal(b.name(), "Ada the guide");
  b.q.hablar("ada"); W.pump(); b.q.elegir(1); W.pump();
  assert.deepEqual(words(b.q)?.slice(0, 4), EN.slice(0, 4)); assert.equal(words(b.q)?.[4], "Insignia «Seal»", "the engine's own words still follow the player");
});

test("the words the page reads rewards by, and every sentence, exist in both languages", () => {
  assert.deepEqual(Object.keys(TEXTOS_MISIONES.en).sort(), Object.keys(TEXTOS_MISIONES.es).sort());
  assert.deepEqual(recompensasDe("Item «Compass», Badge «Seal»"), recompensasDe("Objeto «Compass», Insignia «Seal»"));
  const base = JSON.stringify({ id: "a", si: { mision: "q" }, texto: "Hi" });
  assert.equal(enPalabras(base, JSON.stringify({ id: "b", si: { mision: "z" }, texto: "Hola", extra: 1 })), JSON.stringify({ id: "a", si: { mision: "q" }, texto: "Hola" }));
  assert.equal(enPalabras(base, "not json"), base);
  assert.ok(readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8").includes("alCambiarIdioma((i) => misiones.leerEn(i))"), "the setting is wired");
});
