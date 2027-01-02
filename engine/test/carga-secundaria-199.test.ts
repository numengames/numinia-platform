// Secondary boot downloads of apps/plaza/main.ts: phone layout, gamepad, held throw, world `interfaz`, menus.
// Each block is cut out of main.ts and run with a fake `import()`, so the page's own wiring is what is tested.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { boundedLoad, mountWhenLoaded, LOAD_TIMEOUT_MS } from "../apps/plaza/bounded-load.ts";
import { conSusHojas } from "../apps/plaza/hojas.ts";

const aux: Record<string, unknown> = await import("../apps/plaza/carga-secundaria.ts").then((m) => ({ ...m }), () => ({}));
const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");

function block(from: string, to: string): string {
  const a = main.indexOf(from), b = main.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `markers not found: ${from}`);
  return main.slice(a, b);
}
const AsyncFunction = (async () => {}).constructor as new (...a: string[]) => (...v: unknown[]) => Promise<unknown>;
function run(code: string, scope: Record<string, unknown>, result = ""): Promise<unknown> {
  const all = { boundedLoad, mountWhenLoaded, conSusHojas, ...aux, ...scope };
  const js = stripTypeScriptTypes(code).replace(/\bimport\("/g, 'fakeImport("') + result;
  return new AsyncFunction(...Object.keys(all), js)(...Object.values(all));
}
const flush = async (): Promise<void> => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };
const pass = async (t: TestContext, ms: number): Promise<void> => { t.mock.timers.tick(ms); await flush(); };
function quiet(t: TestContext): void { t.mock.timers.enable({ apis: ["setTimeout"] }); t.mock.method(console, "warn", () => {}); }

/** A download that fails `failures` times, then brings `piece`. */
function flaky(piece: unknown, failures: number) {
  const calls: string[] = [];
  return { calls, fakeImport: (path: string) => { calls.push(path); return calls.length <= failures ? Promise.reject(new Error("offline")) : Promise.resolve(piece); } };
}

const phone = (extra: Record<string, unknown>) => run(block("// ---- U24: the phone layout", "// ---- determinism probe"), {
  enMovil: true, interaccion: {}, acts: [], tx: (a: string) => a, ocultos: new Set(), pedirSalto() {}, reptar: {}, vueloDePagina: {}, jetpack: {}, session: {}, control: {},
  mandosVuelo: {}, cajaChat: {}, mapa: {}, misiones: {}, pesca: {}, nombres: {}, perfil: () => ({ forzado: false }), matchMedia: () => ({ matches: true }), ...extra,
});

test("phone layout: a failed download is asked for again and mounted once", async (t) => {
  quiet(t);
  let mounts = 0;
  const net = flaky({ montarMovil: () => { mounts++; } }, 1);
  await phone({ fakeImport: net.fakeImport });
  await flush(); await pass(t, 2_000); await pass(t, 60_000);
  assert.equal(net.calls.length, 2);
  assert.equal(mounts, 1);
});

test("phone layout: a download that never settles times out and the next one mounts", async (t) => {
  quiet(t);
  let mounts = 0, calls = 0;
  await phone({ fakeImport: () => (++calls === 1 ? new Promise(() => {}) : Promise.resolve({ montarMovil: () => { mounts++; } })) });
  await pass(t, LOAD_TIMEOUT_MS); await pass(t, 2_000);
  assert.equal(calls, 2);
  assert.equal(mounts, 1);
});

function gamepad(fakeImport: (p: string) => Promise<unknown>) {
  const listeners: (() => void)[] = [];
  const done = run(block("// ---- A08-M1", "// ---- J7b"), {
    fakeImport, view: { cam: { mandosDe() {} }, vr: {} }, mandos: () => null, rueda: {}, pesca: {}, interaccion: {}, leerPads: () => [],
    addEventListener: (type: string, f: () => void, o?: { once?: boolean }) => {
      if (type !== "gamepadconnected") return;
      let used = false;
      listeners.push(() => { if (!used) { used = !!o?.once; f(); } });
    },
  });
  return { done, connect: () => listeners.forEach((f) => f()) };
}

test("gamepad: retries a failed download on its own and on a reconnection, mounting once", async (t) => {
  quiet(t);
  let mounts = 0;
  const net = flaky({ montarMando: () => { mounts++; } }, 1);
  const pad = gamepad(net.fakeImport);
  await pad.done;
  assert.equal(net.calls.length, 0, "nothing is fetched without a pad");
  pad.connect(); await flush();
  pad.connect(); await flush(); // the person plugs it again
  pad.connect(); await pass(t, 60_000);
  assert.equal(net.calls.length, 2);
  assert.equal(mounts, 1);
});

test("held throw: a failed download is asked for again and mounted once", async (t) => {
  quiet(t);
  let mounts = 0, changed = (): void => {};
  const net = flaky({ montarLanzar: () => { mounts++; } }, 1);
  await run(block("// TIR1:", "{ const soltar = inventarioCtl"), {
    fakeImport: net.fakeImport, cogiblesCtl: { mias: () => [1], alCambiar: (f: () => void) => { changed = f; } },
    view: {}, teclas: {}, escribiendo: () => false, session: {},
  });
  await flush(); changed(); await flush(); changed(); await pass(t, 60_000);
  assert.equal(net.calls.length, 2);
  assert.equal(mounts, 1);
});

const boot = (fakeImport: () => Promise<unknown>) => {
  let value: unknown;
  const from = main.includes("const interfazTrozo") ? "const interfazTrozo" : "let interfazMundo"; // the piece's loader is declared just above
  void run(block(from, "// QA1 (D-130)"), { fakeImport, estado: { interfaz: {} } }, "\nreturn { interfazMundo, ocultos };").then((v) => { value = v; }, (e: unknown) => { value = e; });
  return () => value;
};

test("world `interfaz`: a failed download does not stop the boot", async (t) => {
  quiet(t);
  const value = boot(() => Promise.reject(new Error("offline")));
  await flush();
  assert.deepEqual(value(), { interfazMundo: null, ocultos: new Set() });
});

test("world `interfaz`: a hung download holds the boot for at most 1.5 s", async (t) => {
  quiet(t);
  const value = boot(() => new Promise(() => {}));
  await flush(); await pass(t, 1_500);
  assert.deepEqual(value(), { interfazMundo: null, ocultos: new Set() });
  await pass(t, LOAD_TIMEOUT_MS); // the abandoned attempt ends without an unhandled rejection
});

test("world `interfaz`, game menu and VR menu downloads all go through the bounded loader", () => {
  assert.match(main, /if \(st\.interfaz\) void interfazTrozo\.get\(\)\.then\(/);
  assert.match(main, /mountWhenLoaded\("medidas", \(\) => import\("\.\/medidas\.ts"\)/);
  assert.match(main, /mountWhenLoaded\("vr-menu", \(\) => Promise\.all\(\[import\("\.\/xr-menu\.ts"\)/);
});
