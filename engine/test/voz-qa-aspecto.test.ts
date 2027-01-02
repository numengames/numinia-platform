// The look of the QA card (apps/plaza/qa-tarjeta.ts): it is made of the page's common pieces and only places them. What is pinned here is what a
// change could break without anyone noticing: no buttons or fields of its own, readable sizes, and the column it lives in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CSS } from "../apps/plaza/qa-tarjeta.ts";

const fuente = readFileSync("apps/plaza/qa-tarjeta.ts", "utf8");

test("the card paints no button, field or colour of its own: those are the common pieces", () => {
  assert.doesNotMatch(CSS, /\.lb-btn|#voz-qa button/, "buttons are boton() of piezas.ts, as they come");
  assert.doesNotMatch(CSS, /#[0-9a-fA-F]{6}\b|rgba?\(/, "only the tokens of tema.css");
  assert.doesNotMatch(fuente, /innerHTML/, "the world's words are text, never markup");
  assert.equal(fuente.match(/el\("button"/g)?.length, 1, "the one raw button is the head that folds the card");
});

test("no text of the card goes under 12 px, and all of it grows with the text size setting", () => {
  const tallas = [...CSS.matchAll(/calc\((\d+)px \* var\(--escala-texto, 1\)\)(?:\/|;)/g)].map((m) => Number(m[1]));
  assert.ok(tallas.length >= 3);
  assert.ok(tallas.every((n) => n >= 12), tallas.join());
  assert.doesNotMatch(CSS, /font-size: \d/);
});

test("red is only for «recording», and recording is never told by colour alone", () => {
  for (const l of CSS.split("\n").filter((x) => x.includes("--n-grana"))) assert.match(l, /\[data-fase="grabando"\]/);
  assert.match(CSS, /\.qa-graba \{/, "the words are always there next to the dot");
});

test("folded or beside a window, the head stays: recording is always on screen", () => {
  assert.doesNotMatch(CSS, /\.qa-cabeza[^{]*\{[^}]*display: none/);
  assert.doesNotMatch(CSS, /\.qa-graba[^{]*\{[^}]*display: none/);
  assert.match(CSS, /html\.ui-oculta #voz-qa \{ display: none; \}/, "only hiding the whole interface hides it");
});

test("on a phone held upright the folded card leaves the darts chip free, which starts below it", () => {
  const chip = readFileSync("apps/plaza/dardos-unirse.ts", "utf8").match(/:has\(#voz-qa\.visible\) #dardos-unirse \{ top: calc\([^;]*\+ (\d+)px\)/);
  const tarjeta = CSS.match(/html\[data-aparato\^="movil"\] #voz-qa \{ --qa-inicio: calc\([^;]*\+ (\d+)px\)/);
  assert.match(CSS, /top: max\(var\(--qa-inicio\), var\(--qa-micro, 0px\)\)/, "a microphone notice pushes the card down");
  assert.ok(chip && tarjeta);
  assert.ok(Number(chip[1]) >= Number(tarjeta[1]) + 48 + 8);
});
