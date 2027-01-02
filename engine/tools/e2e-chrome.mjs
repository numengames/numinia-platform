// e2e-auxiliar: a module of other legs, not a leg (tools/piernas.mjs).
// e2e-chrome: ONE place that finds the Chromium the browser checks launch (tools/e2e*.mjs, tools/e2e-piernas/*, the
// measuring scripts). No script pins a revision number any more: an installed build never matches the revision a
// script was written against, and every run used to need CHROME= by hand.
//
// Order: 1. CHROME (an explicit path always wins, it is not checked here), 2. the newest installed revision found in
// the browser cache dirs: $PLAYWRIGHT_BROWSERS_PATH, the shared lab cache (SHARED_CACHE, the default of that variable), and
// ~/.cache/ms-playwright (HOME may point at a profile home in cron/agent shells). Higher revision wins; on a tie the
// earlier dir in that list wins. 3. Nothing found: an Error that says the exact command to install one.
//
// kind "headless-shell" (default; what the e2e legs launch) → chromium_headless_shell-<rev>/chrome-headless-shell-linux64/chrome-headless-shell
// kind "chrome"                (full build; banco, retratos)  → chromium-<rev>/chrome-linux64/chrome
// When the wanted kind has no install the other one is used (a full Chromium runs headless as well).
import { existsSync, readdirSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";

// From the account's home, not $HOME: a shell that points HOME elsewhere must still find the one shared cache.
export const SHARED_CACHE = join(userInfo().homedir, ".cache/ms-playwright");

const KINDS = {
  "headless-shell": { dir: "chromium_headless_shell", exe: "chrome-headless-shell-linux64/chrome-headless-shell", install: "chromium-headless-shell" },
  chrome: { dir: "chromium", exe: "chrome-linux64/chrome", install: "chromium" },
};

/** The one shared cache: $PLAYWRIGHT_BROWSERS_PATH if set, else SHARED_CACHE. */
export function sharedCache(env = process.env) {
  return env.PLAYWRIGHT_BROWSERS_PATH ?? SHARED_CACHE;
}

/** Points the browser library at that cache. Call it before loading playwright-core; a variable already set is kept. */
export function useSharedBrowsers(env = process.env) {
  env.PLAYWRIGHT_BROWSERS_PATH = sharedCache(env);
}

/** Cache dirs to look in, most specific first, no duplicates. */
export function browserCaches(env = process.env) {
  const list = [env.PLAYWRIGHT_BROWSERS_PATH, SHARED_CACHE, join(env.HOME ?? homedir(), ".cache/ms-playwright")];
  return list.filter((d, i) => d && list.indexOf(d) === i);
}

/** Newest installed build of one kind across the caches, or undefined. Never throws. */
function newestOf(kind, caches) {
  const k = KINDS[kind];
  const found = [];
  for (const [order, cache] of caches.entries()) {
    let names = [];
    try { names = readdirSync(cache); } catch { continue; }
    for (const name of names) {
      const m = new RegExp(`^${k.dir}-(\\d+)$`).exec(name);
      if (!m) continue;
      const path = join(cache, name, k.exe);
      if (existsSync(path)) found.push({ rev: Number(m[1]), order, path });
    }
  }
  found.sort((a, b) => b.rev - a.rev || a.order - b.order);
  return found[0]?.path;
}

/** The newest installed browser of this kind (falling back to the other kind), or undefined. Ignores CHROME. */
export function findChrome({ kind = "headless-shell", caches = browserCaches() } = {}) {
  if (!KINDS[kind]) throw new Error(`e2e-chrome: unknown kind "${kind}" (use ${Object.keys(KINDS).join(" or ")})`);
  const other = kind === "chrome" ? "headless-shell" : "chrome";
  return newestOf(kind, caches) ?? newestOf(other, caches);
}

/** CHROME if set, else the newest installed browser, else an Error naming the exact install command. */
export function resolveChrome({ kind = "headless-shell", env = process.env, caches = browserCaches(env) } = {}) {
  if (env.CHROME) return env.CHROME;
  const path = findChrome({ kind, caches });
  if (path) return path;
  const k = KINDS[kind];
  throw new Error(
    `e2e-chrome: no Chromium found in ${caches.join(", ")}. Either point at one: CHROME=/path/to/${k.exe.split("/").pop()}, ` +
    `or install one: PLAYWRIGHT_BROWSERS_PATH=${caches[0] ?? SHARED_CACHE} npx playwright-core install ${k.install}`,
  );
}
