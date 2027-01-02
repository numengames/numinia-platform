// The page's mounting contract (apps/plaza/montaje.ts): the list is mounted top to bottom, every piece with the same context.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarPiezas, type ContextoPagina } from "../apps/plaza/montaje.ts";

test("montarPiezas mounts every piece in the order of the list, with the context it was given", () => {
  const contexto = {} as ContextoPagina, visto: [string, ContextoPagina][] = [];
  const pieza = (id: string) => ({ montar(c: ContextoPagina): void { visto.push([id, c]); } });
  montarPiezas([pieza("a"), pieza("b"), pieza("c")], contexto);
  assert.deepEqual(visto.map(([id]) => id), ["a", "b", "c"]);
  assert.ok(visto.every(([, c]) => c === contexto));
});
