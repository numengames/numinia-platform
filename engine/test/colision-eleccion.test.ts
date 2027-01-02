// With more `malla` things than one mesh takes, the server and the page must leave out the same ones, whatever order
// each holds its state in (packages/sim/src/colision-glb.ts `elegirMalla`), and the server says which and what to do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { construirMallaCliente } from "../packages/client/src/malla-glb.ts";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { elegirMalla, textoMallaDeMas, MALLA_OBJETOS_MAX } from "../packages/sim/src/colision-glb.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";

/** One up-facing triangle. */
function glb(): Uint8Array {
  const bin = new Uint8Array(Float32Array.from([0, 0, 0, 0, 0, 1, 1, 0, 0]).buffer);
  const j = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3" }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bin.length }], buffers: [{ byteLength: bin.length }] }));
  const jp = (4 - (j.length % 4)) % 4, at = 20 + j.length + jp, out = new Uint8Array(at + 8 + bin.length), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, j.length + jp, true); dv.setUint32(16, 0x4e4f534a, true); out.set(j, 20); out.fill(0x20, 20 + j.length, at);
  dv.setUint32(at, bin.length, true); dv.setUint32(at + 4, 0x004e4942, true); out.set(bin, at + 8);
  return out;
}
const HASH = "d".repeat(64), bytes = glb(), TOTAL = MALLA_OBJETOS_MAX + 6;
const cosa = (i: number) => ({ colision: "malla", modelo: HASH, ext: "glb", x: i * 2, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 });
const clave = (i: number) => `objetos:${String(i).padStart(3, "0")}`;
const enOrden: [string, Record<string, unknown>][] = Array.from({ length: TOTAL }, (_, i) => [clave(i), cosa(i)]);
const alReves = [...enOrden].reverse();
const barajadas = enOrden.map((_, i) => enOrden[(i * 37) % TOTAL]); // 37 and 70 share no factor: each entry once
const caja: [string, Record<string, unknown>] = ["objetos:!", { colision: "caja" }];

test("any order in, the same things out: the first ones by key, and the rest named", () => {
  for (const entradas of [enOrden, alReves, barajadas, [caja, ...alReves]]) {
    const { elegidas, fuera } = elegirMalla(entradas);
    assert.deepEqual(elegidas.map(([k]) => k), enOrden.slice(0, MALLA_OBJETOS_MAX).map(([k]) => k));
    assert.deepEqual(fuera, enOrden.slice(MALLA_OBJETOS_MAX).map(([k]) => k));
  }
});

test("more things than the cap, held in another order on each side: the page's mesh has exactly the server's triangles", async () => {
  const servidor = await construirMalla(() => bytes)(alReves);
  const cliente = await construirMallaCliente(barajadas, async () => bytes);
  assert.ok(cliente.mesh && servidor);
  assert.equal(servidor.tris.length, MALLA_OBJETOS_MAX * 9);
  assert.deepEqual(Array.from(cliente.mesh.tris), Array.from(servidor.tris));
});

test("the warning counts them, names them (up to 20) and says what to do", () => {
  const uno = textoMallaDeMas(["objetos:z"]);
  assert.match(uno, new RegExp(`^${MALLA_OBJETOS_MAX + 1} objetos`));
  assert.match(uno, /objetos:z\. Quita los que sobren o cambia su colisión a «caja» o «ninguna»\./);
  const muchos = textoMallaDeMas(Array.from({ length: 23 }, (_, i) => clave(i)));
  assert.ok(muchos.includes(`${clave(19)} y 3 más.`));
  assert.ok(!muchos.includes(clave(20)));
});

test("a running world logs the things left out, once per list", async () => {
  const cosas = defineFeature({
    id: "cosas", version: 1, describe: "Things with a collision kind.",
    state: { describe: "Each thing: its collision kind.", fields: { colision: { kind: "enum", values: ["ninguna", "malla"], default: "ninguna" } } },
  });
  let api!: ServerApi;
  const lineas: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 2, features: [serverPart(cosas, (a) => { api = a; })], construirMalla: async () => null, log: (l) => { lineas.push(l); } });
  const paso = async () => { inst.tick(); await new Promise((r) => setImmediate(r)); };
  const avisos = () => lineas.filter((l) => l.startsWith("[malla]"));
  const nombre = (i: number) => String(i).padStart(3, "0");
  for (let i = 0; i < MALLA_OBJETOS_MAX; i++) api.state.set(nombre(i), { colision: "malla" });
  await paso();
  assert.deepEqual(avisos(), [], "at the cap: nothing to say");
  api.state.set(nombre(MALLA_OBJETOS_MAX), { colision: "malla" });
  await paso();
  assert.equal(avisos().length, 1);
  assert.ok(avisos()[0].includes(`cosas:${nombre(MALLA_OBJETOS_MAX)}`));
  api.state.set(nombre(0), { colision: "malla" });
  await paso();
  assert.equal(avisos().length, 1, "the same list is not said twice");
  api.state.set(nombre(MALLA_OBJETOS_MAX + 1), { colision: "malla" });
  await paso();
  assert.equal(avisos().length, 2);
  assert.ok(avisos()[1].includes(`cosas:${nombre(MALLA_OBJETOS_MAX + 1)}`));
});
