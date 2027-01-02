// build-deploy: builds the page and packs page + instance server into ONE installer script.
// Usage: node tools/build-deploy.mjs [--sin-construir]
//   -> deploy/instalar-motor.sh (git-ignored; copy it to the server and run `sudo bash instalar-motor.sh`)
// The installer is deploy/instalar-motor.plantilla.sh with the build stamp, the pinned Node LTS and a
// base64 tar.gz payload appended: app/ (server sources + `ws`), www/ (the built page) and actualizar.sh (the updater).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PLANTILLAS_APARTE } from "../packages/server/src/mundo-carpeta.ts";

// Node LTS the server runs on. Pinned with the sums from https://nodejs.org/dist/v<version>/SHASUMS256.txt
// Changing it: update all three values from that file (linux-x64.tar.xz and linux-arm64.tar.xz).
export const NODE = {
  version: "24.22.0",
  sha256: {
    x64: "cc2f601cee82d9a5a233302fe307abc600727035fd7d2c3a3571755989e95008",
    arm64: "fef00bb4d36e1c50104a9775a10359beee98f162b4104dd12472c75065c6a143",
  },
};

const root = join(fileURLToPath(import.meta.url), "../..");
const tmp = process.env.TMPDIR ?? "/tmp";

/** Packages the installer copies: the `_installed` list of tools/layers.json. */
export function serverPackages() {
  const layers = JSON.parse(readFileSync(join(root, "tools/layers.json"), "utf8"));
  return layers._installed;
}

/** Fill the template's placeholders. Fails loudly if one is left, so a broken installer never ships. */
export function fillTemplate(template, { build, payloadB64 }) {
  const out = template
    .replaceAll("__BUILD__", build)
    .replaceAll("__NODE_VERSION__", NODE.version)
    .replaceAll("__NODE_SHA256_X64__", NODE.sha256.x64)
    .replaceAll("__NODE_SHA256_ARM64__", NODE.sha256.arm64);
  const left = out.match(/__[A-Z0-9_]+__/g)?.filter((m) => m !== "__CARGA_DEBAJO__");
  if (left?.length) throw new Error(`placeholder(s) left in the installer template: ${left.join(", ")}`);
  if (!out.endsWith("__CARGA_DEBAJO__\n")) throw new Error("the template must end with the line __CARGA_DEBAJO__");
  return out + (payloadB64.match(/.{1,76}/g) ?? []).join("\n") + "\n";
}

/** N22: the optimizer's runtime packages (the closure of @gltf-transform/{core,extensions,functions}, meshoptimizer and
 * @jsquash/{jpeg,png,webp}: MIT and Apache-2.0). */
export const OPTIMIZAR_DEPS = ["@gltf-transform/core", "@gltf-transform/extensions", "@gltf-transform/functions", "meshoptimizer", "property-graph", "ktx-parse", "ndarray", "ndarray-lanczos", "iota-array", "is-buffer", "@jsquash/jpeg", "@jsquash/png", "@jsquash/webp", "wasm-feature-detect"];

/** The app scripts' sandbox (M20, packages/server/src/guion-trabajador.ts): `ses` and its runtime closure, Apache-2.0. */
export const APPS_DEPS = ["ses", "@endo/cache-map", "@endo/env-options", "@endo/immutable-arraybuffer"];

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8", ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed:\n${r.stdout ?? ""}${r.stderr ?? ""}`);
  return (r.stdout ?? "").trim();
}

/** plantillas/ as the installer (and so the image) delivers it: what a NEW world is born with (plantillas/taller, copied by
 * `sembrar` and the installer). The repository-only templates (PLANTILLAS_APARTE: the QA Range) stay out, and nothing of
 * them is generated here; the QA Range is an optional world ZIP of its own (tools/qa-zip.mjs). */
export function stageTemplates(app) {
  const from = join(root, "plantillas"), aside = new Set(PLANTILLAS_APARTE.map((n) => join(from, n)));
  cpSync(from, join(app, "plantillas"), { recursive: true, filter: (src) => !aside.has(src) });
}

