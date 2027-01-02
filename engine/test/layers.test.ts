import { test } from "node:test";
import assert from "node:assert/strict";
import { unidades } from "./util/coste.ts";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { checkLayers } from "../tools/layers.mjs";

const root = join(import.meta.dirname, "..");
const rules = JSON.parse(readFileSync(join(root, "tools/layers.json"), "utf8"));

/** A pretend repository with the real rules; its exceptions and public files only when a test names them. */
function check(files: Record<string, string>, exceptions: unknown[] = [], surface: Record<string, string[]> = {}): string[] {
  const fake = mkdtempSync(join(tmpdir(), "layers-"));
  const all: Record<string, string> = { "tools/layers.json": JSON.stringify({ ...rules, _exceptions: exceptions, _public: surface }), "packages/core/src/index.ts": "", ...files };
  for (const [path, text] of Object.entries(all)) { mkdirSync(dirname(join(fake, path)), { recursive: true }); writeFileSync(join(fake, path), text); }
  try { return checkLayers(fake); } finally { rmSync(fake, { recursive: true }); }
}
const one = (file: string, source: string, reason: RegExp) => {
  const v = check({ [file]: `${source}\n` });
  assert.equal(v.length, 1, v.join("\n"));
  assert.ok(v[0].startsWith(`${file}: `), v[0]);
  assert.match(v[0], reason);
};

test("the repository respects its layers, in under a second", () => {
  // thread CPU in units of a calibration loop, best of three: a loaded machine slows both alike
  let best = Infinity;
  for (let i = 0; i < 3 && best >= 1000; i++) best = Math.min(best, unidades(() => assert.deepEqual(checkLayers(root), [])));
  console.log(`# layers: ${best.toFixed(0)} CPU units`);
  assert.ok(best < 1000, `${best.toFixed(0)} CPU units`);
});

test("an upward import is rejected with a readable reason", () => {
  one("packages/core/src/index.ts", `import { step } from "../../sim/src/index.ts";`, /'core' may not import 'sim'/);
});

