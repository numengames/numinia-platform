// A02-M8, the explicit way: the engine does not guess the floor. A world with a raised model floor declares `aparicion.y`
// (shown to work here, on a running server and in the page); when it does not, the server says so once, in its log.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import type { InstanceOptions } from "../packages/instance/src/index.ts";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { defineFeature, serverPart, clientPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { construirMallaCliente } from "../packages/client/src/malla-glb.ts";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { checkWorld } from "../packages/cli/src/check-world.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

type Caja = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
/** Closed boxes with their faces outwards, as a modelling tool exports them. */
function solidos(...cajas: Caja[]): { v: number[]; idx: number[] } {
  const v: number[] = [], idx: number[] = [];
  for (const [x0, y0, z0, x1, y1, z1] of cajas) {
    const b = v.length / 3;
    v.push(x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1);
    for (const [i, j, k, l] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3], [1, 2, 6, 5], [3, 7, 6, 2], [0, 1, 5, 4]]) idx.push(b + i, b + j, b + k, b + i, b + k, b + l);
  }
  return { v, idx };
}
const cosas = defineFeature({
  id: "cosas", version: 1, describe: "Things with a collision kind (a world floor from a GLB mesh).",
  state: {
    describe: "Each thing: its collision kind and where it is.",
    fields: { colision: { kind: "enum", values: ["ninguna", "malla"], default: "ninguna" }, modelo: { kind: "text", maxBytes: 64 }, ext: { kind: "text", maxBytes: 8 }, x: { kind: "int", min: -1000, max: 1000 }, y: { kind: "int", min: -1000, max: 1000 }, z: { kind: "int", min: -1000, max: 1000 },
      rx: { kind: "int", min: -360, max: 360 }, ry: { kind: "int", min: -360, max: 360 }, rz: { kind: "int", min: -360, max: 360 },
      sx: { kind: "int", min: 1, max: 100 }, sy: { kind: "int", min: 1, max: 100 }, sz: { kind: "int", min: 1, max: 100 } },
  },
});
function glb(g: { v: number[]; idx: number[] }): Uint8Array {
  const pos = new Uint8Array(Float32Array.from(g.v).buffer), ind = new Uint8Array(Uint16Array.from(g.idx).buffer), eje = (k: number) => g.v.filter((_, i) => i % 3 === k);
  const bin = new Uint8Array(pos.length + ind.length + ((4 - (ind.length % 4)) % 4)); bin.set(pos); bin.set(ind, pos.length);
  const json = Buffer.from(JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: g.v.length / 3, type: "VEC3", min: [0, 1, 2].map((k) => Math.min(...eje(k))), max: [0, 1, 2].map((k) => Math.max(...eje(k))) }, { bufferView: 1, componentType: 5123, count: g.idx.length, type: "SCALAR" }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }, { buffer: 0, byteOffset: pos.length, byteLength: ind.length }], buffers: [{ byteLength: bin.length }] }));
  const jp = (4 - (json.length % 4)) % 4, total = 28 + json.length + jp + bin.length, out = Buffer.alloc(total, 0x20);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8); out.writeUInt32LE(json.length + jp, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  const at = 20 + json.length + jp; out.writeUInt32LE(bin.length, at); out.writeUInt32LE(0x004e4942, at + 4); out.set(bin, at + 8);
  return out;
}

const losa = (y0: number, y1: number, h = 8): Caja => [-h, y0, -h, h, y1, h];
/** A level sheet at 10 m with both faces. */
const doble = { v: [-8, 10, -8, -8, 10, 8, 8, 10, 8, 8, 10, -8], idx: [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0] };
const SUELOS: [string, { v: number[]; idx: number[] }][] = [
  ["a slab", solidos(losa(9.8, 10))],
  ["a 5 m thick slab", solidos(losa(5, 10))],
  ["a slab with a beam under it", solidos(losa(9.8, 10), [-8, 4, -0.5, 8, 4.4, 0.5])],
  ["a double-sided sheet", doble],
  ["a slab with a roof over it", solidos(losa(9.8, 10), losa(13, 13.2))],
];
const AREA = { x: 0, z: 0, radio: 4 };
const COSA = { colision: "malla", ext: "glb", x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 };
const espera = async (listo: () => boolean, que: string) => { for (let i = 0; i < 400 && !listo(); i++) await new Promise((r) => setTimeout(r, 25)); assert.ok(listo(), que); };
const AVISO = /aparicion\.y/;

