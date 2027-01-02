// consola-ia story 1: the console that shows while you are inside an AI's bubble. The pure part (consola-ia-nucleo.ts): which bubble is shown, the last three
// turns, the light, the model line, the words in both languages; and the keymap entry of the verb «write». The drawing (consola-ia.ts) is checked in the browser
// leg tools/e2e-piernas/consola-ia.mjs. No DOM here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearConsola, IDIOMAS, limpiarVuelta, lineaModelo, luzDe, luzTexto, textos, VUELTAS_MAX, VUELTA_BYTES } from "../apps/plaza/consola-ia-nucleo.ts";
import { ACCIONES, crearTeclas, filasDeTeclas } from "../apps/plaza/teclas.ts";

const ficha = (o: Record<string, unknown> = {}) => ({ estado: "activa" as const, pensando: undefined, atenta: false, tamano: "grande" as const, ...o });

test("the console shows the bubble you entered last; leaving it forgets its turns; closing it hides it until you enter again", () => {
  const c = crearConsola();
  assert.equal(c.actual(), null, "outside a bubble: nothing");
  c.entra(5, "Ada · IA");
  assert.deepEqual(c.actual(), { ia: 5, nombre: "Ada · IA", vueltas: [] });
  c.entra(9, "Bea");
  assert.equal(c.actual()?.ia, 9, "the last one entered is shown");
  c.sale(9);
  assert.equal(c.actual()?.ia, 5, "leaving it brings the earlier bubble back");
  c.cerrar(5);
  assert.equal(c.actual(), null, "closed: hidden");
  c.vuelta(5, "ia", "sigo aquí");
  assert.equal(c.actual(), null);
  c.sale(5);
  c.entra(5, "Ada");
  assert.deepEqual(c.actual()?.vueltas, [], "entering again: shown again, with no old turns");
});

test("the strip keeps the last three turns of that AI only, one clean line each, and ignores a bubble you are not in", () => {
  const c = crearConsola();
  c.entra(5, "Ada");
  c.vuelta(7, "ia", "no estás en su burbuja");
  assert.deepEqual(c.actual()?.vueltas, []);
  c.vuelta(5, "tu", "hola");
  c.vuelta(5, "ia", "  hola,\n¿qué\u202e tal?  ");
  c.vuelta(5, "tu", "bien");
  c.vuelta(5, "ia", "me alegro");
  assert.equal(VUELTAS_MAX, 3);
  assert.deepEqual(c.actual()?.vueltas, [{ de: "ia", texto: "hola, ¿qué tal?" }, { de: "tu", texto: "bien" }, { de: "ia", texto: "me alegro" }]);
  c.vuelta(5, "tu", "   ");
  assert.equal(c.actual()?.vueltas.length, 3, "an empty turn is not a turn");
  const largo = limpiarVuelta("ñ".repeat(500));
  assert.equal(new TextEncoder().encode(largo).length <= VUELTA_BYTES, true);
  assert.equal(largo, "ñ".repeat(VUELTA_BYTES / 2));
  c.sale(5);
  assert.equal(c.actual(), null);
});

test("listeners hear every change, and one that throws never breaks the others", () => {
  const c = crearConsola();
  let n = 0;
  c.alCambiar(() => { throw new Error("a page's listener"); });
  const baja = c.alCambiar(() => { n++; });
  c.entra(1, "Ada"); c.vuelta(1, "tu", "hola"); c.cerrar(1); c.sale(1);
  assert.equal(n, 4);
  baja(); c.entra(1, "Ada");
  assert.equal(n, 4, "unsubscribed");
});

test("the light: asleep wins, then thinking, then listening, else not listening; no card = not listening", () => {
  assert.equal(luzDe(ficha({ estado: "dormida", pensando: true, atenta: true })), "dormida");
  assert.equal(luzDe(ficha({ pensando: true, atenta: true })), "pensando");
  assert.equal(luzDe(ficha({ atenta: true })), "atenta");
  assert.equal(luzDe(ficha()), "callada");
  assert.equal(luzDe(null), "callada");
  // story 2: its voice sounding here (live, or said again) outranks the rest, even a missing card
  assert.equal(luzDe(ficha({ estado: "dormida", pensando: true }), true), "hablando");
  assert.equal(luzDe(null, true), "hablando");
  assert.equal(luzDe(ficha({ atenta: true }), false), "atenta");
  assert.deepEqual((["dormida", "pensando", "atenta", "callada", "hablando"] as const).map((l) => luzTexto(l, "es")), ["Dormida", "Pensando…", "Atenta", "Sin escuchar", "Hablando"]);
  assert.deepEqual((["dormida", "pensando", "atenta", "callada", "hablando"] as const).map((l) => luzTexto(l, "en")), ["Asleep", "Thinking…", "Listening", "Not listening", "Speaking"]);
});

