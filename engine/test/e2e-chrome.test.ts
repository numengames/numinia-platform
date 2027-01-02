// The browser resolver of the e2e scripts (tools/e2e-chrome.mjs), against a fake cache dir: no real browser needed.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { userInfo } from "node:os";
import { piperBin, piperVoice, ffmpegBin } from "../tools/e2e-piernas/_voz-local.mjs";
import { findChrome, resolveChrome, browserCaches, sharedCache, useSharedBrowsers, SHARED_CACHE } from "../tools/e2e-chrome.mjs";
import { carpeta } from "./util/tmp.ts";

const SHELL = "chrome-headless-shell-linux64/chrome-headless-shell";
const FULL = "chrome-linux64/chrome";

function fake(cache: string, dir: string, exe: string) {
  const p = join(cache, dir, exe);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, "");
  return p;
}
const tmp = () => carpeta("e2e-chrome-");

test("e2e-chrome: CHROME wins and is not checked", () => {
  assert.equal(resolveChrome({ env: { CHROME: "/some/where/chrome" }, caches: [] }), "/some/where/chrome");
});

test("e2e-chrome: the newest headless-shell revision is picked, compared as a number (999 < 1000)", () => {
  const c = tmp();
  fake(c, "chromium_headless_shell-999", SHELL);
  const newest = fake(c, "chromium_headless_shell-1248", SHELL);
  fake(c, "chromium_headless_shell-1234", SHELL);
  assert.equal(findChrome({ caches: [c] }), newest);
  assert.equal(resolveChrome({ env: {}, caches: [c] }), newest);
});

test("e2e-chrome: a revision dir without the executable (half-finished install) is skipped", () => {
  const c = tmp();
  mkdirSync(join(c, "chromium_headless_shell-1300"), { recursive: true });
  const ok = fake(c, "chromium_headless_shell-1248", SHELL);
  assert.equal(findChrome({ caches: [c] }), ok);
});

test("e2e-chrome: the newest revision across several cache dirs wins; a tie goes to the earlier dir", () => {
  const a = tmp(), b = tmp();
  fake(a, "chromium_headless_shell-1248", SHELL);
  const inB = fake(b, "chromium_headless_shell-1255", SHELL);
  assert.equal(findChrome({ caches: [a, b] }), inB);
  const tieA = fake(a, "chromium_headless_shell-1255", SHELL);
  assert.equal(findChrome({ caches: [a, b] }), tieA);
});

test("e2e-chrome: kind chrome wants chromium-<rev>/chrome-linux64/chrome and does not confuse the two families", () => {
  const c = tmp();
  fake(c, "chromium_headless_shell-1300", SHELL);
  const full = fake(c, "chromium-1248", FULL);
  assert.equal(findChrome({ kind: "chrome", caches: [c] }), full);
  assert.match(findChrome({ kind: "headless-shell", caches: [c] }) ?? "", /chromium_headless_shell-1300/);
});

test("e2e-chrome: when the wanted kind is missing the other kind is used", () => {
  const c = tmp();
  const full = fake(c, "chromium-1248", FULL);
  assert.equal(findChrome({ kind: "headless-shell", caches: [c] }), full);
  const d = tmp();
  const shell = fake(d, "chromium_headless_shell-1248", SHELL);
  assert.equal(findChrome({ kind: "chrome", caches: [d] }), shell);
});

