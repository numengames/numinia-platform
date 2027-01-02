// e2e-lenta
// npm run build && E2E_SERVER_PORT=19871 node tools/e2e-piernas/primer-paso.mjs
// One disposable QA world. Only the mechanisms sign is delayed. No speed threshold:
// fail on authoritative motion, even if the player returned before the next checkpoint.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { fxToFloat } from "../../packages/core/src/index.ts";
import { decodeSnapshot, MSG } from "../../packages/net/src/index.ts";
import { resolveChrome } from "../e2e-chrome.mjs";

const repo = resolve(import.meta.dirname, "../..");
const www = realpathSync(join(repo, "dist/plaza"));
const port = Number(process.env.E2E_SERVER_PORT ?? 19871);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const base = `http://127.0.0.1:${port}`;
const sign = "9b998530aab1ec4e4c6b1a0bb6f4c217d60aeb62505373a8005003b027f7aa02"; // qa-range o22
const cube = "cubo-rojo";
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const result = { navigationMs: 0, humanPauseMs: 0, signRequests: 0, pageErrors: 0, consoleErrors: 0 };

async function until(check, reason) {
  const end = performance.now() + 15000;
  while (!(await check())) {
    if (performance.now() > end) throw new Error(reason);
    await wait(25);
  }
}

// Browser clock, relative to navigation. Observe the actual end of the fade, not the
// request to start it. The modal can open either before or after that transition.
function observeEntry() {
  const marks = globalThis.entryMarks = {};
  const now = () => Math.round(performance.now());
  const cover = document.querySelector("#carga");
  for (const event of ["keydown", "keyup"]) {
    document.addEventListener(event, (e) => {
      if (e.code === "KeyW" && !cover.hidden && getComputedStyle(cover).opacity === "1") marks[event] = now();
    }, { capture: true, once: true });
  }
  new MutationObserver(() => {
    if (cover.hidden) marks.fadeEndMs ??= now();
  }).observe(cover, { attributes: true, attributeFilter: ["hidden"] });
  new MutationObserver(() => {
    if (document.querySelector("#elegir-avatar-panel[open]")) marks.chooserOpenMs ??= now();
    else if (marks.chooserOpenMs) marks.chooserClosedMs ??= now();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
  const { session } = globalThis.__numinia;
  marks.pickups = [];
  session.features.tap((feature, event, msg) => {
    if (feature === "cogibles" && event === "cambio" && msg.quien === session.entity && msg.que === "cogida") {
      marks.pickups.push({ id: msg.cosa, ms: now() });
    }
  });
}

async function covered(page) {
  const state = await page.evaluate(() => {
    const c = document.querySelector("#carga"), n = globalThis.__numinia;
    return { ms: Math.round(performance.now()), opaque: c.checkVisibility() && getComputedStyle(c).opacity === "1" && !n.informe.carga,
      ...n.view.cargaMundo() };
  });
  assert(state.opaque && state.total - state.listas === 1 && state.fallidas === 0, JSON.stringify(state));
  return state;
}

async function press(page, key, action) {
  await page.keyboard.down(key);
  try { await action(); } finally { await page.keyboard.up(key); }
}

async function play(page, snapshots) {
  // Use the new W's displacement to learn the camera heading. Walk in two legs
  // using only keys and server positions, never a teleport or a predicted pose.
  const latest = () => snapshots.at(-1);
  const now = () => page.evaluate(() => Math.round(performance.now()));
  result.newKeyMs = await now();
  const from = result.beforeVisibleKey = latest();
  await press(page, "KeyW", async () => {
    await until(() => distance(latest(), from) > 0, "no movement on a fresh visible W");
    result.firstMovement = snapshots.find((s) => s.tick > from.tick && distance(s, from) > 0);
  });
  await until(() => latest().tick >= result.firstMovement.tick + 8, "no snapshots after W");
  const step = result.firstMovement, length = distance(step, from);
  const fx = (step.x - from.x) / length, fz = (step.z - from.z) / length;
  const target = await page.evaluate((id) => globalThis.__numinia.cogibles.lista().find((c) => c.id === id), cube);
  assert.equal(target.portador, -1);
  for (const [x, z, plus, minus] of [[fx, fz, "KeyW", "KeyS"], [-fz, fx, "KeyD", "KeyA"]]) {
    const remaining = () => (target.x - latest().x) * x + (target.z - latest().z) * z;
    if (Math.abs(remaining()) < 0.5) continue;
    const direction = Math.sign(remaining());
    await press(page, direction > 0 ? plus : minus, () => until(() => direction * remaining() < 0.5, "cannot reach cube"));
  }
  await page.waitForFunction((id) => {
    const action = globalThis.__numinia.interaccion.actual();
    return action?.feature === "cogibles" && action.key === id;
  }, cube);
  result.atCube = latest();
  assert(distance(target, result.atCube) <= target.radio, "outside pickup radius on server");
  result.interactMs = await now();
  assert.equal(await page.evaluate(() => globalThis.entryMarks.pickups.length), 0);
  await press(page, "KeyE", () => page.waitForFunction(() => globalThis.entryMarks.pickups.length > 0));
  await page.waitForFunction(() => globalThis.__numinia.cogibles.mias().length > 0);
  const tick = latest().tick;
  await until(() => latest().tick >= tick + 8, "no snapshots after pickup");
  result.pickups = await page.evaluate(() => globalThis.entryMarks.pickups);
  assert.deepEqual(result.pickups.map((p) => p.id), [cube]);
  assert.deepEqual(await page.evaluate(() => globalThis.__numinia.cogibles.mias()), [cube]);
  result.positiveControl = true;
}

async function test(page) {
  const gate = Promise.withResolvers();
  const snapshots = [];
  const latest = () => snapshots.at(-1);
  let origin;
  page.on("pageerror", () => result.pageErrors++);
  page.on("console", (m) => { if (m.type() === "error") result.consoleErrors++; });
  page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => {
    if (payload[0] !== MSG.SNAPSHOT) return;
    const { tick, self } = decodeSnapshot(payload);
    snapshots.push({ tick, x: fxToFloat(self.x), z: fxToFloat(self.z), ms: Math.round(performance.timeOrigin + performance.now() - origin) });
  }));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (url.pathname.includes(sign)) { result.signRequests++; await gate.promise; }
    await route.continue();
  });
  try {
    await page.goto(`${base}/?webgl2&server=ws://127.0.0.1:${port}`, { waitUntil: "domcontentloaded" });
    origin = await page.evaluate(() => performance.timeOrigin);
    await until(() => result.signRequests && latest(), "no sign request or snapshot");
    await page.waitForFunction(() => {
      const n = globalThis.__numinia, m = n?.view?.cargaMundo();
      return n?.probe.done && n.informe.primerCuadroMs && m.total > 60 && m.total - m.listas === 1;
    });
    await page.evaluate(observeEntry);
    result.before = await covered(page);
    result.start = latest();
    await press(page, "KeyW", () => wait(900));
    const tick = latest().tick;
    await until(() => latest().tick >= tick + 8, "no snapshots after hidden W");
    result.after = await covered(page);
    result.underCover = latest();
    assert.equal(result.signRequests, 1);
  } finally { gate.resolve(); }

  await page.waitForFunction(() => document.querySelector("#carga").hidden);
  result.atFadeEnd = latest();
  await page.waitForFunction(() => globalThis.__numinia.funciones.actual()["elegir-avatar"] !== undefined);
  const chooser = await page.evaluate(() => globalThis.__numinia.funciones.actual()["elegir-avatar"]);
  if (chooser) {
    await page.locator("#elegir-avatar-panel[open] #elegir-avatar-entrar").click();
    await page.locator("#elegir-avatar-panel").waitFor({ state: "detached" });
  }
  const marks = await page.evaluate(() => {
    const { informe, view } = globalThis.__numinia;
    return { ...globalThis.entryMarks, welcomeMs: informe.bienvenidaMs, firstDrawMs: informe.primerCuadroMs,
      loading: informe.carga, ready: view.cargaMundo(), backend: view.backend };
  });
  Object.assign(result, marks);
  assert(marks.keyup > marks.keydown && marks.keyup <= result.after.ms, "expected W down and up under opaque cover");
  assert(marks.fadeEndMs && (!chooser || marks.chooserClosedMs >= marks.chooserOpenMs));
  result.decisionsEndMs = marks.chooserClosedMs ?? marks.fadeEndMs;
  result.automatedChoiceMs = chooser ? marks.chooserClosedMs - Math.max(marks.chooserOpenMs, marks.fadeEndMs) : 0;
  assert(!marks.loading.tope && marks.loading.pendientes === 0 && marks.ready.fallidas === 0 && marks.ready.listas === marks.ready.total);
  // Let any queued movement reach the server before issuing a fresh command.
  const tick = latest().tick;
  await until(() => latest().tick >= tick + 10, "no snapshots after entry");
  const drift = (end) => Math.max(...snapshots.filter((s) => s.tick >= result.start.tick && s.tick <= end.tick).map((s) => distance(s, result.start)));
  result.hiddenMeters = drift(result.underCover);
  await play(page, snapshots);
  result.beforeNewKeyMeters = drift(result.beforeVisibleKey);
  assert.equal(result.pageErrors + result.consoleErrors, 0, "browser errors");
  assert.equal(result.hiddenMeters, 0, "server moved while #carga was opaque");
  assert.equal(result.beforeNewKeyMeters, 0, "server moved before a new visible key");
}

