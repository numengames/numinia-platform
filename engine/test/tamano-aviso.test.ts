// The first-load gate warns (never blocks) when less than AVISO_MARGEN_BR is left under the brotli cap (2026-12-11), so a branch
// that sits 1 kB under the cap says so before the next piece runs into it. The cap itself stays in limits.json.
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore plain .mjs tool
import { avisoMargen, AVISO_MARGEN_BR } from "../tools/tamano.mjs";

const medida = (totalBr: number, pasa = true) => ({ totalBr, topeBr: 650_000, pasa });

test("it warns under 20 kB of margin, with the margin, the cap and what to write in the change note", () => {
  assert.equal(AVISO_MARGEN_BR, 20_000);
  const a = avisoMargen(medida(648_946)) as string;
  assert.match(a, /^AVISO: a la primera carga le quedan 1,1 kB hasta el tope de 650,0 kB/);
  assert.match(a, /arranque: \+X kB, motivo/);
  assert.ok(avisoMargen(medida(630_001)), "19,999 kB of margin warns");
});

test("it is silent with 20 kB or more of margin, and when the gate already fails (the failure says it)", () => {
  assert.equal(avisoMargen(medida(630_000)), null, "exactly 20 kB: silent");
  assert.equal(avisoMargen(medida(613_753)), null);
  assert.equal(avisoMargen(medida(651_000, false)), null);
});