test("e2e-chrome: nothing installed → an Error that names the cache dirs and the exact install command", () => {
  const c = tmp();
  assert.equal(findChrome({ caches: [c, join(c, "does-not-exist")] }), undefined);
  assert.throws(() => resolveChrome({ env: {}, caches: [c] }), (e: Error) => {
    assert.match(e.message, new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(e.message, /npx playwright-core install chromium-headless-shell/);
    assert.match(e.message, /CHROME=/);
    return true;
  });
  assert.throws(() => resolveChrome({ kind: "chrome", env: {}, caches: [c] }), /playwright-core install chromium\b/);
});

test("e2e-chrome: an unknown kind is refused with the valid ones", () => {
  assert.throws(() => findChrome({ kind: "firefox" as never, caches: [] }), /headless-shell or chrome/);
});

test("e2e-chrome: cache list = PLAYWRIGHT_BROWSERS_PATH first, no duplicates, the home cache last", () => {
  const list = browserCaches({ PLAYWRIGHT_BROWSERS_PATH: "/x/pw", HOME: "/h" });
  assert.equal(list[0], "/x/pw");
  assert.equal(list.at(-1), "/h/.cache/ms-playwright");
  assert.equal(new Set(list).size, list.length);
  assert.deepEqual(browserCaches({ PLAYWRIGHT_BROWSERS_PATH: list[1], HOME: "/h" }), [list[1], "/h/.cache/ms-playwright"]);
});

test("e2e-chrome: the shared cache is the default of PLAYWRIGHT_BROWSERS_PATH, and a variable already set is kept", () => {
  const unset: Record<string, string | undefined> = {};
  assert.equal(sharedCache(unset), SHARED_CACHE);
  useSharedBrowsers(unset);
  assert.equal(unset.PLAYWRIGHT_BROWSERS_PATH, SHARED_CACHE);
  const set: Record<string, string | undefined> = { PLAYWRIGHT_BROWSERS_PATH: "/x/pw" };
  assert.equal(sharedCache(set), "/x/pw");
  useSharedBrowsers(set);
  assert.equal(set.PLAYWRIGHT_BROWSERS_PATH, "/x/pw");
});

test("e2e-chrome: no browser script pins a revision number any more", () => {
  const root = new URL("../", import.meta.url).pathname;
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(join(root, dir))) {
      const rel = `${dir}/${name}`;
      if (statSync(join(root, rel)).isDirectory()) { walk(rel); continue; }
      if (!/\.(mjs|ts)$/.test(name) || rel === "test/e2e-chrome.test.ts") continue;
      if (/chromium(_headless_shell)?-\d{3,}/.test(readFileSync(join(root, rel), "utf8"))) hits.push(rel);
    }
  };
  walk("tools");
  walk("test");
  assert.deepEqual(hits, [], "use resolveChrome()/findChrome() from tools/e2e-chrome.mjs instead of a revision number");
});

test("e2e-chrome: the shared cache hangs from the account's home, whatever HOME says", () => {
  assert.equal(SHARED_CACHE, join(userInfo().homedir, ".cache/ms-playwright"));
});

test("speech tools: found under HERMES_ROOT, and an explicit variable wins", () => {
  const h = tmp();
  const bin = fake(h, "installs/aaa/environments/bbb", "venv/bin/piper");
  const voice = fake(h, "profiles/someone", "cache/piper-voices/es_ES-sharvard-medium.onnx");
  assert.equal(piperBin({ HERMES_ROOT: h }), bin);
  assert.equal(piperVoice({ HERMES_ROOT: h }), voice);
  assert.equal(ffmpegBin({ HERMES_ROOT: h }), join(h, "tools/ffmpeg-9.0.1-linux-x64/bin/ffmpeg"));
  assert.equal(piperBin({ HERMES_ROOT: h, PIPER_BIN: "/x/piper" }), "/x/piper");
  assert.equal(piperVoice({ HERMES_ROOT: h, PIPER_VOZ: "/x/v.onnx" }), "/x/v.onnx");
  assert.equal(ffmpegBin({ FFMPEG_BIN: "/x/ffmpeg" }), "/x/ffmpeg");
  const empty = tmp();
  assert.equal(piperBin({ HERMES_ROOT: empty }), "piper");
  assert.equal(piperVoice({ HERMES_ROOT: empty }), "es_ES-sharvard-medium.onnx");
});

test("e2e-chrome: no tool writes a home folder of some machine", () => {
  const root = new URL("../tools/", import.meta.url).pathname;
  const hits = (readdirSync(root, { recursive: true }) as string[])
    .filter((n) => /\.(mjs|mts|ts|js|sh|py)$/.test(n))
    .filter((n) => /\/(var\/home|home|Users)\/[A-Za-z]/.test(readFileSync(join(root, n), "utf8")));
  assert.deepEqual(hits, [], "derive it from the account's home or from the checkout (import.meta.url)");
});
