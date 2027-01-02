// The house palette: every colour has one value, and the number and its CSS string say the same.
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../packages/render/src/paleta.ts";

test("house palette: a number and its _CSS string are the same colour", () => {
  const todo = P as Record<string, number | string>;
  for (const [nombre, v] of Object.entries(todo)) {
    if (typeof v !== "number") continue;
    assert.equal(String(todo[`${nombre}_CSS`]).toLowerCase(), `#${v.toString(16).padStart(6, "0")}`, nombre);
  }
});
