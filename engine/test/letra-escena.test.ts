// letra-escena: the shared pieces of the signs drawn inside the world (long names end in «…»; rings and columns carry ink edges in vertex colours).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ajustar, anilloConBorde, columnaRayada } from "../packages/render/src/letra-escena.ts";

const g = { measureText: (s: string) => ({ width: s.length * 10 }) } as unknown as CanvasRenderingContext2D;

test("a name that fits is left alone; a longer one ends in «…» and fits", () => {
  assert.equal(ajustar(g, "Ana", 100), "Ana");
  const corto = ajustar(g, "Una persona con un nombre larguísimo", 100);
  assert.ok(corto.endsWith("…"));
  assert.ok(g.measureText(corto).width <= 100);
  assert.equal(ajustar(g, "abcdefghijk", 100), "abcdefghi…");
});

test("a ring has ink on the outer bands and paper inside, one colour per vertex, and stays one geometry", () => {
  const geo = anilloConBorde(0.5, 1, 8, [1, 0, 0, 1]);
  const col = geo.getAttribute("color"), n = geo.getAttribute("position").count;
  assert.equal(col.count, n);
  const porBanda = 8 * 6;
  assert.ok(col.getX(0) < 0.2, "the first band is ink");
  assert.ok(col.getX(porBanda) > 0.9, "the second band is paper");
  assert.ok(col.getX(porBanda * 3) < 0.2, "the last band is ink");
});

test("a column alternates ink and paper stripes", () => {
  const geo = columnaRayada(0.6, 40, 16), col = geo.getAttribute("color");
  assert.equal(col.count, geo.getAttribute("position").count);
  assert.ok(col.getX(0) < 0.2 && col.getX(6) > 0.9 && col.getX(12) < 0.2);
});
