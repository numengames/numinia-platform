// mover-ventanas: the step a dragged panel may take, with and without a control drawn outside its box.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cedeAlEditor, pasoPosible, saliente, QUEDA } from "../apps/plaza/mover-ventanas.ts";

const v = { w: 390, h: 844 };
const disc = { left: 318, top: 8, width: 62, height: 62 };

test("a panel with nothing outside keeps the usual limits", () => {
  assert.deepEqual(saliente(disc, undefined), { izq: 0, abajo: 0 });
  assert.deepEqual(saliente(disc, { left: 0, top: 0, width: 0, height: 0 }), { izq: 0, abajo: 0 }, "a hidden control does not count");
  assert.deepEqual(pasoPosible(disc, -999, 999, v), { dx: QUEDA - disc.width - disc.left, dy: v.h - QUEDA - disc.top });
});

test("the north-up button outside the minimap disc stays whole on screen at the left and bottom edges", () => {
  for (const north of [{ left: 266, top: 66, width: 44, height: 44 }, { left: 250, top: 56, width: 44, height: 44 }]) { // upright, lying down
    const s = saliente(disc, north), p = pasoPosible(disc, -999, 999, v, s);
    assert.equal(north.left + p.dx, 0);
    assert.ok(north.top + p.dy + north.height <= v.h);
  }
});

test("while the interface editor is open, a drag on a frame is the editor's, except on the editor's own panel and bar", () => {
  const html = (editando: boolean) => ({ classList: { contains: (c: string) => editando && c === "editando-ui" } }) as Pick<Element, "classList">;
  const frame = { closest: () => null } as Pick<Element, "closest">, propio = { closest: (s: string) => (s.includes("#editar-ui") ? {} : null) } as Pick<Element, "closest">;
  assert.equal(cedeAlEditor(html(true), frame), true, "the chat or the minimap would only slide until the page closes");
  assert.equal(cedeAlEditor(html(true), propio), false, "the editor's panel keeps its drag");
  assert.equal(cedeAlEditor(html(false), frame), false, "outside the editor every panel drags as before");
});
