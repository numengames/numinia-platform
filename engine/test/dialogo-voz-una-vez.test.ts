// A line of a conversation is spoken once per visit: opening the same conversation again does not say it again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lineaNueva } from "../apps/plaza/dialogo-puerta.ts";

test("the same line is new only the first time; another line, or another speaker, is new", () => {
  assert.equal(lineaNueva("Ana: Hola."), true);
  assert.equal(lineaNueva("Ana: Hola."), false);
  assert.equal(lineaNueva("Ana: Adiós."), true);
  assert.equal(lineaNueva("Luis: Hola."), true);
  assert.equal(lineaNueva("Ana: Hola."), false);
});
