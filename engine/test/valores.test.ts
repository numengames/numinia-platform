// The shared value readers of features/valores.ts: numbers, the cut by bytes at its exact edge, folding.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cortar, num, plano } from "../features/valores.ts";

const bytes = (s: string): number => new TextEncoder().encode(s).length;

test("num reads finite numbers and non-blank numeric strings, nothing else", () => {
  assert.deepEqual([num(0), num(-2.5), num("7"), num(" 1e2 ")], [0, -2.5, 7, 100]);
  for (const v of [NaN, Infinity, "", "  ", "7m", null, undefined, true, [], {}]) assert.equal(num(v), null);
});

test("cortar keeps a text that fits exactly and cuts whole characters by bytes", () => {
  assert.equal(cortar("ñandú", 7), "ñandú"); // 5 characters, 7 bytes
  assert.equal(cortar("ñandú", 6), "ña…");
  assert.equal(cortar("ab🎲cd", 8), "ab🎲cd");
  assert.equal(cortar("ab🎲cd", 7), "ab…"); // the emoji is 4 bytes and is never split
  assert.equal(cortar("🎲🎲", 7), "🎲…");
  assert.equal(cortar("🎲🎲", 6), "…");
  for (let max = 3; max < 30; max++) assert.ok(bytes(cortar("tírada 🎲 de dados señalada", max)) <= max);
});

test("cortar makes one clean line out of anything", () => {
  assert.equal(cortar("  a\u0000b \n\t c\u2028d\u007f ", 80), "a b c d");
  assert.deepEqual([cortar(null, 8), cortar(undefined, 8), cortar(12, 8)], ["", "", "12"]);
});

test("plano drops accents, case and outer spaces", () => {
  assert.equal(plano("  Énciende LA Mochíla Ñ "), "enciende la mochila n");
});