/** Only the LICENSES/ texts that the licence map `toml` names (a stray file there never ships). */
function stageLicenceTexts(toml, dir) {
  mkdirSync(join(dir, "LICENSES"), { recursive: true });
  const named = toml.matchAll(/^SPDX-License-Identifier = "([^"]+)"/gm);
  for (const id of new Set([...named].flatMap((m) => m[1].split(/ (?:AND|OR) /))))
    cpSync(join(root, "LICENSES", `${id}.txt`), join(dir, "LICENSES", `${id}.txt`));
}

/** The engine's licence, its licence map and the texts that map names. */
function stageLicences(app) {
  for (const file of ["LICENSE", "REUSE.toml"]) cpSync(join(root, file), join(app, file));
  stageLicenceTexts(readFileSync(join(root, "REUSE.toml"), "utf8"), app);
}

/** www/ of the installer: the built page, plus a licence map for the files vite copies verbatim from apps/plaza/public/,
 * written with the paths they have there. Each file keeps the annotation that wins for it in the root REUSE.toml. */
export function stageWeb(page, www) {
  cpSync(page, www, { recursive: true });
  const [head, ...blocks] = readFileSync(join(root, "REUSE.toml"), "utf8").split(/^\[\[annotations\]\]$/m);
  const live = (text) => text.split("\n").filter((line) => line.trim() && !line.startsWith("#"));
  const annotations = blocks.map((block) => {
    const path = /^path = (\[[^\]]*\]|"[^"]*")/m.exec(block);
    const globs = [...path[1].matchAll(/"([^"]*)"/g)].map(([, glob]) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*\*\/|\*\*|\*/g, (star) => (star === "**/" ? "(?:.*/)?" : star === "**" ? ".*" : "[^/]*"))}$`));
    return { globs, rest: live(block.slice(path.index + path[0].length)), files: [] };
  });
  const source = join(root, "apps/plaza/public");
  for (const entry of readdirSync(source, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())) {
    const file = relative(source, join(entry.parentPath, entry.name)).split(sep).join("/");
    if (!existsSync(join(www, file))) throw new Error(`${page} lacks the public file ${file}: run without --sin-construir`);
    annotations.findLast((a) => a.globs.some((glob) => glob.test(`apps/plaza/public/${file}`))).files.push(file);
  }
  const toml = [live(head).join("\n"), ...annotations.filter((a) => a.files.length)
    .map((a) => ["[[annotations]]", `path = ${JSON.stringify(a.files.sort())}`, ...a.rest].join("\n"))].join("\n\n") + "\n";
  writeFileSync(join(www, "REUSE.toml"), toml);
  stageLicenceTexts(toml, www);
}

