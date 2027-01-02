// hacer-altavoz: writes activos/casa/altavoz.glb, the house speaker a sound can come out of (features/objetos/emisor.ts). A plain black
// cabinet, 0.70 m tall, sitting on the ground (origin at the centre of its base) with a small and a big cone looking at +z. Own work, CC0.
// Deterministic: same bytes every run, so its sha256 (features/objetos/biblioteca.json, `ALTAVOZ` in feature.ts) never moves.
// Run: node tools/hacer-altavoz.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

/** One primitive per material: positions, normals, indices. */
const prims = [{ pos: [], nor: [], idx: [] }, { pos: [], nor: [], idx: [] }];
const CAJA = 0, CONO = 1, LADOS = 24;
const r4 = (v) => Math.round(v * 1e4) / 1e4; // fixed decimals: the same floats on every machine

function caja(m, cx, y0, cz, sx, sy, sz) {
  const p = prims[m];
  const faces = [
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  const h = [sx / 2, sy / 2, sz / 2], c = [cx, y0 + sy / 2, cz];
  for (const [n, u, v] of faces) {
    const base = p.pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) p.pos.push(r4(c[k] + n[k] * h[k] + (a * u[k] * h[k]) + (b * v[k] * h[k])));
      p.nor.push(...n);
    }
    p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
/** A band round the axis (cx, cy, +z) from radius r0 at z0 to radius r1 at z1, seen from outside when z0 < z1 or r1 < r0 (counter-clockwise). */
function banda(m, cx, cy, r0, z0, r1, z1) {
  const p = prims[m], base = p.pos.length / 3, l = Math.hypot(r1 - r0, z1 - z0), nr = (z1 - z0) / l, nz = (r0 - r1) / l;
  for (let i = 0; i <= LADOS; i++) {
    const a = (2 * Math.PI * i) / LADOS, c = Math.cos(a), s = Math.sin(a);
    p.pos.push(r4(cx + r0 * c), r4(cy + r0 * s), r4(z0), r4(cx + r1 * c), r4(cy + r1 * s), r4(z1));
    p.nor.push(r4(nr * c), r4(nr * s), r4(nz), r4(nr * c), r4(nr * s), r4(nz));
  }
  for (let i = 0; i < LADOS; i++) { const a = base + i * 2; p.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
}
/** A cone of a speaker: a raised ring on the front (z = f), the dish going in, and the cap in its middle. */
function cono(cy, R, f) {
  const borde = f + 0.012;
  banda(CONO, 0, cy, R, f, R, borde);                              // the ring's outside
  banda(CONO, 0, cy, R, borde, R * 0.86, borde);                   // its flat face
  banda(CONO, 0, cy, R * 0.86, borde, R * 0.32, f + 0.001);        // the dish
  banda(CAJA, 0, cy, R * 0.32, f + 0.001, 0, f + 0.01);            // the cap
}

caja(CAJA, 0, 0, 0, 0.4, 0.7, 0.32);
cono(0.23, 0.155, 0.16);
cono(0.53, 0.085, 0.16);

const partes = [], vistas = [], accesores = [];
let off = 0;
const bins = [];
for (const p of prims) {
  const P = new Float32Array(p.pos), N = new Float32Array(p.nor), I = new Uint16Array(p.idx);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
  for (const [arr, target] of [[P, 34962], [N, 34962], [I, 34963]]) {
    const b = Buffer.from(arr.buffer), pad = Buffer.alloc((4 - (b.length % 4)) % 4);
    vistas.push({ buffer: 0, byteOffset: off, byteLength: b.length, target });
    bins.push(b, pad); off += b.length + pad.length;
  }
  const v0 = vistas.length - 3, a0 = accesores.length;
  accesores.push(
    { bufferView: v0, componentType: 5126, count: P.length / 3, type: "VEC3", min: min.map(Math.fround), max: max.map(Math.fround) },
    { bufferView: v0 + 1, componentType: 5126, count: N.length / 3, type: "VEC3" },
    { bufferView: v0 + 2, componentType: 5123, count: I.length, type: "SCALAR" },
  );
  partes.push({ attributes: { POSITION: a0, NORMAL: a0 + 1 }, indices: a0 + 2, material: partes.length });
}
const bin = Buffer.concat(bins);
const gltf = {
  asset: { version: "2.0", generator: "numinia-engine tools/hacer-altavoz.mjs", copyright: "CC0 1.0 (Numen Games, own work)" },
  scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: "altavoz" }],
  meshes: [{ name: "altavoz", primitives: partes }],
  materials: [
    { name: "caja", pbrMetallicRoughness: { baseColorFactor: [0.03, 0.03, 0.03, 1], metallicFactor: 0, roughnessFactor: 0.7 } },
    { name: "cono", pbrMetallicRoughness: { baseColorFactor: [0.6, 0.6, 0.6, 1], metallicFactor: 0, roughnessFactor: 0.6 } },
  ],
  accessors: accesores, bufferViews: vistas, buffers: [{ byteLength: bin.length }],
};
const json = Buffer.from(JSON.stringify(gltf), "utf8");
const jsonPadded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
const total = 12 + 8 + jsonPadded.length + 8 + bin.length;
header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8);
jh.writeUInt32LE(jsonPadded.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
const glb = Buffer.concat([header, jh, jsonPadded, bh, bin]);
mkdirSync(new URL("../activos/casa/", import.meta.url), { recursive: true });
writeFileSync(new URL("../activos/casa/altavoz.glb", import.meta.url), glb);
console.log(`activos/casa/altavoz.glb · ${glb.length} bytes · sha256 ${createHash("sha256").update(glb).digest("hex")}`);
