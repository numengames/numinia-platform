// glb: the shared walk over a .glb container, and what each of its two readers still accepts of the same files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GLB_BIN, GLB_JSON, glbChunks, glbHeader } from "../packages/core/src/index.ts";
import { comprobarGlb } from "../packages/net/src/ficheros.ts";
import { trozosDeGlb } from "../packages/sim/src/colision-glb.ts";

const u32 = (...v: number[]) => { const o = new Uint8Array(v.length * 4), d = new DataView(o.buffer); v.forEach((x, i) => d.setUint32(i * 4, x, true)); return o; };
const cat = (...p: Uint8Array[]) => new Uint8Array(p.flatMap((x) => [...x]));
const chunk = (type: number, body: Uint8Array) => cat(u32(body.length, type), body);
const glb = (chunks: Uint8Array[], declared?: number, version = 2) => { const body = cat(...chunks); return cat(u32(0x46546c67, version, declared ?? 12 + body.length), body); };
const JSON_OK = chunk(GLB_JSON, new TextEncoder().encode('{"asset":{"version":"2.0"}}'));
const BIN = chunk(GLB_BIN, new Uint8Array([1, 2, 3, 4]));

test("header: each fault has its code, and the declared length is returned unchecked", () => {
  assert.deepEqual(glbHeader(new Uint8Array(19)), { ok: false, fault: "short" });
  assert.deepEqual(glbHeader(new Uint8Array(20)), { ok: false, fault: "magic" });
  assert.deepEqual(glbHeader(glb([JSON_OK], undefined, 1)), { ok: false, fault: "version", version: 1 });
  assert.deepEqual(glbHeader(glb([JSON_OK], 9999)), { ok: true, length: 9999 });
});

test("chunks: in file order, and a cut header or an oversized chunk is the last step", () => {
  const two = glb([JSON_OK, BIN]);
  assert.deepEqual([...glbChunks(two, two.length)].map((c) => c.ok && [c.type, c.body.length]), [[GLB_JSON, 27], [GLB_BIN, 4]]);
  const tail = glb([JSON_OK, new Uint8Array(7)]);
  assert.deepEqual([...glbChunks(tail, tail.length)].at(-1), { ok: false, fault: "cut" });
  const big = glb([JSON_OK, u32(999, GLB_BIN), BIN]);
  const steps = [...glbChunks(big, big.length)];
  assert.equal(steps.length, 2);
  assert.deepEqual(steps[1], { ok: false, fault: "overflow", length: 999 });
});

test("the upload check is stricter than the collision reader, as before", () => {
  const onlySim: [string, Uint8Array][] = [
    ["bytes after the declared length", cat(glb([JSON_OK, BIN]), new Uint8Array(8))],
    ["declared length past the end", glb([JSON_OK, BIN], 9999)],
    ["a tail too short to be a chunk", glb([JSON_OK, new Uint8Array(4)])],
    ["BIN before JSON", glb([BIN, JSON_OK])],
  ];
  for (const [name, bytes] of onlySim) {
    assert.equal(comprobarGlb(bytes).ok, false, name);
    assert.equal(trozosDeGlb(bytes).ok, true, name);
  }
  const nulPadded = glb([chunk(GLB_JSON, new TextEncoder().encode('{"asset":{"version":"2.0"}}\0'))]); // the one case the other way round
  assert.equal(comprobarGlb(nulPadded).ok, true);
  assert.equal(trozosDeGlb(nulPadded).ok, false);
});
