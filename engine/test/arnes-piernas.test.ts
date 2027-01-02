// The shared harness of the browser legs, loaded without a browser: stand-in pages and short-lived processes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error a plain .mjs module of tools/, without types
import * as arnes from "../tools/e2e-piernas/_arnes.mjs";

test("the harness is marked as a module, not as a leg", () => {
  assert.match(readFileSync(new URL("../tools/e2e-piernas/_arnes.mjs", import.meta.url), "utf8"), /^\/\/ e2e-auxiliar\n/);
});

test("arrancar keeps both outputs under the given name, and cerrar stops what is still running", async () => {
  const procs: any[] = [];
  const arrancar = arnes.crearArrancar(procs, process.cwd());
  const p = arrancar(process.execPath, ["-e", "console.log(process.env.HOLA); console.error('mal'); setInterval(() => {}, 1000)"], { HOLA: "hola" }, "server");
  while (!/hola/.test(procs[0].log()) || !/mal/.test(procs[0].log())) await arnes.sleep(20);
  assert.equal(procs[0].nombre, "server");
  assert.equal(procs[0].p, p);
  const fin = new Promise((ok) => p.once("exit", (_code: unknown, signal: unknown) => ok(signal)));
  arnes.cerrar(procs);
  assert.equal(await fin, "SIGTERM");
});

test("nota adds one step with its seconds", () => {
  const out: any = { pasos: [] };
  arnes.crearNota(out, Date.now() - 2000)("entrar", { n: 1 });
  assert.equal(out.pasos[0].paso, "entrar");
  assert.equal(out.pasos[0].n, 1);
  assert.ok(out.pasos[0].s >= 2);
});

test("abrir opens the url, collects page errors and hands back the page", async () => {
  const errors: string[] = [], visto: unknown[] = [];
  const page = { on: (_e: string, f: (e: Error) => void) => f(new Error("roto")), goto: async (u: string) => { visto.push(u); }, waitForFunction: async () => {} };
  assert.equal(await arnes.crearAbrir(errors)({ newPage: async () => page }, "http://x/"), page);
  assert.deepEqual(visto, ["http://x/"]);
  assert.deepEqual(errors, ["Error: roto"]);
});

test("caminar holds the keys towards the target until it is near", async () => {
  let x = 0;
  const teclas: string[] = [];
  const page = {
    bringToFront: async () => {}, evaluate: async () => ({ x, z: 0 }), waitForTimeout: async () => {},
    keyboard: { down: async (k: string) => { teclas.push(k); if (k === "KeyD") x += 5; }, up: async () => {} },
  };
  assert.equal(await arnes.caminar(page, 5, 0), 0);
  assert.deepEqual(teclas, ["Shift", "KeyD"]);
});

test("foto writes under its folder with its prefix, and nothing without a folder", async () => {
  const rutas: string[] = [];
  const page = { screenshot: async (o: { path: string }) => { rutas.push(o.path); } };
  await arnes.crearFoto("", "a-")(page, "uno");
  await arnes.crearFoto("shots", "a-")(page, "dos");
  assert.deepEqual(rutas, [join("shots", "a-dos.png")]);
});
