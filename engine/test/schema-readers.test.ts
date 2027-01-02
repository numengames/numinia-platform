// The VRM reader and the map reader live in schema; the old places still hand out the very same things.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as vrm from "../packages/schema/src/vrm.ts";
import * as vrmServer from "../packages/server/src/vrm.ts";
import * as mapa from "../packages/schema/src/mapa-lector.ts";
import * as mapaPage from "../packages/client/src/mapa-interes.ts";

test("the old places re-export everything the schema readers export", () => {
  for (const [from, at] of [[vrm, vrmServer], [mapa, mapaPage]] as const)
    for (const [name, value] of Object.entries(from)) assert.equal((at as Record<string, unknown>)[name], value, name);
});

test("the server reads the map without loading the page's map", () => {
  for (const f of ["server.ts", "aventura.ts"])
    assert.doesNotMatch(readFileSync(new URL(`../packages/server/src/${f}`, import.meta.url), "utf8"), /client\/src\/mapa-interes/, f);
});