for (const [nombre, modelo] of SUELOS)
test(`declared height on a running server, ${nombre}: born at 10 m, still there 40 ticks later, the page agrees, no warning`, async () => {
  const bytes = glb(modelo), hash = createHash("sha256").update(bytes).digest("hex"), dir = carpetaTemporal("aviso-");
  writeFileSync(join(dir, `${hash}.glb`), bytes);
  let api!: ServerApi;
  const lineas: string[] = [];
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, biblioteca: null, subidas: dir, aparicion: { ...AREA, y: 10 }, features: [serverPart(cosas, (a) => { api = a; })], log: (l) => { lineas.push(l); } });
  let ws: WebSocket | undefined, reloj: ReturnType<typeof setInterval> | undefined;
  try {
    await espera(() => !!api, "the feature is set up");
    api.state.set("isla", { ...COSA, modelo: hash });
    await espera(() => srv.inst.sim.mesh !== null, "the server built the mesh");
    const socket = ws = new WebSocket(`ws://127.0.0.1:${srv.port}/`); socket.binaryType = "arraybuffer";
    let oir: (b: Uint8Array) => void = () => {};
    const pagina = new ClientSession({ sentBytes: 0, send: (b: Uint8Array) => { if (socket.readyState === 1) socket.send(b as Uint8Array<ArrayBuffer>); }, onMessage: (f: (b: Uint8Array) => void) => { oir = f; } }, { features: [clientPart(cosas, () => {})], identity: { load: () => null, save: () => {} }, construirGlb: (entradas) => construirMallaCliente(entradas, async (h) => (h === hash ? bytes : null)) });
    socket.onmessage = (m) => oir(new Uint8Array(m.data as ArrayBuffer));
    await espera(() => pagina.entity >= 0, "welcomed");
    const altura = () => fxToFloat(srv.inst.sim.tf.cols.y[pagina.entity]);
    assert.ok(Math.abs(altura() - 10) < 0.02, `born at 10 m, got ${altura()}`);
    reloj = setInterval(() => pagina.tick(0, 0), 50);
    const desde = srv.inst.sim.tick;
    await espera(() => srv.inst.sim.tick >= desde + 40, "40 ticks");
    assert.ok(Math.abs(altura() - 10) < 0.02, `still at 10 m, got ${altura()}`);
    const mio = () => fxToFloat((pagina as unknown as { cur: { y: number } }).cur.y);
    await espera(() => Math.abs(mio() - altura()) < 0.02, `the page stands where the server does (page ${mio()}, server ${altura()})`);
    assert.deepEqual(lineas.filter((l) => AVISO.test(l)), []);
  } finally {
    clearInterval(reloj); ws?.close(); await srv.close();
  }
});

const vuelta = () => new Promise<void>((r) => setImmediate(r));
/** An instance whose one model is `modelo`: builds the mesh and returns what it logged. */
async function avisos(modelo: { v: number[]; idx: number[] }, extra: Partial<InstanceOptions> = {}) {
  const lineas: string[] = [], hash = "c".repeat(64), bytes = glb(modelo);
  let api!: ServerApi;
  const inst = new Instance({ seed: 7, capacity: 8, k: 50, snapshotEvery: 2, features: [serverPart(cosas, (a) => { api = a; })], construirMalla: construirMalla(() => bytes), log: (l) => { lineas.push(l); }, ...extra });
  const construida = async () => { for (let i = 0; i < 20; i++) { inst.tick(); await vuelta(); } };
  inst.tick(); api.state.set("isla", { ...COSA, modelo: hash }); await construida();
  return { inst, api, construida, dicho: () => lineas.filter((l) => AVISO.test(l)) };
}

