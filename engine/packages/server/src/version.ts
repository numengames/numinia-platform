// version: which engine this is — the build string people read («c57dbb7 2026-10-16»), the full commit it was built
// from (40 hex: /status, the world zip's compose.yml, imagen.json) and the container image of that commit.
// Where it comes from, first found wins:
//   ENGINE_BUILD / ENGINE_COMMIT env → app/build.json (written by tools/build-deploy.mjs into the installer's payload,
//   so a bare install, the container image and arrancar.sh read the SAME stamp) → ../VERSION (installer, older
//   builds) → in a git checkout: «dev» and the checkout's HEAD. That unsealed HEAD names an image only when git says
//   the tree is clean: with changes, or when git cannot tell, what runs is not what the image holds.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Where the engine's images live (C1): ghcr.io/numengames/numinia-engine:sha-<40 hex commit>. */
export const IMAGEN_REPO = "ghcr.io/numengames/numinia-engine";
const COMMIT = /^[0-9a-f]{40}$/;

export type Motor = { build: string; commit: string | null; imagen: string | null };

const raizApp = fileURLToPath(new URL("../../../", import.meta.url)); // app/ when installed, the repo in a checkout

function sello(): { build?: string; commit?: string; sucio?: boolean } {
  try {
    const s = JSON.parse(readFileSync(`${raizApp}build.json`, "utf8")) as { build?: unknown; commit?: unknown; limpio?: unknown };
    // limpio:false = packed from a tree with uncommitted changes: the commit is its base, not what runs
    return { build: typeof s.build === "string" ? s.build : undefined, commit: typeof s.commit === "string" && COMMIT.test(s.commit) ? s.commit : undefined, sucio: s.limpio === false };
  } catch { return {}; }
}

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
let semverCache: string | null | undefined;
/**
 * The engine's semantic version (major.minor.patch, STD-019): what numinia.com reads from `/status` `semver` to know which pieces
 * a world understands (e.g. the AI pass block, ≥ 0.29.0). First found wins: app/build.json `semver` (written by tools/build-deploy.mjs
 * from the root package.json, so the installer, the image and arrancar.sh say the same) → the root package.json of a checkout.
 * `null` when neither says one. Read once per process, never per request.
 */
export function semverMotor(): string | null {
  if (semverCache !== undefined) return semverCache;
  let v: unknown;
  try { v = (JSON.parse(readFileSync(`${raizApp}build.json`, "utf8")) as { semver?: unknown }).semver; } catch { /* no stamp */ }
  if (typeof v !== "string" || !SEMVER.test(v)) {
    try { v = (JSON.parse(readFileSync(`${raizApp}package.json`, "utf8")) as { version?: unknown }).version; } catch { /* no package.json */ }
  }
  semverCache = typeof v === "string" && SEMVER.test(v) ? v : null;
  return semverCache;
}

let cache: Motor | null = null;
/** git in the checkout; null when it fails or cannot run. */
function git(...args: string[]): string | null {
  const r = spawnSync("git", ["--no-optional-locks", "-C", raizApp, ...args], { encoding: "utf8", timeout: 3000 });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** The engine's build string, commit and image (computed once per process). */
export function infoMotor(): Motor {
  if (cache) return cache;
  const s = sello();
  let build = process.env.ENGINE_BUILD || s.build;
  if (!build && existsSync("../VERSION")) build = readFileSync("../VERSION", "utf8").trim() || undefined;
  let commit = COMMIT.test(process.env.ENGINE_COMMIT ?? "") ? process.env.ENGINE_COMMIT! : s.commit ?? null;
  let sucio = s.sucio === true;
  if (!commit && existsSync(`${raizApp}.git`)) { // a dev run in a checkout: its HEAD
    const head = git("rev-parse", "HEAD");
    if (head && COMMIT.test(head)) {
      commit = head;
      sucio ||= git("status", "--porcelain", "--untracked-files=normal") !== "";
    }
  }
  cache = { build: build ?? "dev", commit, imagen: commit && !sucio ? `${IMAGEN_REPO}:sha-${commit}` : null };
  return cache;
}
