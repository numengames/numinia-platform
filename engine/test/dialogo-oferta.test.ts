// Adventure offers share the conversation's side card and never repeat its opening line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { yaDicho } from "../apps/plaza/dialogo.ts";

test("a summary the line already says is a repeat", () => {
  const line = "Soy Moñoñi. Todo está en blanco. ¿Dibujamos el primer camino?";
  assert.equal(yaDicho("¿Dibujamos el primer camino?", line), true);
  assert.equal(yaDicho("  dibujamos el primer  camino ", line), true);
  assert.equal(yaDicho(line, line), true);
});

test("a summary that adds anything stays", () => {
  const line = "¿Dibujamos el primer camino?";
  assert.equal(yaDicho("¿Dibujamos el primer camino? Termina en la columna.", line), false);
  assert.equal(yaDicho("Dibujamos el primer cami", line), false); // whole words only
  assert.equal(yaDicho("Draw the first path", line), false);
});

test("desktop offers stay under the portrait like ordinary dialogue; the steps can scroll independently", () => {
  const css = readFileSync(new URL("../apps/plaza/dialogo-lateral.css", import.meta.url), "utf8");
  const base = 'html:root:not([data-aparato^="movil"]) body section#dialogo';
  const card = css.split(`${base} {`)[1]?.split("}")[0] ?? "";
  assert.match(card, /left: 16px !important; right: auto !important/);
  assert.match(card, /top: max\(125px, calc\(28px \+ var\(--sitio-hud-personaje/);
  assert.match(card, /width: min\(350px \* var\(--escala-texto/);
  assert.doesNotMatch(css, /#dialogo\[data-ficha="mision"\] \{[^}]*(?:left|width|transform|inset):/);
  assert.match(css, /#dialogo\[data-ficha="mision"\] \.dlg-cuerpo \{[^}]*overflow-y: auto;/);
});
