// Provenance without a build stamp: a checkout announces HEAD's image only when git says the tree is clean.
// A fake `git` on PATH answers for the checkout, so no repository or commit is ever created.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, cpSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { carpeta } from "./util/tmp.ts";

const COMMIT = "c57dbb7cc4c51b0834184f1dd47b311e47fde234";
const IMAGE = `ghcr.io/numengames/numinia-engine:sha-${COMMIT}`;

type Setup = { status?: string; stamp?: Record<string, unknown>; env?: Record<string, string>; checkout?: boolean };

/** infoMotor() of a copy of version.ts in a temporary root; `status` is the shell body of the fake `git status`. */
async function motorOf({ status = "exit 0", stamp, env = {}, checkout = true }: Setup) {
  const root = carpeta("provenance-200-"), src = join(root, "packages/server/src"), bin = join(root, "bin");
  mkdirSync(src, { recursive: true });
  mkdirSync(bin);
  cpSync(new URL("../packages/server/src/version.ts", import.meta.url), join(src, "version.ts"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ type: "module" }));
  if (stamp) writeFileSync(join(root, "build.json"), JSON.stringify(stamp));
  if (checkout) writeFileSync(join(root, ".git"), "gitdir: elsewhere\n");
  // porcelain status must see untracked files whatever the user's git config says
  writeFileSync(join(bin, "git"), `#!/bin/sh
case " $* " in
  *" rev-parse HEAD "*) echo ${COMMIT} ;;
  *" status --porcelain --untracked-files=normal "*) ${status} ;;
  *) exit 2 ;;
esac
`);
  chmodSync(join(bin, "git"), 0o755);
  const { infoMotor } = await import(pathToFileURL(join(src, "version.ts")).href) as typeof import("../packages/server/src/version.ts");
  const keys = ["ENGINE_BUILD", "ENGINE_COMMIT", "PATH"], before = keys.map((k) => process.env[k]);
  delete process.env.ENGINE_BUILD;
  delete process.env.ENGINE_COMMIT;
  Object.assign(process.env, { PATH: `${bin}${delimiter}${before[2] ?? ""}` }, env);
  try {
    return infoMotor();
  } finally {
    keys.forEach((k, i) => { if (before[i] === undefined) delete process.env[k]; else process.env[k] = before[i]; });
  }
}

test("a clean checkout without a stamp keeps HEAD's commit and image", async () => {
  assert.deepEqual(await motorOf({}), { build: "dev", commit: COMMIT, imagen: IMAGE });
});

test("a dirty checkout keeps the commit and announces no image", async () => {
  for (const line of [" M packages/server/src/version.ts", "?? new-file.ts", "D  gone.ts"]) {
    assert.deepEqual(await motorOf({ status: `echo '${line}'` }), { build: "dev", commit: COMMIT, imagen: null }, line);
  }
});

test("a checkout whose state git cannot tell announces no image", async () => {
  for (const status of ["exit 128", "kill -9 $$"]) {
    assert.deepEqual(await motorOf({ status }), { build: "dev", commit: COMMIT, imagen: null }, status);
  }
});

test("a sealed build does not ask the checkout: limpio decides, as before", async () => {
  const stamp = { build: "sealed", commit: COMMIT };
  for (const flag of [{ limpio: true }, {}]) {
    assert.equal((await motorOf({ stamp: { ...stamp, ...flag }, status: "echo ' M x'" })).imagen, IMAGE);
  }
  assert.equal((await motorOf({ stamp: { ...stamp, limpio: false } })).imagen, null);
});

test("ENGINE_COMMIT is a declared commit, not inferred from HEAD: its image stays", async () => {
  const motor = await motorOf({ env: { ENGINE_COMMIT: COMMIT }, status: "echo ' M x'" });
  assert.equal(motor.imagen, IMAGE);
});

test("no stamp and no checkout: no commit and no image", async () => {
  assert.deepEqual(await motorOf({ checkout: false }), { build: "dev", commit: null, imagen: null });
});
