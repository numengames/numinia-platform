// SPDX-FileCopyrightText: 2026 Numen Games S.L.
// SPDX-License-Identifier: AGPL-3.0-only
//
// The installer's app/ carries the engine's licence, its licence map and the texts the map names, and nothing else of them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stageApp } from "../tools/build-deploy.mjs";
import { instalados, paquete } from "../tools/avisos-terceros.mjs";
import { carpeta } from "./util/tmp.ts";

const app = carpeta("licences-199-");
stageApp(app);

test("app/ carries LICENSE, REUSE.toml and exactly the licence texts the map names", () => {
  for (const file of ["LICENSE", "REUSE.toml"]) assert.ok(existsSync(join(app, file)) && readFileSync(join(app, file)).equals(readFileSync(file)), file);
  const named = [...readFileSync("REUSE.toml", "utf8").matchAll(/^SPDX-License-Identifier = "([^"]+)"/gm)].flatMap((m) => m[1].split(" AND "));
  const expected = [...new Set(named)].map((id) => `${id}.txt`).sort();
  assert.deepEqual(readdirSync(join(app, "LICENSES")).sort(), expected);
  for (const file of expected) assert.ok(readFileSync(join(app, "LICENSES", file)).equals(readFileSync(join("LICENSES", file))), file);
});

test("every package in app/node_modules has a licence file", () => {
  const without = instalados(join(app, "node_modules")).map(paquete).filter((p) => !p.textos.length).map((p) => p.nombre);
  assert.deepEqual(without, []);
});

test("the ndarray-pixels stand-in says whose it is and points at a text that is there", () => {
  const dir = join(app, "node_modules/ndarray-pixels");
  const notice = readFileSync(join(dir, "LICENSE"), "utf8");
  // REUSE-IgnoreStart
  assert.match(notice, /SPDX-License-Identifier: AGPL-3\.0-only/);
  // REUSE-IgnoreEnd
  assert.match(notice, /not the npm package/);
  assert.ok(existsSync(join(dir, "../../LICENSE")));
});

test("the script runs its main from a folder with spaces and accents", () => {
  const root = join(carpeta("licences-199-main-"), "my engine año");
  mkdirSync(join(root, "tools"), { recursive: true });
  mkdirSync(join(root, "packages/server/src"), { recursive: true });
  cpSync("tools/build-deploy.mjs", join(root, "tools/build-deploy.mjs"));
  writeFileSync(join(root, "packages/server/src/mundo-carpeta.ts"), "export const PLANTILLAS_APARTE = [];\n");
  writeFileSync(join(root, "tools/layers.json"), '{"_installed":[]}\n');
  // No build and no dist/: main() must start and stop at the missing page, not exit 0 in silence.
  const r = spawnSync(process.execPath, [join(root, "tools/build-deploy.mjs"), "--sin-construir"], { encoding: "utf8", env: { ...process.env, TMPDIR: root } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /dist\/plaza\/index\.html missing/);
});