test("features/: only composition roots import a feature; a feature uses only the plug, never a library", () => {
  const v = check({
    "packages/instance/src/index.ts": `import f from "../../../features/servidor.ts";\n`,
    "packages/server/src/main.ts": `import f from "../../../features/servidor.ts";\n`, // a composition root
    "features/rara/server.ts": [
      `import { serverPart } from "../../packages/feature/src/index.ts";`,
      `import { step } from "../../packages/sim/src/index.ts";`,
      `import * as THREE from "three";`, ""].join("\n"),
  });
  assert.equal(v.length, 3, v.join("\n"));
  assert.match(v[0], /packages\/instance\/src\/index\.ts: packages never import features\//);
  assert.match(v[1], /a feature may not import 'sim'/);
  assert.match(v[2], /features import nothing outside the repo \('three'\)/);
});

test("1: an import from a subfolder is judged by where it lands", () =>
  one("packages/core/src/deep/a.ts", `import { step } from "../../../sim/src/index.ts";`, /'core' may not import 'sim'/));
test("2: an import with no 'from'", () =>
  one("packages/core/src/a.ts", `import "../../sim/src/index.ts";`, /'core' may not import 'sim'/));
test("3: three.js in sim", () =>
  one("packages/sim/src/a.ts", `import * as THREE from "three/webgpu";`, /'sim' may not import the outside module 'three\/webgpu'/));
test("4: node:fs in core", () =>
  one("packages/core/src/a.ts", `const fs = await import("node:fs");`, /'core' may not import the outside module 'node:fs'/));
test("5: activos/ from a feature", () =>
  one("features/rara/a.ts", `import c from "../../activos/x.json" with { type: "json" };`, /may not import 'activos\/x\.json'/));
test("6: apps/ from a feature", () =>
  one("features/rara/a.ts", `export { x } from "../../apps/plaza/x.ts";`, /may not import 'apps\/plaza\/x\.ts'/));
test("7: one feature from another", () =>
  one("features/rara/a.ts", `import type { X } from "../otra/server.ts";`, /may not import another one \('features\/otra\/server\.ts'\)/));
test("8: apps/ from a package", () =>
  one("packages/client/src/a.ts", `const x = await import(\`../../../apps/plaza/\${name}.ts\`);`, /may not import 'apps\/plaza\//));

test("an exception covers its pair only, and one no longer used is reported", () => {
  const pair = { from: "features/rara", to: "features/otra", why: "test" };
  assert.deepEqual(check({ "features/rara/a.ts": `import "../otra/b.ts";\n` }, [pair]), []);
  const wider = check({ "features/rara/a.ts": `import "../otra/b.ts";\nimport "../tercera/c.ts";\n` }, [pair]);
  assert.equal(wider.length, 1, wider.join("\n"));
  assert.match(wider[0], /tercera/);
  const stale = check({ "features/rara/a.ts": "" }, [pair]);
  assert.deepEqual(stale, ["tools/layers.json: unused exception 'features/rara' -> 'features/otra'; remove it"]);
});

test("comments, strings, templates and regular expressions are not imports", () => {
  assert.deepEqual(check({ "packages/core/src/a.ts": [
    `// import x from "../../sim/src/index.ts";`,
    `/* import "node:fs"; */`,
    `const a = 'import x from "three"', b = "import('node:fs')";`,
    "const c = `import \"three\" ${a.length / 2} from \"node:os\" ${`x ${b}`}`;",
    `const d = /["'\`]/g, e = 4 / 2; const f = s.replace(/\\/*/, ""); // from "three"`,
    `const g = Array.from("three"); map.import("node:fs");`,
    ""].join("\n") }), []);
  // …and the scanner is still awake after all of them
  one("packages/core/src/a.ts", `const d = /["'\`]/g; const t = \`\${d}\`; // "\nimport "three";`, /'three'/);
});

test("apps/: a page never imports server, agent or instance, and only its build scripts use Node", () => {
  for (const pkg of ["server", "agent", "instance"]) one("apps/plaza/a.ts", `await import("../../packages/${pkg}/src/index.ts");`, new RegExp(`'apps' may not import '${pkg}'`));
  one("apps/plaza/a.ts", `import { readFileSync } from "node:fs";`, /'apps' may not import the outside module 'node:fs'/);
  one("apps/plaza/a.ts", `import "../banco/main.ts";`, /may not import 'apps\/banco\/main\.ts'/);
  assert.deepEqual(check({
    "apps/plaza/a.ts": `import "./b.ts";\nimport * as THREE from "three/webgpu";\nimport "../../features/otra/client.ts";\nimport "../../packages/render/src/index.ts";\n`,
    "apps/plaza/vite.config.mjs": `import { fileURLToPath } from "node:url";\n`,
    "apps/plaza/dist/built.js": `import "node:fs";\n`,
  }), []);
});

test("a package with public files is reached through its index or those files only", () => {
  const surface = { client: ["packages/client/src/open.ts"] };
  const files = (source: string) => ({
    "apps/plaza/a.ts": `${source}\n`,
    "packages/client/src/index.ts": `import "./inner.ts";\n`, // inside the package anything goes
    "packages/client/src/open.ts": "", "packages/client/src/inner.ts": "",
  });
  const open = `import "../../packages/client/src/index.ts";\nimport "../../packages/client/src/open.ts";`;
  assert.deepEqual(check(files(open), [], surface), []);
  const v = check(files(`${open}\nimport "../../packages/client/src/inner.ts";`), [], surface);
  assert.equal(v.length, 1, v.join("\n"));
  assert.match(v[0], /^apps\/plaza\/a\.ts: 'packages\/client\/src\/inner\.ts' is internal to 'client'; .*src\/index\.ts .*"_public"/);
  assert.deepEqual(check(files(""), [], surface), [`tools/layers.json: unused "_public" file 'packages/client/src/open.ts'; remove it`]);
});

test("the packages with a declared surface include client and render", () => {
  assert.ok(rules._public.client.length && rules._public.render.length);
});