test("the model line: the name its bridge declared, else the size class as the card says it, else nothing", () => {
  assert.deepEqual(lineaModelo(ficha({ modelo: "claude-sonnet-5" }), "es"), { texto: "claude-sonnet-5", declarado: true });
  assert.deepEqual(lineaModelo(ficha(), "es"), { texto: "Modelo grande", declarado: false });
  assert.deepEqual(lineaModelo(ficha(), "en"), { texto: "Large model", declarado: false });
  assert.deepEqual(lineaModelo(ficha({ tamano: "desconocido" }), "es"), { texto: "", declarado: false });
  assert.deepEqual(lineaModelo(null), { texto: "", declarado: false });
});

test("words: every language has the same keys as Spanish, an unknown language falls back to Spanish, the placeholders survive", () => {
  for (const [idioma, t] of Object.entries(IDIOMAS)) assert.deepEqual(Object.keys(t).sort(), Object.keys(textos("es")).sort(), `${idioma}: same keys as es`);
  assert.equal(textos("ja").escribir, "Escribir");
  assert.equal(textos("en-GB").escribir, "Write");
  for (const t of Object.values(IDIOMAS)) {
    for (const k of ["entras", "sales", "respondio", "empezaEscucha", "nadaQueEscuchar"] as const) assert.match(t[k], /\{nombre\}/, k);
    assert.match(t.escribirAyuda, /\{tecla\}/);
  }
});

test("keymap: «write to the AI» has no key of its own; «listen again» is X by default, rebindable, never clashes; R is «record» (story 3)", () => {
  const t = crearTeclas(null);
  const a = ACCIONES.find((x) => x.id === "ia-escribir");
  assert.ok(a, "the action is in the table (Settings → Controls lists it)");
  assert.deepEqual(a.defecto, [], "no key by default: Enter (the chat key) writes to the AI while the console is up");
  assert.deepEqual(t.choques(), []);
  assert.equal(t.es({ code: "Enter" }, "ia-escribir"), false);
  assert.equal(t.asignar("ia-escribir", "KeyU").ok, false, "U is the interface density");
  assert.equal(t.asignar("ia-escribir", "KeyZ").ok, true);
  assert.equal(t.es({ code: "KeyZ" }, "ia-escribir"), true);
  assert.equal(t.etiqueta("ia-escribir"), "Z");
  assert.deepEqual(t.choques(), []);
  assert.ok(!filasDeTeclas(crearTeclas(null)).some((f) => /write to the AI/i.test(f.nombre)), "with no key it is not in F1's list of keys");
  // story 2: «listen again»
  const l = ACCIONES.find((x) => x.id === "ia-escuchar");
  assert.ok(l, "the action is in the table: Settings → Controls lists it and lets you move it");
  assert.deepEqual(l.defecto, ["KeyL"]);
  assert.equal(l.fija, undefined, "not fixed: reassignable");
  const u = crearTeclas(null);
  assert.equal(u.es({ code: "KeyL" }, "ia-escuchar"), true);
  assert.equal(u.etiqueta("ia-escuchar"), "L");
  assert.deepEqual(u.choques(), [], "L clashes with nothing");
  assert.equal(u.asignar("ia-escuchar", "KeyU").ok, false, "U is the interface density");
  assert.equal(u.asignar("ia-escuchar", "KeyZ").ok, true);
  assert.equal(u.es({ code: "KeyL" }, "ia-escuchar"), false, "moved: L no longer listens");
  assert.equal(u.es({ code: "KeyZ" }, "ia-escuchar"), true);
  assert.ok(filasDeTeclas(crearTeclas(null)).some((f) => /Listen again/.test(f.nombre) && f.tecla === "L"), "F1 lists it with L");
  // nothing else owns L; the other AI verbs belong to the stories that give them an effect (no dead keys published)
  assert.deepEqual(ACCIONES.filter((x) => x.defecto.includes("KeyL")).map((x) => x.id), ["ia-escuchar"]);
  assert.deepEqual(ACCIONES.filter((x) => x.defecto.includes("KeyR")).map((x) => x.id), ["ia-grabar"], "R records (story 3); nothing else may hold it");
  // story 5 registers the last two verbs; neither takes a default key (no letter is held for pieces that may need it)
  for (const id of ["ia-conversar", "ia-cortar"]) { const x = ACCIONES.find((y) => y.id === id); assert.ok(x, `${id} is in the table`); assert.deepEqual(x.defecto, [], `${id}: no key by default`); assert.equal(x.fija, undefined, `${id}: reassignable`); }
  const k = crearTeclas(null);
  assert.equal(k.asignar("ia-cortar", "KeyZ").ok, true); assert.equal(k.es({ code: "KeyZ" }, "ia-cortar"), true); assert.equal(k.etiqueta("ia-cortar"), "Z");
  assert.equal(k.asignar("ia-conversar", "KeyZ").ok, false, "Z is now «cut»: a clash is refused");
  assert.equal(k.asignar("ia-conversar", "F9").ok, true); assert.deepEqual(k.choques(), []);
});
