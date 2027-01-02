// Many big `malla` things must not switch mesh collision off: the world mesh has a cap on its TOTAL triangles
// (limits.json collision_mesh_total_triangles_max). The thing that does not fit is left out, the rest still collide,
// the server and the page leave out the same one, and the server says which and what to do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { construirMallaCliente } from "../packages/client/src/malla-glb.ts";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { MALLA_TRIANGULOS_MAX } from "../packages/sim/src/colision-glb.ts";
import { BVH_TRIS_MAX } from "../packages/sim/src/bvh.ts";
import { CELDAS_COLISION_MAX, triangulosDeTerreno } from "../packages/sim/src/terreno-malla.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";

/** A .glb of `n` triangles (one up-facing triangle, indexed n times). */
function glb(n: number): Uint8Array {
  const pos = new Uint8Array(Float32Array.from([0, 0, 0, 0, 0, 1, 1, 0, 0]).buffer);
  const idx = new Uint8Array(Uint32Array.from({ length: n * 3 }, (_, i) => i % 3).buffer);
  const j = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3" }, { bufferView: 1, componentType: 5125, count: n * 3, type: "SCALAR" }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }, { buffer: 0, byteOffset: pos.length, byteLength: idx.length }], buffers: [{ byteLength: pos.length + idx.length }] }));
  const jp = (4 - (j.length % 4)) % 4, at = 20 + j.length + jp, len = pos.length + idx.length, out = new Uint8Array(at + 8 + len), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, j.length + jp, true); dv.setUint32(16, 0x4e4f534a, true); out.set(j, 20); out.fill(0x20, 20 + j.length, at);
  dv.setUint32(at, len, true); dv.setUint32(at + 4, 0x004e4942, true); out.set(pos, at + 8); out.set(idx, at + 8 + pos.length);
  return out;
}
const files = new Map([50_000, 30_000, 1].map((n) => [String(n).padStart(64, "0"), glb(n)]));
const read = (h: string) => files.get(h) ?? null;
const thing = (i: number, n: number): [string, Record<string, unknown>] =>
  [`objetos:${String(i).padStart(3, "0")}`, { colision: "malla", modelo: String(n).padStart(64, "0"), ext: "glb", x: i * 2, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }];

test("a full mesh still leaves room in the tree for the largest terrain", () => {
  const n = triangulosDeTerreno({ semilla: 1, tamano: 10_000, plaza: 10, estanque: false } as never, () => 0).tris.length / 9;
  assert.equal(n, 2 * CELDAS_COLISION_MAX ** 2 + 8 * CELDAS_COLISION_MAX);
  assert.ok(MALLA_TRIANGULOS_MAX + n <= BVH_TRIS_MAX);
});

test("21 things of 50,000 triangles: the tree is still built, with the first 20", async () => {
  const things = Array.from({ length: 21 }, (_, i) => thing(i, 50_000));
  const server = await construirMalla(read)([...things].reverse());
  assert.equal(server?.count, 1_000_000);
  const page = await construirMallaCliente(things, async (h) => read(h));
  assert.equal(page.mesh?.count, 1_000_000);
});

test("only the thing that does not fit is left out: a later smaller one still collides, the same on both sides", async () => {
  const things = [...Array.from({ length: 19 }, (_, i) => thing(i, 50_000)), thing(19, 30_000), thing(20, 50_000), thing(21, 1)];
  const server = await construirMalla(read)([...things].reverse());
  const page = await construirMallaCliente(things, async (h) => read(h));
  assert.equal(server?.count, 980_001);
  assert.deepEqual(page.mesh?.tris, server?.tris);
});

test("a running world says which things were left out and what to do, once per list", async () => {
  const cosas = defineFeature({
    id: "cosas", version: 1, describe: "Things with a collision mesh.",
    state: { describe: "Each thing: collision and model.", fields: { colision: { kind: "enum", values: ["ninguna", "malla"], default: "ninguna" }, modelo: { kind: "text", default: "", maxBytes: 64 } } },
  });
  let api!: ServerApi, built = 0;
  const lines: string[] = [], build = construirMalla(read);
  const counted = Object.assign(async (e: Parameters<typeof build>[0]) => { const r = await build(e); built++; return r; }, { faltaAlgo: build.faltaAlgo, sinSitio: build.sinSitio });
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 2, features: [serverPart(cosas, (a) => { api = a; })], construirMalla: counted, log: (l) => { lines.push(l); } });
  const step = async () => { const before = built; inst.tick(); while (built === before) await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)); };
  const warnings = () => lines.filter((l) => l.startsWith("[malla]") && l.includes("triángulos"));
  const set = (i: number) => api.state.set(String(i).padStart(3, "0"), { colision: "malla", modelo: String(50_000).padStart(64, "0") });
  for (let i = 0; i < 21; i++) set(i);
  await step();
  assert.equal(warnings().length, 1, lines.join("\n"));
  assert.match(warnings()[0], /cosas:020\. Simplifica/);
  assert.ok(!warnings()[0].includes("cosas:019"));
  api.state.set("020", { colision: "malla", modelo: String(30_000).padStart(64, "0") }); // another build, the same left out
  await step();
  assert.equal(warnings().length, 1);
  set(21);
  await step();
  assert.equal(warnings().length, 2);
  assert.match(warnings()[1], /cosas:020, cosas:021/);
});