const dir = mkdtempSync(join(tmpdir(), "primer-paso-"));
const server = spawn(process.execPath, ["packages/server/src/main.ts"], {
  cwd: repo, stdio: ["pipe", "pipe", "ignore"], env: { HOME: dir, TMPDIR: dir, HOST: "127.0.0.1", PORT: String(port),
    MOTOR_MUNDO: join(dir, "mundo"), MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no", MOTOR_QA: "1", WWW_DIR: www,
    MOTOR_SALIR_SI_STDIN_CIERRA: "1" },
});
const stopped = once(server, "exit");
// Never navigate to an unrelated server if the requested port was already taken.
let browser, listening = false;
createInterface({ input: server.stdout }).on("line", (line) => {
  if (line.startsWith(`[instancia] ws://127.0.0.1:${port} `)) listening = true;
});
try {
  await until(async () => {
    assert.equal(server.exitCode, null, "QA server exited");
    return listening && (await fetch(`${base}/health`).catch(() => null))?.ok;
  }, "QA server not ready");
  browser = await chromium.launch({ executablePath: resolveChrome(), headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 }, locale: "es-ES", serviceWorkers: "block" });
  await test(page);
} catch (error) {
  result.failure = error.message;
  process.exitCode = 1;
} finally {
  console.log(JSON.stringify(result));
  try { await browser?.close(); } finally {
    server.kill("SIGTERM");
    await stopped;
    rmSync(dir, { recursive: true, force: true });
  }
}
