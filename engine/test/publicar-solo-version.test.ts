// A09-M1: a release only when the version moves. The real tools/publicar-version.sh in a throwaway repository, with a
// fake `gh` on the PATH that keeps the releases in a folder (nothing leaves this machine).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { carpeta } from "./util/tmp.ts";

const RAIZ = join(import.meta.dirname, "..");
const GH = `#!/usr/bin/env bash
echo "$*" >> "$GH_DIR/llamadas"
case "$1 $2" in
  "api "*) [ -f "$GH_DIR/roto" ] && { echo "gh: HTTP 502" >&2; exit 1; }
           [ -f "$GH_DIR/latest" ] && cat "$GH_DIR/latest" || { echo "gh: Not Found (HTTP 404)" >&2; exit 1; } ;;
  "release view") [ -f "$GH_DIR/borrador" ] && { echo true; exit 0; }; grep -qx "$3" "$GH_DIR/latest" 2> /dev/null && echo false ;;
  "release delete") rm "$GH_DIR/borrador" ;;
  "release create") [ -f "$GH_DIR/falla" ] && exit 1; echo "$3" > "$GH_DIR/latest" ;;
esac
`;

function escenario() {
  const dir = carpeta("publicar-"), repo = join(dir, "repo"), gh = join(dir, "gh");
  for (const d of [join(repo, "tools"), join(repo, "deploy"), gh, join(dir, "bin")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(dir, "bin/gh"), GH); chmodSync(join(dir, "bin/gh"), 0o755);
  copyFileSync(join(RAIZ, "tools/publicar-version.sh"), join(repo, "tools/publicar-version.sh"));
  writeFileSync(join(repo, "tools/novedades-release.mjs"), `import { writeFileSync } from "node:fs";
if (process.argv[2] === "version") console.log("9.9.9"); else writeFileSync(process.argv[3], "[]");`);
  writeFileSync(join(repo, "tools/funciones-motor.ts"), `import { writeFileSync } from "node:fs"; writeFileSync(process.argv[2], "{}");`);
  writeFileSync(join(repo, ".gitignore"), "deploy/\n");
  const env = { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}`, GH_DIR: gh, PUBLICAR_HECHO: "1", PUBLICAR_DIGEST: `sha256:${"a".repeat(64)}`, GITHUB_OUTPUT: join(dir, "salida") };
  const git = (...a: string[]) => {
    const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@localhost", "-c", "commit.gpgsign=false", ...a], { cwd: repo, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
  };
  git("init", "-q", "-b", "main"); git("remote", "add", "origin", repo);
  /** A new commit with that version, «built»: the stub installer names it. */
  const commit = (version: string, nota = "") => {
    writeFileSync(join(repo, "package.json"), JSON.stringify({ version, nota }));
    git("add", "."); git("commit", "-q", "-m", `v${version} ${nota}`);
    const corto = git("rev-parse", "--short", "HEAD");
    writeFileSync(join(repo, "deploy/instalar-motor.sh"), `echo "numinia-engine ${corto} 2026-01-01 · Node 24"\n`);
    return corto;
  };
  const publicar = (...a: string[]) => {
    const r = spawnSync("bash", ["tools/publicar-version.sh", ...a], { cwd: repo, env, encoding: "utf8" });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const creadas = () => (existsSync(join(gh, "llamadas")) ? readFileSync(join(gh, "llamadas"), "utf8") : "").split("\n").filter((l) => l.startsWith("release create")).length;
  return { dir, gh, commit, publicar, creadas };
}

test("1 · a published version publishes nothing and says why; a new version publishes once", () => {
  const e = escenario();
  const primera = e.commit("0.5.0");
  assert.equal(e.publicar().code, 0); assert.equal(e.creadas(), 1);
  e.commit("0.5.0", "another merge");
  const r = e.publicar();
  assert.equal(r.code, 0, r.out); assert.match(r.out, new RegExp(`0\\.5\\.0 ya está publicada \\(motor-${primera}\\)`)); assert.equal(e.creadas(), 1);
  assert.equal(e.publicar("--toca").code, 0); assert.match(readFileSync(join(e.dir, "salida"), "utf8"), /publicar=no/);
  e.commit("0.6.0");
  e.publicar("--toca"); assert.match(readFileSync(join(e.dir, "salida"), "utf8"), /publicar=si/);
  assert.equal(e.publicar().code, 0); assert.equal(e.publicar().code, 0); assert.equal(e.creadas(), 2);
});

test("1 · a half publication is retried: create failed, or a draft was left behind", () => {
  const e = escenario();
  e.commit("0.5.0");
  writeFileSync(join(e.gh, "falla"), "");
  assert.notEqual(e.publicar().code, 0);
  spawnSync("rm", [join(e.gh, "falla")]);
  writeFileSync(join(e.gh, "borrador"), "");
  const r = e.publicar();
  assert.equal(r.code, 0, r.out); assert.match(r.out, /a medias/); assert.match(r.out, /publicada motor-/);
});

test("1 · when the latest release cannot be read it fails, never a silent skip", () => {
  const e = escenario();
  e.commit("0.5.0");
  writeFileSync(join(e.gh, "roto"), "");
  assert.equal(e.publicar("--toca").code, 1); assert.equal(e.publicar().code, 1); assert.equal(e.creadas(), 0);
});

test("2 · the emergency path publishes a published version only when asked for", () => {
  const e = escenario();
  e.commit("0.5.0"); e.publicar(); e.commit("0.5.0", "hotfix");
  e.publicar(); assert.equal(e.creadas(), 1);
  assert.equal(e.publicar("--emergencia").code, 0); assert.equal(e.creadas(), 2);
  const flujo = readFileSync(join(RAIZ, ".github/workflows/publicar-motor.yml"), "utf8");
  assert.match(flujo, /emergencia:[\s\S]*?default: false/);
  assert.ok(flujo.indexOf("publicar-version.sh --toca") < flujo.indexOf("docker/build-push-action"));
});

test("3 · machines still find it the same way: releases/latest, tag motor-<build>", () => {
  assert.match(readFileSync(join(RAIZ, "deploy/actualizar.sh"), "utf8"), /releases\/latest[\s\S]*motor-\*\)/);
  assert.match(readFileSync(join(RAIZ, "tools/publicar-version.sh"), "utf8"), /tag="motor-\$corto"[\s\S]*--latest/);
});
