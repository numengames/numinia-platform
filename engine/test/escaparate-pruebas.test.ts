import { test } from "node:test";
import assert from "node:assert/strict";
import { escaparate, exponer, exponerAntes, exponerSiHay, publicar } from "../apps/plaza/escaparate-pruebas.ts";

test("showcase: published object, later additions, and pieces that land early or without one", () => {
  const pagina = globalThis as unknown as { __numinia?: Record<string, unknown> };
  delete pagina.__numinia;
  exponerSiHay({ a: 1 });
  assert.equal(pagina.__numinia, undefined);
  exponerAntes({ b: 2 });
  assert.deepEqual(pagina.__numinia, { b: 2 });
  let n = 0;
  const campos = { get vivo() { return ++n; } };
  publicar(campos);
  assert.equal(escaparate(), campos);
  exponer({ c: 3 });
  exponerSiHay({ d: 4 });
  assert.equal(escaparate().vivo, 1);
  assert.equal(escaparate().vivo, 2);
  assert.deepEqual([escaparate().b, escaparate().c, escaparate().d], [undefined, 3, 4]);
  delete pagina.__numinia;
});