/** The heights a warning lists, as [from, to] bands in metres. */
const vistas = (aviso: string) => (/alturas \(m\): ([^;]+);/.exec(aviso)?.[1] ?? "").split(", ").map((t) => t.split(" a ").map(Number)).map(([a, b = a]) => [a, b]);
const ve = (aviso: string, y: number) => vistas(aviso).some(([a, b]) => y >= a - 0.1 && y <= b + 0.1);
/** No height is offered as the right one, and nothing replaces the whole block (`giro` would be lost). */
function sinReceta(aviso: string): void {
  assert.doesNotMatch(aviso, /"aparicion"|"y"|\by`?\s*[:=]\s*[1-9]/);
  for (const dice of [/entorno\/entorno\.json/, /dentro de `aparicion`/, /`y`/, /`x`, `z` y `radio`/, /un poco por encima/, /altura 0/, /comprueba/]) assert.match(aviso, dice);
}

for (const [nombre, modelo] of SUELOS)
test(`no declared height, ${nombre}: one warning with what is seen and what to decide; nobody is moved`, async () => {
  const { inst, api, construida, dicho } = await avisos(modelo);
  assert.equal(dicho().length, 1, dicho().join("\n"));
  sinReceta(dicho()[0]);
  assert.ok(ve(dicho()[0], 10), dicho()[0]);
  const e = inst.connect({ sentBytes: 0, send: () => {}, onMessage: () => {} });
  api.state.set("isla", { ...COSA, modelo: "c".repeat(64), ry: 90 }); await construida();
  assert.equal(dicho().length, 1, "the same one is not repeated, however many joins and rebuilds");
  assert.ok(inst.sim.tf.cols.y[e] < fx(9), "nobody is moved");
});

/** An uneven top (9.6 to 10.4) over a flat underside at 5. */
function ondulada(): { v: number[]; idx: number[] } {
  const n = 24, h = 12, v: number[] = [], idx: number[] = [];
  for (const base of [false, true]) {
    const b = v.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) v.push(-h + i, base ? 5 : 10 + 0.4 * Math.sin(i * 0.9) * Math.cos(j * 0.7), -h + j);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = b + i * (n + 1) + j; if (base) idx.push(a, a + n + 2, a + 1, a, a + n + 1, a + n + 2); else idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  }
  return { v, idx };
}
const conHueco = solidos([-10, 9.8, -10, 10, 10, -0.8], [-10, 9.8, 0.8, 10, 10, 10], [-10, 9.8, -0.8, -0.8, 10, 0.8], [0.8, 9.8, -0.8, 10, 10, 0.8], losa(13, 13.2, 10));
for (const [nombre, modelo, suelo, area] of [
  ["an island with an uneven floor", ondulada(), 10, AREA],
  ["a roof over the flat ground", solidos(losa(3, 3.2, 10)), null, AREA],
  ["a model floor at 0 under a roof", solidos(losa(-0.2, 0, 10), losa(3, 3.2, 10)), 0, AREA],
  ["a floor with a hole in the middle, under a roof", conHueco, 10, AREA],
  ["an area larger than the floor", solidos(losa(9.8, 10)), 10, { x: 0, z: 0, radio: 20 }],
] as const)
test(`no height is recommended, ${nombre}; the real floor is among those seen`, async () => {
  const [aviso, ...mas] = (await avisos(modelo, { aparicion: area })).dicho();
  assert.deepEqual(mas, []);
  sinReceta(aviso);
  if (suelo !== null) assert.ok(ve(aviso, suelo), aviso);
  const v = vistas(aviso);
  assert.ok(v.length <= 5 && v.every(([a], i) => i === 0 || a > v[i - 1][1]), `few, sorted, no repeats: ${aviso}`);
});

test("a floor at ground level, a low step or a small shelf say nothing", async () => {
  for (const modelo of [solidos(losa(-0.2, 0)), solidos(losa(0, 0.3)), solidos(losa(-0.2, 0), [2, 0, 2, 3, 1, 3])]) assert.deepEqual((await avisos(modelo)).dicho(), []);
});

test("a declared height over an area that does not fit on the floor is told; one that fits is not", async () => {
  const isla = solidos(losa(9.8, 10));
  const [aviso, ...mas] = (await avisos(isla, { aparicion: { x: 0, z: 0, radio: 20, y: 10 } })).dicho();
  assert.deepEqual(mas, []);
  assert.match(aviso ?? "", /x 0, z 0, radio 20.*`radio`/);
  for (const aparicion of [{ ...AREA, y: 10 }, { x: 0, z: 0, radio: 8, y: 10.5 }, { x: 0, z: 0, radio: 20, y: 0 }]) assert.deepEqual((await avisos(isla, { aparicion })).dicho(), []);
  assert.deepEqual((await avisos(solidos(losa(-0.2, 0), [2, 0, 2, 3, 1, 3]), { aparicion: { x: 0, z: 0, radio: 20, y: 20 } })).dicho(), [], "a drop from the sky onto flat ground");
});

test("an early warning does not silence a later, different one; the same one is not repeated while building", async () => {
  const pergola = glb(solidos(losa(3, 3.2))), suelo = glb(solidos(losa(9.8, 10)));
  const { api, construida, dicho } = await avisos(solidos(losa(3, 3.2)), { aparicion: AREA, construirMalla: construirMalla((h) => (h === "c".repeat(64) ? pergola : suelo)) });
  assert.equal(dicho().length, 1);
  api.state.set("suelo", { ...COSA, modelo: "d".repeat(64) }); await construida();
  assert.equal(dicho().length, 2, dicho().join("\n"));
  assert.ok(ve(dicho()[1], 10), dicho()[1]);
  for (const ry of [90, 180, 270]) { api.state.set("otra", { ...COSA, modelo: "d".repeat(64), ry }); await construida(); }
  assert.equal(dicho().length, 2, dicho().join("\n"));
});

test("while a model of the world is still missing, nothing is said", async () => {
  const real = construirMalla(() => glb(solidos(losa(9.8, 10))));
  const falta = Object.assign((o: Iterable<[string, Record<string, unknown>]>) => real(o), { faltaAlgo: () => true });
  assert.deepEqual((await avisos(solidos(losa(9.8, 10)), { construirMalla: falta })).dicho(), []);
});

test("the world check says it too, and none of the repository's worlds gets the warning", async () => {
  const deMalla = async (dir: string) => (await checkWorld(dir)).warnings.filter((w) => w.at === "aparicion.y");
  const mundos = ["plantillas", "aventuras"].flatMap((d) => readdirSync(d, { withFileTypes: true }).filter((x) => x.isDirectory() && x.name !== "apps").map((x) => join(d, x.name)));
  assert.equal(mundos.length, 8, mundos.join(" "));
  for (const m of mundos) assert.deepEqual(await deMalla(m), [], m);
  const dir = carpetaTemporal("aviso-mundo-"), bytes = glb(solidos(losa(9.8, 10))), hash = createHash("sha256").update(bytes).digest("hex");
  cpSync("plantillas/blank-world", dir, { recursive: true }); mkdirSync(join(dir, "datos", "activos"), { recursive: true });
  writeFileSync(join(dir, "datos", "activos", `${hash}.glb`), bytes);
  writeFileSync(join(dir, "datos", "objetos.jsonl"), `${JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: 1, op: "s", key: "o1", value: { ...COSA, modelo: hash, tipo: "modelo" } })}\n`);
  assert.equal((await deMalla(dir)).length, 1);
});

/** A copy of the blank world with one GLB floor at 10 m, and a `giro` that following the warning must not lose. */
const ISLA = glb(solidos(losa(9.8, 10, 30)));
function carpeta(naturaleza?: unknown): string {
  const dir = carpetaTemporal("aviso-carpeta-"), hash = createHash("sha256").update(ISLA).digest("hex");
  cpSync("plantillas/blank-world", dir, { recursive: true }); mkdirSync(join(dir, "datos", "activos"), { recursive: true });
  writeFileSync(join(dir, "datos", "activos", `${hash}.glb`), ISLA);
  writeFileSync(join(dir, "datos", "objetos.jsonl"), `${JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: 1, op: "s", key: "o1", value: { ...COSA, modelo: hash, tipo: "modelo" } })}\n`);
  aparicionEn(dir, { ...AREA, giro: 90 });
  if (naturaleza) writeFileSync(join(dir, "entorno", "naturaleza.json"), JSON.stringify(naturaleza));
  return dir;
}
const entornoDe = (dir: string) => JSON.parse(readFileSync(join(dir, "entorno", "entorno.json"), "utf8"));
function aparicionEn(dir: string, cambia: Record<string, unknown>): void {
  const e = entornoDe(dir); e.aparicion = { ...e.aparicion, ...cambia };
  writeFileSync(join(dir, "entorno", "entorno.json"), JSON.stringify(e));
}
/** The server started from a world folder, as installed; `dicho` = its warnings so far. */
async function desdeCarpeta(dir: string) {
  const hijo = spawn(process.execPath, ["packages/server/src/main.ts"], { env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, MOTOR_MUNDO: dir, HOST: "127.0.0.1", PORT: "0", STATS_MS: "600000" }, stdio: ["ignore", "pipe", "pipe"] });
  let salida = "";
  for (const s of [hijo.stdout, hijo.stderr]) s.on("data", (d) => { salida += d; });
  const puerto = () => Number(/ws:\/\/[^\s:]+:(\d+)/.exec(salida)?.[1] ?? 0);
  await espera(() => puerto() > 0, "server up");
  return {
    port: puerto(),
    dicho: () => salida.split("\n").filter((l) => l.includes("[aparicion] ") && AVISO.test(l)),
    cierra: async () => { if (hijo.exitCode !== null || hijo.signalCode !== null) return; const fin = new Promise((r) => hijo.once("exit", r)); hijo.kill("SIGTERM"); await fin; },
  };
}

for (const [nombre, naturaleza, avisa] of [
  ["relief without «activa»", { schema: "numinia-engine/naturaleza@1" }, 0],
  ["fauna only", { schema: "numinia-engine/naturaleza@1", activa: true, fauna: { solo: true } }, 1],
  ["nature switched off", { schema: "numinia-engine/naturaleza@1", activa: false }, 1],
] as const)
test(`the server and the world check agree: ${nombre}`, async () => {
  const dir = carpeta(naturaleza);
  const enCheck = (await checkWorld(dir)).warnings.filter((w) => w.at === "aparicion.y").length;
  const srv = await desdeCarpeta(dir);
  try {
    await new Promise((r) => setTimeout(r, 2500));
    assert.deepEqual({ server: srv.dicho().length, check: enCheck }, { server: avisa, check: avisa });
  } finally { await srv.cierra(); }
});

test("following the warning by hand on a server started from a folder: born on the floor at 10 m, still there 40 steps later", async () => {
  const dir = carpeta();
  let srv = await desdeCarpeta(dir), ws: WebSocket | undefined, reloj: ReturnType<typeof setInterval> | undefined;
  try {
    await espera(() => srv.dicho().length === 1, "warned");
    const [, suelo] = vistas(srv.dicho()[0]).at(-1)!;
    await srv.cierra();
    aparicionEn(dir, { y: suelo });
    assert.equal(entornoDe(dir).aparicion.giro, 90);
    srv = await desdeCarpeta(dir);
    const socket = ws = new WebSocket(`ws://127.0.0.1:${srv.port}/`); socket.binaryType = "arraybuffer";
    let oir: (b: Uint8Array) => void = () => {};
    const pagina = new ClientSession({ sentBytes: 0, send: (b: Uint8Array) => { if (socket.readyState === 1) socket.send(b as Uint8Array<ArrayBuffer>); }, onMessage: (f: (b: Uint8Array) => void) => { oir = f; } }, { features: [], identity: { load: () => null, save: () => {} }, construirGlb: (entradas) => construirMallaCliente(entradas, async () => ISLA) });
    socket.onmessage = (m) => oir(new Uint8Array(m.data as ArrayBuffer));
    const altura = () => fxToFloat((pagina as unknown as { cur?: { y: number } }).cur?.y ?? 0);
    await espera(() => pagina.entity >= 0 && altura() > 0, "welcomed");
    assert.ok(Math.abs(altura() - 10) < 0.02, `born at 10 m, got ${altura()}`);
    let pasos = 0;
    reloj = setInterval(() => { pagina.tick(0, 0); pasos++; }, 50);
    await espera(() => pasos >= 40, "40 steps");
    assert.ok(Math.abs(altura() - 10) < 0.02, `still at 10 m, got ${altura()}`);
    assert.deepEqual(srv.dicho(), []);
  } finally {
    clearInterval(reloj); ws?.close(); await srv.cierra();
  }
});
