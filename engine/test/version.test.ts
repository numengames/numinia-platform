// docs/VERSIONES.md: the engine carries a semantic version (STD-019), the only one the page shows; it started at 0.1.0.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { carpeta } from "./util/tmp.ts";

const leer = (f: string) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));

test("the version is major.minor.patch, at least 0.1.0, and the lock file says the same", () => {
  const v = leer("package.json").version as string;
  const m = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(v);
  assert.ok(m, `not a semantic version: ${v}`);
  const [, a, b] = m.map(Number);
  assert.ok(a > 0 || b >= 1, `below 0.1.0: ${v}`);
  const lock = leer("package-lock.json");
  assert.equal(lock.version, v);
  assert.equal(lock.packages[""].version, v);
});

test("semverMotor(): the root package.json's major.minor.patch in a checkout, read once (what /status says as `semver`)", async () => {
  const { semverMotor } = await import("../packages/server/src/version.ts");
  const v = leer("package.json").version as string;
  assert.equal(semverMotor(), v);
  assert.match(semverMotor()!, /^\d+\.\d+\.\d+$/);
  assert.equal(semverMotor(), v, "cached: the second call answers the same");
});

test("tools/build-deploy.mjs stamps the semver into app/build.json (an installed app has no root package.json version)", () => {
  const src = readFileSync(new URL("../tools/build-deploy.mjs", import.meta.url), "utf8");
  assert.match(src, /JSON\.stringify\(\{ build, commit, semver: /);
});

// Provenance: a copy of version.ts and mundo-extras.ts in a temporary app/ with a hand-written build.json, as installed.
const COMMIT = "c57dbb7cc4c51b0834184f1dd47b311e47fde234";
const IMAGE = `ghcr.io/numengames/numinia-engine:sha-${COMMIT}`;

async function installed(stamp: Record<string, unknown>, env: Record<string, string> = {}) {
  const app = carpeta("provenance-"), src = join(app, "packages/server/src");
  mkdirSync(src, { recursive: true });
  for (const f of ["version.ts", "mundo-extras.ts"]) cpSync(new URL(`../packages/server/src/${f}`, import.meta.url), join(src, f));
  writeFileSync(join(app, "package.json"), JSON.stringify({ type: "module" }));
  writeFileSync(join(app, "build.json"), JSON.stringify(stamp));
  const { infoMotor } = await import(pathToFileURL(join(src, "version.ts")).href) as typeof import("../packages/server/src/version.ts");
  const { extrasDelZip } = await import(pathToFileURL(join(src, "mundo-extras.ts")).href) as typeof import("../packages/server/src/mundo-extras.ts");
  const keys = ["ENGINE_BUILD", "ENGINE_COMMIT"], before = keys.map((k) => process.env[k]);
  for (const k of keys) delete process.env[k];
  Object.assign(process.env, env);
  try {
    const motor = infoMotor();
    return { motor, extras: Object.fromEntries(extrasDelZip(motor).map((x) => [x.nombre, x.texto])) };
  } finally {
    keys.forEach((k, i) => { if (before[i] === undefined) delete process.env[k]; else process.env[k] = before[i]; });
  }
}

test("a build stamped limpio:false announces no public image: the commit stays, the zip carries only LEEME.txt", async () => {
  const stamp = { build: "c57dbb7+cambios 2027-01-01", commit: COMMIT, limpio: false };
  for (const env of [{}, { ENGINE_COMMIT: COMMIT }] as Record<string, string>[]) {
    const { motor, extras } = await installed(stamp, env);
    assert.deepEqual(motor, { build: stamp.build, commit: COMMIT, imagen: null });
    assert.deepEqual(Object.keys(extras), ["LEEME.txt"]);
    assert.match(extras["LEEME.txt"], /no tiene imagen publicada/);
    assert.doesNotMatch(extras["LEEME.txt"], /ghcr\.io|bash arrancar\.sh|motor-c57dbb7/);
  }
});

test("a clean stamp, or an older one without limpio, keeps its image and the three extras", async () => {
  for (const flag of [{ limpio: true }, {}]) {
    const { motor, extras } = await installed({ build: "c57dbb7 2027-01-01", commit: COMMIT, ...flag });
    assert.equal(motor.imagen, IMAGE);
    assert.deepEqual(Object.keys(extras), ["compose.yml", "arrancar.sh", "LEEME.txt"]);
    assert.ok(extras["compose.yml"].includes(`image: ${IMAGE}\n`));
    assert.match(extras["LEEME.txt"], /bash arrancar\.sh[\s\S]*motor-c57dbb7/);
  }
});

test("deploy-check asks a zip for compose.yml and arrancar.sh only when the stamp is not limpio:false", () => {
  const src = readFileSync(new URL("../tools/deploy-check.mjs", import.meta.url), "utf8");
  assert.match(src, /const conImagen = sello\.limpio !== false;/);
  assert.match(src, /\["compose\.yml", "arrancar\.sh"\]\) if \(lista\.includes\(f\) !== conImagen\) fail\(/);
});
