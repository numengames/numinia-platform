import { test } from "node:test";
import assert from "node:assert/strict";
import { palabras, sinEcos } from "../apps/plaza/dialogo-texto.ts";
import { anunciarLinea } from "../apps/plaza/dialogo-puerta.ts";

const oferta = { mision: "river", titulo: "The river", resumen: "Find the key. Go north.", objetivos: ["Go north."], premios: "" };
const linea = { pnj: "guide", nombre: "Guide", texto: "Find the key. Find the key! Follow the river.", opciones: ["Start", "Later"], oferta };

test("an offer shows one sentence and preserves new information when expanded", () => {
  assert.deepEqual(palabras(linea, false), ["Find the key.", "Follow the river."]);
  assert.deepEqual(palabras({ texto: oferta.titulo, oferta }, true), ["Find the key.", "Go north."]);
  assert.equal(sinEcos(oferta.resumen, linea.texto), "Go north.");
  assert.equal(sinEcos(oferta.resumen, `${linea.texto}\nGo north.`), "");
  assert.equal(sinEcos("Look east.\nLook west."), "Look east.\nLook west.");
  assert.equal(sinEcos("Find the key! Look outside.", "“Find the key!”"), "Look outside.");
});

test("a 600-character line and an unbroken word can be unfolded without losing text", () => {
  const texto = "x".repeat(259) + "🌿" + "y".repeat(339);
  const [first, rest] = palabras({ texto }, false);
  assert.equal(first.length, 259);
  assert.equal(first + rest, texto);
  const long = "a ".repeat(299) + "ok";
  const [intro, more] = palabras({ texto: long, oferta }, false);
  assert.ok(intro.length <= 110);
  assert.equal(`${intro} ${more}`, long);
});

test("only the visible introduction is voiced once, after the event; screen readers still hear each opening", async () => {
  let actual: typeof linea | null = null;
  const voz: string[] = [], lectores: string[] = [];
  const announce = () => anunciarLinea({ dialogo: () => actual }, (t) => voz.push(t), (t) => lectores.push(t));
  announce(); actual = linea;
  await Promise.resolve();
  announce();
  await Promise.resolve();
  assert.deepEqual(voz, ["Guide: The river. Find the key."]);
  assert.deepEqual(lectores, [...voz, ...voz]);
  announce(); actual = null;
  await Promise.resolve();
  assert.equal(lectores.length, 2);
});
