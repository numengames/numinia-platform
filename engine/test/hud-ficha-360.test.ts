// MIS-203: on a 360 px phone the build dock wraps to two rows, so the selected object's card must sit above it.
// The overlap itself is measured in a browser by tools/hud-solapes-360.mjs; this keeps the rule from being dropped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../apps/plaza/tema.css", import.meta.url), "utf8");

test("the object card rises above the wrapped dock on phones up to 400 px wide", () => {
  const m = css.match(/@media \(max-width: 400px\) \{\s*html\[data-aparato\^="movil"\] #ficha-objeto \{ bottom: calc\((\d+)px \+ env\(safe-area-inset-bottom, 0px\)\); \}/);
  assert.ok(m, "narrow-phone rule for #ficha-objeto is present");
  assert.ok(Number(m![1]) >= 112, "at least the height of the two-row dock plus its 8 px margin");
});

test("the card stays below the middle of a narrow phone, with its title and actions always in sight", () => {
  const bloques = css.split("@media (max-width: 400px) {").slice(1).map((b) => b.slice(0, b.indexOf("\n}")));
  const b = bloques.find((x) => x.includes("max-height: max("));
  assert.ok(b, "narrow-phone height rule for #ficha-objeto is present");
  const m = b.match(/max-height: max\((\d+)px, calc\((\d+)vh - (\d+)px/)!;
  // the card's bottom edge is 120 px up, so its top is at (100 - vh) % + (px - 120): never above the middle
  assert.ok(Number(m[2]) < 50 && Number(m[3]) >= 120);
  assert.match(b, /#ficha-objeto:where\(:not\(\[hidden\]\)\) \{ display: flex; flex-direction: column; overflow: hidden;/); // :where: «Add» open still hides the card
  assert.match(b, /\.cuerpo \{ flex: 0 1 auto; min-height: 0; overflow-y: auto;/);
});
