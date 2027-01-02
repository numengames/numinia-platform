// A09-M7: the browser legs that guard a release. No browser here: the list, the two workflows and the runner.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { carpeta } from "./util/tmp.ts";

const RAIZ = join(import.meta.dirname, "..");
const read = (p: string) => readFileSync(join(RAIZ, p), "utf8");
const GUION = join(RAIZ, "tools/piernas.mjs");
const grupo = JSON.parse(read("tools/e2e-ci.json"));
const job = (yml: string, id: string) => new RegExp(`\\n  ${id}:\\n[\\s\\S]*?(?=\\n  [a-z]+:\\n|$)`).exec(yml)?.[0] ?? "";

test("1 · the command runs the group, of 4 to 7 legs that exist, in Chromium", () => {
  assert.equal(JSON.parse(read("package.json")).scripts["e2e:ci"], "node tools/piernas.mjs --grupo tools/e2e-ci.json --salida .run/e2e-ci.json");
  const hay = spawnSync(process.execPath, [GUION, "--lista"], { encoding: "utf8" }).stdout.split("\n");
  assert.ok(grupo.piernas.length >= 4 && grupo.piernas.length <= 7);
  for (const p of grupo.piernas) assert.ok(hay.includes(p), `there is no leg «${p}»`);
  assert.equal(grupo.env.BROWSERS, "chromium");
});

test("the second group: accessibility and the emulated headsets, in its own job; PRs to main only", () => {
  const { acceso } = grupo;
  assert.equal(JSON.parse(read("package.json")).scripts["e2e:acceso"], "node tools/piernas.mjs --grupo tools/e2e-ci.json#acceso --salida .run/e2e-acceso.json");
  assert.deepEqual(acceso.piernas, ["accesibilidad-nombres", "texto-200", "menos-movimiento", "teclas-reasignar", "e2e-vr", "e2e-ar"]);
  assert.deepEqual(Object.keys(acceso.cubre), acceso.piernas);
  const hay = spawnSync(process.execPath, [GUION, "--lista"], { encoding: "utf8" }).stdout.split("\n");
  for (const p of acceso.piernas) assert.ok(hay.includes(p), `there is no leg «${p}»`);
  assert.equal(acceso.env.BROWSERS, "chromium");
  const yml = read(".github/workflows/gates.yml"), j = job(yml, "acceso");
  assert.match(yml, /pull_request:\n\s+branches: \[main\]\n/);
  assert.match(j, /run: npm run e2e:acceso\n/);
  assert.match(j, /timeout-minutes: 15\n/);
  assert.match(j, /playwright-core install --with-deps chromium-headless-shell/);
  assert.doesNotMatch(j, /continue-on-error|ref:/);
  for (const uso of j.match(/uses: \S+/g) ?? []) assert.match(uso, /@[0-9a-f]{40}$/);
});

test("the narrow sabotages find what they break, and fail when there is nothing to break", async () => {
  for (const [que, nombre] of [["nombre", "numinia-e2e-sin-nombre"], ["vr", "numinia-e2e-sin-vr"]]) {
    process.env.E2E_ROMPER = que;
    const { default: config } = await import(`${new URL("../tools/e2e-roto.vite.mjs", import.meta.url)}?${que}`);
    const p = config.plugins[0];
    assert.equal(p.name, nombre);
    if (que === "nombre") {
      assert.match(p.transform("x", join(RAIZ, "apps/plaza/main.ts")).code, /^x\n[\s\S]*removeAttribute/);
    } else {
      assert.match(p.transform(read("packages/render/src/vr.ts"), join(RAIZ, "packages/render/src/vr.ts")).code, /requestSession\("sabotaged"/);
    }
  }
  delete process.env.E2E_ROMPER;
});

test("2 · 3 · both workflows run the same command, and nothing is published without it", () => {
  const publicar = read(".github/workflows/publicar-motor.yml");
  for (const yml of [read(".github/workflows/gates.yml"), publicar]) {
    const e2e = job(yml, "e2e");
    assert.match(e2e, /run: npm run e2e:ci\n/);
    assert.match(e2e, /timeout-minutes: 15\n/);
    assert.match(e2e, /playwright-core install --with-deps chromium-headless-shell/);
    assert.match(e2e, /if: failure\(\) \|\| cancelled\(\)\n\s+uses: actions\/upload-artifact@[0-9a-f]{40} /);
    assert.doesNotMatch(e2e, /continue-on-error|ref:/); // the commit of the run, and a red one stays red
    for (const uso of e2e.match(/uses: \S+/g) ?? []) assert.match(uso, /@[0-9a-f]{40}$/);
  }
  assert.match(job(publicar, "publicar"), /\n    needs: e2e\n/);
  // each test once: the gates run the whole suite, so the publication does not run it again on its own
  assert.match(job(publicar, "publicar"), /node tools\/gates\.mjs\n/);
  assert.doesNotMatch(job(publicar, "publicar"), /npm test/);
});

test("4 · the sabotage switch breaks the page's entry and nothing else", async () => {
  const { default: config } = await import(String(new URL("../tools/e2e-roto.vite.mjs", import.meta.url)));
  const romper = config.plugins[0];
  assert.match(romper.transform("x", join(RAIZ, "apps/plaza/main.ts")).code, /^throw new Error/);
  assert.equal(romper.transform("x", join(RAIZ, "apps/plaza/mapa.ts")), null);
  assert.match(read("tools/piernas.mjs"), /opt\.romper \? "tools\/e2e-roto\.vite\.mjs"/);
});

test("5 · a group runs its legs and its environment; a leg called «constructor» is not skipped", () => {
  const raiz = carpeta("e2e-ci-");
  mkdirSync(join(raiz, "tools/e2e-piernas"), { recursive: true });
  writeFileSync(join(raiz, "tools/e2e-piernas/constructor.mjs"), `console.log(process.env.BROWSERS); process.exit(process.env.BROWSERS === "chromium" ? 0 : 1);`);
  writeFileSync(join(raiz, "grupo.json"), JSON.stringify({ piernas: ["constructor"], env: { BROWSERS: "chromium" }, tope: 60 }));
  const r = spawnSync(process.execPath, [GUION, "--raiz", raiz, "--grupo", "grupo.json", "--salida", join(raiz, "informe.json")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /1 legs: 1 green/);
});