/** app/ of the installer: the server's sources, what they read and their runtime packages (no build.json: that is main's). */
export function stageApp(app) {
  // Offline authoring inputs are not runtime dependencies of QA instrumentation.
  const offline = new Set(["qa-aventura.ts", "qa-pruebas.json", "qa-catalog.ts"]);
  for (const p of serverPackages()) {
    const source = join(root, "packages", p, "src");
    cpSync(source, join(app, "packages", p, "src"), {
      recursive: true, filter: (file) => !offline.has(file.slice(source.length + 1)),
    });
  }
  mkdirSync(join(app, "tools"), { recursive: true });
  cpSync(join(root, "tools/exportar-conjunto.ts"), join(app, "tools/exportar-conjunto.ts"));
  cpSync(join(root, "features"), join(app, "features"), { recursive: true }); // the game features main.ts composes (J7)
  cpSync(join(root, "activos"), join(app, "activos"), { recursive: true }); // H1: the house library, served at /a/<sha256>
  cpSync(join(root, "aventuras"), join(app, "aventuras"), { recursive: true }); // J5: the example adventure (AVENTURA_DIR= for none)
  stageTemplates(app);
  cpSync(join(root, "node_modules/ws"), join(app, "node_modules/ws"), { recursive: true });
  // N22: what the server's model optimizer needs (packages/server/src/optimizar.ts; all MIT), without maps, types, tests or
  // sources; ndarray-pixels is the empty package (tools/vacio): no sharp, no libvips
  const sinPeso = (src) => !/(\.map|\.d\.ts|\.d\.cts|\.d\.mts|\.test\.js|README\.md|CHANGELOG\.md)$/.test(src) && !/[\\/](src|test|docs)$/.test(src);
  for (const d of OPTIMIZAR_DEPS) cpSync(join(root, "node_modules", d), join(app, "node_modules", d), { recursive: true, dereference: true, filter: sinPeso });
  cpSync(join(root, "tools/vacio/ndarray-pixels"), join(app, "node_modules/ndarray-pixels"), { recursive: true });
  // ses keeps its ES sources in src/ (what Node imports) and every LICENSE* file; its bundles and the XS build are not read
  for (const d of APPS_DEPS) {
    const from = join(root, "node_modules", d);
    cpSync(from, join(app, "node_modules", d), { recursive: true, dereference: true,
      filter: (src) => !/(\.map|\.d\.ts|\.d\.cts|\.d\.mts|README\.md|CHANGELOG\.md)$/.test(src) && !/^[\\/](dist|src-xs)$/.test(src.slice(from.length)) });
  }
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "numinia-engine-server", private: true, type: "module", license: "AGPL-3.0-only" }, null, 2) + "\n");
  stageLicences(app);
}

function main() {
  const t0 = performance.now();
  if (!process.argv.includes("--sin-construir")) run("npx", ["vite", "build", "--config", "apps/plaza/vite.config.mjs", "--logLevel", "warn"]);
  const page = join(root, "dist/plaza");
  if (!existsSync(join(page, "index.html"))) throw new Error("dist/plaza/index.html missing: run without --sin-construir (it runs vite build)");

  const stage = join(tmp, "numinia-deploy-stage");
  rmSync(stage, { recursive: true, force: true });
  const app = join(stage, "app");
  stageApp(app);
  stageWeb(page, join(stage, "www"));
  cpSync(join(root, "deploy/actualizar.sh"), join(stage, "actualizar.sh")); // the updater (--auto-actualizar's timer runs it)

  const dirty = run("git", ["status", "--porcelain"]) ? "+cambios" : "";
  const build = `${run("git", ["rev-parse", "--short", "HEAD"])}${dirty} ${new Date().toISOString().slice(0, 10)}`;
  // the build stamp the engine reads (packages/server/src/version.ts): /status, the world zip's compose.yml and the
  // container image (Dockerfile checks it against the commit it is tagged with) all come from these same bytes
  const commit = run("git", ["rev-parse", "HEAD"]);
  writeFileSync(join(app, "build.json"), JSON.stringify({ build, commit, semver: JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version, limpio: !dirty }, null, 1) + "\n");
  const tgz = join(tmp, "numinia-deploy.tgz");
  run("tar", ["-czf", tgz, "-C", stage, "app", "www", "actualizar.sh"]);
  const payloadB64 = readFileSync(tgz).toString("base64");

  const template = readFileSync(join(root, "deploy/instalar-motor.plantilla.sh"), "utf8");
  const out = join(root, "deploy/instalar-motor.sh");
  mkdirSync(join(root, "deploy"), { recursive: true });
  writeFileSync(out, fillTemplate(template, { build, payloadB64 }));
  chmodSync(out, 0o755);
  run("bash", ["-n", out]);
  const kb = Math.round(readFileSync(out).length / 1024);
  console.log(`[deploy] deploy/instalar-motor.sh · ${kb} kB · build ${build} · Node ${NODE.version} · ${Math.round(performance.now() - t0)} ms`);
  console.log("[deploy] en el servidor: sudo bash instalar-motor.sh [--dominio motor.ejemplo.com]");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
