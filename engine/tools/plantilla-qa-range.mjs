// plantilla-qa-range: writes the QA Range template (plantillas/qa-range: aventura/, entorno/, datos/) from code.
// Every model is made here (own work, CC0) and written as a .glb named by its sha256. Deterministic: no clock, no random,
// so running it twice gives the same bytes and `git diff` shows only what a change to this file meant.
// (TEX1: a row of eight fabric swatches south of the arrival spot, 6-9 m away.)
// Seven districts around the arrival plaza (0, 0), 25-60 m apart with open ground between them, each with a sign and a
// painted path from the plaza (north is -z). The pieces below are BUILT around their own origin and PLACED by the layout
// table (DESPL, sueltos, SECCIONES): moving a district means changing one line there, never the models.
//   west       MOVEMENT   movement course (stairs, ramps, ledges, gaps, low ceilings) + parkour circuit; the 100 m distance posts
//              run west along z = 30
//   north      VIEW       colour wall, materials, contrast floors with the round figures
//   east       SCREENS    the four video screens and the ten seats in front of them
//   south      GAMES      darts board, fishing pond, two fight dummies, the dice tower, two empty squares marked «place here»
//   south-west THINGS AND WIRES   lanterns, word lock, the book, the walkway quest and its door
//   north-east FLIGHT     the jetpack with open sky around
//   south-west CLIMBING   (by the reading judge) two climbable blocks, a raised slab to walk under, a plain block
// Run from the repository root: node tools/plantilla-qa-range.mjs
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, cpSync } from "node:fs";
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const motor = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(motor, "plantillas/qa-range");

const sha = (b) => createHash("sha256").update(b).digest("hex");

// ---------- geometry: a mesh builder with position, normal, vertex colour ----------
function malla() {
  const pos = [], nor = [], col = [], idx = [];
  const quad = (a, b, c, d, n, rgb) => { // a b c d counter-clockwise seen from the side the normal points to
    const base = pos.length / 3;
    for (const p of [a, b, c, d]) { pos.push(...p); nor.push(...n); col.push(...rgb); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const tri = (a, b, c, n, rgb) => {
    const base = pos.length / 3;
    for (const p of [a, b, c]) { pos.push(...p); nor.push(...n); col.push(...rgb); }
    idx.push(base, base + 1, base + 2);
  };
  const caja = (x0, y0, z0, x1, y1, z1, rgb) => {
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], rgb);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], rgb);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], rgb);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], rgb);
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], rgb);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], rgb);
  };
  // a ramp going up toward -z: from (z0, y=0) to (z0 - run, y=h), x0..x1 wide
  const rampa = (x0, x1, z0, run, h, rgb) => {
    const z1 = z0 - run, len = Math.hypot(run, h), n = [0, run / len, h / len];
    quad([x0, 0, z0], [x1, 0, z0], [x1, h, z1], [x0, h, z1], n, rgb);
    quad([x1, 0, z1], [x0, 0, z1], [x0, h, z1], [x1, h, z1], [0, 0, -1], rgb);
    tri([x1, 0, z0], [x1, 0, z1], [x1, h, z1], [1, 0, 0], rgb);
    tri([x0, 0, z1], [x0, 0, z0], [x0, h, z1], [-1, 0, 0], rgb);
    quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, -1, 0], rgb);
  };
  const esfera = (cx, cy, cz, r, rgb, seg = 20, anillos = 12) => {
    const base = pos.length / 3;
    for (let i = 0; i <= anillos; i++) {
      const th = (Math.PI * i) / anillos;
      for (let j = 0; j <= seg; j++) {
        const ph = (2 * Math.PI * j) / seg, n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        pos.push(cx + r * n[0], cy + r * n[1], cz + r * n[2]); nor.push(...n); col.push(...rgb);
      }
    }
    for (let i = 0; i < anillos; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + seg + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  };
  return { pos, nor, col, idx, quad, tri, caja, rampa, esfera };
}

// sRGB 0-255 to linear 0-1 (glTF vertex colours and baseColorFactor are linear)
const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const rgb = (r, g, b) => [lin(r), lin(g), lin(b)];
const hex = (h) => rgb(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));

// ---------- GLB writer: one node per part, each part = (mesh builder, material) ----------
function glb(nombre, partes) {
  const views = [], accessors = [], meshes = [], nodes = [], materials = [], chunks = [];
  let off = 0;
  const view = (buf, target) => { const pad = Buffer.alloc((4 - (buf.length % 4)) % 4); views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, target }); chunks.push(buf, pad); off += buf.length + pad.length; return views.length - 1; };
  for (const [i, p] of partes.entries()) {
    const m = p.malla, n = m.pos.length / 3;
    const P = new Float32Array(m.pos), N = new Float32Array(m.nor), C = new Float32Array(m.col);
    const I = n > 65535 ? new Uint32Array(m.idx) : new Uint16Array(m.idx);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < n; k++) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], P[k * 3 + a]); max[a] = Math.max(max[a], P[k * 3 + a]); }
    const a0 = accessors.length;
    accessors.push({ bufferView: view(Buffer.from(P.buffer), 34962), componentType: 5126, count: n, type: "VEC3", min, max });
    accessors.push({ bufferView: view(Buffer.from(N.buffer), 34962), componentType: 5126, count: n, type: "VEC3" });
    accessors.push({ bufferView: view(Buffer.from(C.buffer), 34962), componentType: 5126, count: n, type: "VEC3" });
    accessors.push({ bufferView: view(Buffer.from(I.buffer), 34963), componentType: n > 65535 ? 5125 : 5123, count: m.idx.length, type: "SCALAR" });
    materials.push(p.material);
    meshes.push({ name: p.nombre, primitives: [{ attributes: { POSITION: a0, NORMAL: a0 + 1, COLOR_0: a0 + 2 }, indices: a0 + 3, material: i }] });
    nodes.push({ mesh: i, name: p.nombre });
  }
  const bin = Buffer.concat(chunks);
  const gltf = {
    asset: { version: "2.0", generator: "tools/plantilla-qa-range.mjs", copyright: "CC0 1.0 (Numen Games, own work)" },
    scene: 0, scenes: [{ name: nombre, nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors, bufferViews: views,
    buffers: [{ byteLength: bin.length }],
  };
  const json = Buffer.from(JSON.stringify(gltf), "utf8");
  const jsonPadded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + jsonPadded.length + 8 + bin.length, 8);
  jh.writeUInt32LE(jsonPadded.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const bytes = Buffer.concat([header, jh, jsonPadded, bh, bin]);
  // the model's own box (what `solido` collides with) and its triangle count
  let tris = 0; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of partes) { tris += p.malla.idx.length / 3; for (let k = 0; k < p.malla.pos.length; k += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.malla.pos[k + a]); hi[a] = Math.max(hi[a], p.malla.pos[k + a]); } }
  // the box in steps of 1 cm (the schema's step), rounded outward so it still holds the model
  return { bytes, sha: sha(bytes), caja: [...lo.map((v) => Math.floor(v * 100 + 1e-6) / 100), ...hi.map((v) => Math.ceil(v * 100 - 1e-6) / 100)], tris };
}
const mate = (nombre, { rough = 0.85, metal = 0, base = [1, 1, 1, 1], emisivo, alfa } = {}) => ({
  name: nombre, pbrMetallicRoughness: { baseColorFactor: base, metallicFactor: metal, roughnessFactor: rough },
  ...(emisivo ? { emissiveFactor: emisivo } : {}), ...(alfa ? { alphaMode: "BLEND", doubleSided: true } : {}),
});

const modelos = []; // {id, nombre, glb, colision}
const piedra = hex("#C9C2B6"), marca = hex("#3A3A3A");

// ---------- west: movement course (one model, collision by its triangles) ----------
{
  const m = malla();
  const ANCHO = 1.6, PASO_X = 2.6;
  // stairs: 6 steps of tread 0.4 m, then a 1.6 m landing; they go up toward -z from z = -2
  [[0.10, "#E2A36B"], [0.18, "#D98A4E"], [0.25, "#C8703A"], [0.35, "#A9552A"]].forEach(([alto, c], i) => {
    const x0 = -8 - i * PASO_X, x1 = x0 + ANCHO;
    for (let s = 0; s < 6; s++) m.caja(x0, 0, -2 - (s + 1) * 0.4, x1, (s + 1) * alto, -2 - s * 0.4, hex(c));
    m.caja(x0, 0, -2 - 6 * 0.4 - 1.6, x1, 6 * alto, -2 - 6 * 0.4, hex(c));
  });
  // ramps: rise 1.5 m at 15/25/35/45 degrees, then a 1.6 m landing
  [[15, "#7FA7D9"], [25, "#5B8BC9"], [35, "#3E6FB3"], [45, "#2A5394"]].forEach(([grados, c], i) => {
    const x0 = -8 - (4 + i) * PASO_X, x1 = x0 + ANCHO, h = 1.5, run = h / Math.tan((grados * Math.PI) / 180);
    m.rampa(x0, x1, -2, run, h, hex(c));
    m.caja(x0, 0, -2 - run - 1.6, x1, h, -2 - run, hex(c));
  });
  // ledges: 1.6 × 1.6 m blocks of 0.5 … 3 m, south of the stairs (z = 3 … 4.6)
  [[0.5, "#9BD39B"], [1.0, "#74C174"], [1.5, "#4FA94F"], [2.0, "#358E35"], [2.5, "#237323"], [3.0, "#145A14"]].forEach(([alto, c], i) => {
    const x0 = -8 - i * PASO_X;
    m.caja(x0, 0, 3, x0 + ANCHO, alto, 4.6, hex(c));
  });
  // gaps: pads 1 m high, 2 m long, with gaps of 1 … 5 m between them, running west along z = 8 … 9.6
  {
    let x = -8;
    m.caja(x - 2, 0, 8, x, 1, 9.6, hex("#E8B04A")); x -= 2;
    for (const hueco of [1, 2, 3, 4, 5]) { x -= hueco; m.caja(x - 2, 0, 8, x, 1, 9.6, hex("#E8B04A")); x -= 2; }
  }
  // low ceilings: a beam 0.3 m thick over a 1.6 m wide passage, clear height 1.4 / 1.7 / 2.0 / 2.3 m (z = 13 … 14.6)
  [1.4, 1.7, 2.0, 2.3].forEach((libre, i) => {
    const x0 = -8 - i * PASO_X;
    m.caja(x0 - 0.3, 0, 13, x0, libre + 0.3, 14.6, hex("#8E7CC3"));
    m.caja(x0 + ANCHO, 0, 13, x0 + ANCHO + 0.3, libre + 0.3, 14.6, hex("#8E7CC3"));
    m.caja(x0, libre, 13, x0 + ANCHO, libre + 0.3, 14.6, hex("#6A55A8"));
  });
  modelos.push({ id: "pista", nombre: "Movement course: stairs, ramps, ledges, gaps, ceilings", glb: glb("pista", [{ nombre: "pista", malla: m, material: mate("pista") }]), colision: "malla" });
}

// ---------- north-west: parkour circuit (one model, collision by its triangles) ----------
// Jump 1.5 m, double jump about 3 m, run 6 m/s: every gap and step below is within reach, the later ones only just.
{
  const m = malla();
  const paso = ["#2EC4B6", "#3BB2C8", "#4A9FD9", "#5B8BE6", "#7377EE", "#8C64EC", "#A652E2", "#BF43CF", "#D437B4", "#E33194"];
  const color = (i) => hex(paso[Math.min(paso.length - 1, i)]);
  const Z = -16; // leg 1 runs west along z = -16
  let x = -4, nivel = 0;
  m.caja(x - 2, 0, Z - 1, x, 0.4, Z + 1, color(0)); x -= 2; // start pad
  [[0.8, 1.5], [1.2, 1.5], [1.6, 2], [2.0, 2], [2.4, 2.5]].forEach(([alto, hueco]) => { x -= hueco; m.caja(x - 1, 0, Z - 0.5, x, alto, Z + 0.5, color(++nivel)); x -= 1; });
  m.caja(x - 6, 0, Z - 0.2, x, 2.4, Z + 0.2, color(++nivel)); x -= 6;      // beam, 0.4 m wide
  x -= 3; m.caja(x - 2, 0, Z - 1, x, 2.4, Z + 1, color(++nivel)); x -= 2;   // a 3 m gap at a run
  // leg 2 runs north (-z) from the corner
  const X = x + 1; let z = Z - 1;
  m.caja(X - 1, 0, z - 2.5, X + 1, 4.6, z - 0.5, color(++nivel)); z -= 2.5;  // a 2.2 m wall: double jump
  [[0.6, 1.8], [-0.6, 1.8], [0.6, 1.8], [-0.6, 1.8]].forEach(([dx, hueco]) => { z -= hueco; m.caja(X + dx - 0.4, 0, z - 0.8, X + dx + 0.4, 4.6, z, color(nivel)); z -= 0.8; });
  z -= 5; m.caja(X - 1.5, 0, z - 3, X + 1.5, 4.6, z, color(++nivel)); z -= 3; // a 5 m gap: run and double jump
  // leg 3: stairs back down, east along the far edge (rise 0.4, tread 0.6), then the ground leads back to the start
  const zc = z + 1.5;
  for (let s = 0; s < 11; s++) { const x0 = X + 1.5 + s * 0.6; m.caja(x0, 0, zc - 1, x0 + 0.6, 4.6 - (s + 1) * 0.4, zc + 1, color(nivel)); }
  modelos.push({ id: "parkour", nombre: "Parkour circuit: jump, beam, double jump, gaps", glb: glb("parkour", [{ nombre: "parkour", malla: m, material: mate("parkour") }]), colision: "malla" });
}

// ---------- north: colour wall (24 patches) + grey ramp (11 steps) ----------
{
  const m = malla();
  const Z = -12, X0 = 2;
  m.caja(X0 - 0.2, 0, Z - 0.3, X0 + 6 * 1.0 + 0.2, 4.4, Z, marca); // the wall, dark so the patches read
  // a classic 24-patch chart (approximate sRGB values of the well-known colour checker)
  const carta = ["#735244", "#C29682", "#627A9D", "#576C43", "#8580B1", "#67BDAA",
                 "#D67E2C", "#505BA6", "#C15A63", "#5E3C6C", "#9DBC40", "#E0A32E",
                 "#383D96", "#469449", "#AF363C", "#E7C71F", "#BB5695", "#0885A1",
                 "#F3F3F2", "#C8C8C8", "#A0A0A0", "#7A7A79", "#555555", "#343434"];
  carta.forEach((c, i) => {
    const col = i % 6, fila = Math.floor(i / 6), x = X0 + col * 1.0 + 0.05, y = 4.2 - (fila + 1) * 0.75;
    m.quad([x, y, Z + 0.01], [x + 0.9, y, Z + 0.01], [x + 0.9, y + 0.65, Z + 0.01], [x, y + 0.65, Z + 0.01], [0, 0, 1], hex(c));
  });
  for (let k = 0; k <= 10; k++) { // grey ramp, 0 % … 100 % in sRGB steps of 10 %
    const g = Math.round((255 * k) / 10), w = 6 / 11, x = X0 + k * w;
    m.quad([x, 0.3, Z + 0.01], [x + w, 0.3, Z + 0.01], [x + w, 0.9, Z + 0.01], [x, 0.9, Z + 0.01], [0, 0, 1], rgb(g, g, g));
  }
  modelos.push({ id: "carta", nombre: "Colour wall: 24 patches and a grey ramp", glb: glb("carta", [{ nombre: "carta", malla: m, material: mate("carta", { rough: 0.9 }) }]), colision: "caja" });
}

// ---------- east: materials ----------
{
  const pedestales = malla();
  const plastico = [], metal = [];
  const X0 = 12, Z1 = -3, Z2 = 0;
  [0, 0.25, 0.5, 0.75, 1].forEach((rough, i) => {
    const x = X0 + i * 1.6;
    pedestales.caja(x - 0.4, 0, Z1 - 0.4, x + 0.4, 0.8, Z1 + 0.4, piedra);
    pedestales.caja(x - 0.4, 0, Z2 - 0.4, x + 0.4, 0.8, Z2 + 0.4, piedra);
    const p = malla(); p.esfera(x, 1.3, Z1, 0.5, [1, 1, 1]); plastico.push({ nombre: `plastic_rough_${rough}`, malla: p, material: mate(`plastic_rough_${rough}`, { rough, base: [...hex("#C8323C"), 1] }) });
    const q = malla(); q.esfera(x, 1.3, Z2, 0.5, [1, 1, 1]); metal.push({ nombre: `metal_rough_${rough}`, malla: q, material: mate(`metal_rough_${rough}`, { rough, metal: 1, base: [...hex("#E6C27A"), 1] }) });
  });
  const brillo = malla(); brillo.caja(X0 + 8 - 0.4, 0, Z1 - 0.4, X0 + 8 + 0.4, 0.8, Z1 + 0.4, [1, 1, 1]);
  const cristal = malla(); cristal.caja(X0 + 8 - 0.6, 0, Z2 - 0.03, X0 + 8 + 0.6, 2, Z2 + 0.03, [1, 1, 1]);
  modelos.push({ id: "materiales", nombre: "Materials: plastic and metal, mirror to matte", colision: "caja", glb: glb("materiales", [
    { nombre: "pedestales", malla: pedestales, material: mate("piedra") }, ...plastico, ...metal,
    { nombre: "brillo", malla: brillo, material: mate("brillo", { base: [...hex("#40E0FF"), 1], emisivo: hex("#40E0FF") }) },
    { nombre: "cristal", malla: cristal, material: mate("cristal", { rough: 0.05, base: [...hex("#BFE6FF"), 0.3], alfa: true }) },
  ]) });
}

// ---------- south: contrast floors ----------
{
  const m = malla();
  const tonos = ["#050505", "#333333", "#777777", "#BBBBBB", "#FAFAFA", "#B3262E", "#2E8B3A", "#2C4FB0", "#E8C11C", "#8C5A3C"];
  tonos.forEach((c, i) => { const x = 2 + (i % 5) * 2.2, z = 6 + Math.floor(i / 5) * 2.2; m.caja(x, 0, z, x + 2, 0.02, z + 2, hex(c)); });
  modelos.push({ id: "suelos", nombre: "Contrast floors: black to white and colours", glb: glb("suelos", [{ nombre: "suelos", malla: m, material: mate("suelos", { rough: 0.8 }) }]), colision: "ninguna" });
}

// ---------- far east: distance posts every 10 m ----------
{
  const m = malla();
  for (let d = 10; d <= 100; d += 10) {
    const c = d % 50 === 0 ? hex("#D0312D") : d % 20 === 0 ? hex("#FAFAFA") : hex("#1E1E1E");
    m.caja(d - 0.15, 0, -6.15, d + 0.15, 3, -5.85, c);
    m.caja(d - 0.4, 3, -6.4, d + 0.4, 3.2, -5.6, hex("#E8C11C"));
  }
  modelos.push({ id: "postes", nombre: "Distance posts every 10 m up to 100 m", glb: glb("postes", [{ nombre: "postes", malla: m, material: mate("postes") }]), colision: "ninguna" });
}

// ---------- layout: where each piece goes (x, z, turn) and the districts ----------
const DESPL = { pista: [-32, 0], parkour: [-32, 0], carta: [-15, -56], materiales: [-15, -56], suelos: [-15, -56], postes: [0, 24, 180] };
// each district: centre, what is on its sign, its colour, the pad under it (x0, z0, x1, z1), where the sign stands, which way it faces (turn, degrees),
// and the path that reaches it from the plaza. `dir` / `dist` are for the signpost of the plaza.
const SECCIONES = [
  { id: "mov", en: "MOVEMENT", es: "MOVIMIENTO", sub: "COURSE - PARKOUR - POSTS", dir: "W", dist: 50, color: "#E8892B", pad: [-68, -39, -35, 16], sign: [-33, 2, 90], path: [[-10, 0], [-33, 0]] },
  { id: "vis", en: "VIEW", es: "VISTA", sub: "COLOUR - MATERIALS - FLOORS", dir: "N", dist: 55, color: "#3B82E8", pad: [-16, -73, 16, -43], sign: [3, -41, 0], path: [[0, -10], [0, -41]] },
  { id: "pan", en: "SCREENS", es: "PANTALLAS", sub: "VIDEO - SEATS", dir: "E", dist: 55, color: "#9A5BD6", pad: [40, -12, 72, 12], sign: [38, -3, -90], path: [[10, 0], [49, 0]] },
  { id: "jue", en: "GAMES", es: "JUEGOS", sub: "DARTS - FISHING - FIGHT", dir: "S", dist: 60, color: "#3DAA5C", pad: [-30, 50, 30, 85], sign: [3, 48, 180], path: [[0, 10], [0, 53]] },
  { id: "cos", en: "THINGS+WIRES", es: "COSAS Y CABLES", sub: "LOCK - BOOK - WALKWAY", dir: "SW", dist: 85, color: "#DC4A72", pad: [-77, 49, -44, 84], sign: [-58, 46, 135], path: [[-17, 17], [-56.5, 27], [-56.5, 43]], encima: true },
  { id: "vue", en: "FLIGHT", es: "VUELO", sub: "JETPACK - OPEN SKY", dir: "NE", dist: 85, color: "#27B5C4", pad: [46, -74, 74, -46], sign: [50, -50, -45], path: [[7, -7], [47, -47]] },
];
const ZONAS_COLOCAR = [[-17, 69, -7, 79], [7, 69, 17, 79]]; // empty squares in GAMES, kept bare for the «place» feature
const POSTES_SIGN = [-5, 26, 180]; // sign at the start of the distance posts
const PLAZA = { r: 10, sign: [7, 13.5, 180] };

// ---------- CAM1: a path and a sign for every other place ----------
// A place that is not a whole district: where its path runs (`via`, from the plaza or from another path; none = it stands beside one),
// which side of the end its sign stands on (`lado`: +1 left of the way in, -1 right; or a fixed `sign` [x, z, turn]), and where the judge
// or the station is (`dest`, for the distance on the signposts). A branch (`rama`) is drawn a hair above the path it leaves.
const LUGARES = [
  { id: "pla", en: "PLATFORMS", es: "PLATAFORMAS", sub: "JUMP PADS - LAUNCH PADS", color: "#B5651D", via: [[9.5, -3.3], [32, -20.3]], lado: -1, dest: [36, -22] },
  { id: "asp", en: "LOOKS", es: "ASPECTOS", sub: "WARDROBE - DRESSING ZONES", color: "#A3C22E", via: [[31, -19], [36, -15.5], [52, -15.5]], lado: 1, dest: [54, -22], rama: true },
  { id: "mus", en: "MUSIC", es: "MUSICA", sub: "SPEAKER - MUSIC AND VOICE JUDGES", color: "#E0B020", via: [[-16, 1.5], [-17, 18]], sign: [-17.3, 21.3, 180], dest: [-22, 24] },
  { id: "car", en: "SIGNS", es: "CARTELES Y TEXTO", sub: "BACK OF SIGNS - TEXT SIZE - ROUND FIGURES", color: "#3B82E8", via: [[0, -33], [-11, -40]], lado: -1, dest: [-14, -43], rama: true },
  { id: "con", en: "CONSOLE", es: "CONSOLA", sub: "TYPE - LISTEN - RECORD", color: "#9A5BD6", sign: [25, 5, -90], dest: [28, 4] },
  { id: "gaf", en: "HEADSET", es: "GAFAS", sub: "VR MENU - WALKING - TURNING", color: "#9A5BD6", sign: [35, 10, -90], dest: [38, 7] },
  { id: "cue", en: "BODY", es: "CUERPO", sub: "POSTURES - GESTURES - SLIDING", color: "#E04848", sign: [-53.5, 27.5, 75], dest: [-54, 33] },
  { id: "efe", en: "EFFECTS", es: "EFECTOS", sub: "BLOWS - DUMMIES - BLASTS", color: "#3DAA5C", sign: [3.5, 54, 180], dest: [0, 57] },
  { id: "dar", en: "DARTS", es: "DARDOS", sub: "THE DARTBOARD", color: "#3DAA5C", via: [[-1, 50], [-16, 54]], lado: 1, dest: [-20, 58], rama: true },
  { id: "pes", en: "FISHING", es: "PESCA", sub: "THE POND", color: "#3DAA5C", via: [[1, 50], [16, 54]], lado: -1, dest: [20, 58], rama: true },
  // CAM2: the guardian stands on open ground inside the loop of the parkour circuit (not a template mistake: nothing else is within 20 m).
  // Its sign stands 12 m east of it, outside the 9 m it sees, facing the plaza; the red path ends at the sign, never at the creature.
  { id: "gua", en: "GUARDIAN", es: "GUARDIAN", sub: "STRIKES WITHIN 9 M - 8 S FALL", color: "#D0312D", via: [[-8, -4], [-37, -30]], sign: [-38, -30, 90], dest: [-50, -30] },
  { id: "edi", en: "EDITING", es: "EDICION", sub: "BUILD - SAVE - WINDOWS", color: "#3DAA5C", via: [[-9.5, 52.2], [-10, 61.5]], lado: -1, dest: [-12, 65], rama: true },
  // the dice tower (features/dados; entorno/dados.json of the demo data): a branch off the fishing path, mirror of the editing one
  { id: "dad", en: "DICE", es: "DADOS", sub: "THE DICE TOWER", color: "#3DAA5C", via: [[9.5, 52.3], [10, 61.5]], lado: 1, dest: [12, 64], rama: true, tarde: true },
  // door, button, counters, movers and a campfire (interacciones, contadores, movedores, elementos): a branch off the THINGS+WIRES path
  { id: "mec", en: "MECHANISMS", es: "MECANISMOS", sub: "DOOR - COUNTERS - MOVERS - FIRE", color: "#DC4A72", via: [[-55, 47], [-54, 68]], lado: 1, dest: [-52, 76], rama: true, tarde: true },
  // the director's staff, a voice table, an own space and a world event (baculos, burbujas, espacios, sucesos): a branch off the SCREENS path
  { id: "dir", en: "DIRECTING", es: "DIRECCION", sub: "STAFF - SPACE - EVENT - MIRROR", color: "#9A5BD6", via: [[30, 1.5], [38, 25]], lado: 1, dest: [41, 31], rama: true, tarde: true },
  // the resident AI's own corner: open ground, 36 m from the arrival spot and 30 m from the guardian, a branch off the guardian's path. Whoever runs a
  // resident here keeps its walk within 6 m of `dest` (test/rincon-residente-qa.test.ts): nobody waits for people where they appear.
  { id: "urs", en: "URSA CORNER", es: "RINCON DE URSA", sub: "THE RESIDENT AI - WALK UP AND TALK", color: "#EFA517", via: [[-18, -13], [-19.5, -21]], lado: 1, dest: [-20, -27], rama: true, tarde: true },
];
const EN_LLEGADA = ["urs"]; // places the overview sign of the arrival plaza names too, after the districts, with their distance
// the signposts round the plaza: one per way out, on the rim, facing the middle, listing what lies that way (`ang`: 0 = north, 90 = east;
// `lado` +1 puts the post to the right of the way out; `r` how far from the middle)
const MOJONES = [
  { ang: 270, lado: 1, r: 12.5, en: "WEST", es: "OESTE", nombre: "Signpost west: movement, music, body, things, mechanisms", filas: [["mov", ""], ["gua", ""], ["urs", ""], ["mus", ""], ["cue", ""], ["cos", ""], ["mec", ""]], pie: "FORK SOUTH AT 16 M FOR MUSIC, BODY, THINGS" },
  { ang: 0, lado: 1, r: 12.5, en: "NORTH", es: "NORTE", nombre: "Signpost north: view", filas: [["vis", ""], ["car", ""]], pie: "SIGNS BRANCHES OFF THE VIEW PATH AT 33 M" },
  { ang: 45, lado: -1, r: 18, en: "NORTH-EAST", es: "NORESTE", nombre: "Signpost north-east: flight, platforms, looks", filas: [["vue", ""], ["pla", ""], ["asp", ""]], pie: "LOOKS BRANCHES OFF THE PLATFORMS PATH" },
  { ang: 90, lado: 1, r: 14, en: "EAST", es: "ESTE", nombre: "Signpost east: screens, directing", filas: [["pan", ""], ["con", ""], ["gaf", ""], ["dir", ""]], pie: "FOLLOW THE COLOUR ON THE GROUND" },
  { ang: 180, lado: 1, r: 12.5, en: "SOUTH", es: "SUR", nombre: "Signpost south: games, darts, fishing, dice, effects", filas: [["jue", ""], ["dar", ""], ["pes", ""], ["dad", ""], ["efe", ""], ["edi", ""]], pie: "DARTS AND FISHING BRANCH OFF AT THE END, DICE OFF FISHING" },
];
const lugarDe = (id) => { const s = SECCIONES.find((x) => x.id === id) ?? LUGARES.find((x) => x.id === id); if (!s) throw new Error(`place ${id} missing`); return s; };
const destinoDe = (s) => s.dest ?? s.path?.[s.path.length - 1];
function signDeLugar(l) { // [x, z, turn] of a place's sign: beside the end of its path, turned back along the way it was reached
  if (l.sign) return l.sign;
  const [a, b] = l.via.slice(-2), L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
  return [+(b[0] - dz * l.lado * 3.2).toFixed(1), +(b[1] + dx * l.lado * 3.2).toFixed(1), +((Math.atan2(-dx, -dz) * 180) / Math.PI).toFixed(1)];
}

// ---------- signs: PNG pictures drawn here with a 5x7 pixel font (no dependency), placed as «imagen» things ----------
const FUENTE = {
  A: "01110,10001,10001,11111,10001,10001,10001", B: "11110,10001,10001,11110,10001,10001,11110", C: "01110,10001,10000,10000,10000,10001,01110",
  D: "11110,10001,10001,10001,10001,10001,11110", E: "11111,10000,10000,11110,10000,10000,11111", F: "11111,10000,10000,11110,10000,10000,10000",
  G: "01110,10001,10000,10111,10001,10001,01111", H: "10001,10001,10001,11111,10001,10001,10001", I: "01110,00100,00100,00100,00100,00100,01110",
  J: "00111,00010,00010,00010,00010,10010,01100", K: "10001,10010,10100,11000,10100,10010,10001", L: "10000,10000,10000,10000,10000,10000,11111",
  M: "10001,11011,10101,10101,10001,10001,10001", N: "10001,11001,10101,10011,10001,10001,10001", O: "01110,10001,10001,10001,10001,10001,01110",
  P: "11110,10001,10001,11110,10000,10000,10000", Q: "01110,10001,10001,10001,10101,10010,01101", R: "11110,10001,10001,11110,10100,10010,10001",
  S: "01111,10000,10000,01110,00001,00001,11110", T: "11111,00100,00100,00100,00100,00100,00100", U: "10001,10001,10001,10001,10001,10001,01110",
  V: "10001,10001,10001,10001,10001,01010,00100", W: "10001,10001,10001,10101,10101,11011,10001", X: "10001,10001,01010,00100,01010,10001,10001",
  Y: "10001,10001,01010,00100,00100,00100,00100", Z: "11111,00001,00010,00100,01000,10000,11111",
  0: "01110,10001,10011,10101,11001,10001,01110", 1: "00100,01100,00100,00100,00100,00100,01110", 2: "01110,10001,00001,00010,00100,01000,11111",
  3: "11110,00001,00001,01110,00001,00001,11110", 4: "00010,00110,01010,10010,11111,00010,00010", 5: "11111,10000,11110,00001,00001,10001,01110",
  6: "00110,01000,10000,11110,10001,10001,01110", 7: "11111,00001,00010,00100,01000,01000,01000", 8: "01110,10001,10001,01110,10001,10001,01110",
  9: "01110,10001,10001,01111,00001,00010,01100",
  "-": "00000,00000,00000,11111,00000,00000,00000", "+": "00000,00100,00100,11111,00100,00100,00000", "/": "00001,00001,00010,00100,01000,10000,10000",
  "<": "00010,00100,01000,10000,01000,00100,00010", ">": "01000,00100,00010,00001,00010,00100,01000", ".": "00000,00000,00000,00000,00000,01100,01100",
  ":": "00000,01100,01100,00000,01100,01100,00000", " ": "00000,00000,00000,00000,00000,00000,00000",
};
const crcTabla = (() => { const T = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T.push(c >>> 0); } return T; })();
const crc32 = (b) => { let c = 0xffffffff; for (const v of b) c = crcTabla[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function pngRGB(w, h, pix) { // pix: Uint8Array w*h*3
  const chunk = (tipo, datos) => { const len = Buffer.alloc(4), crc = Buffer.alloc(4), cuerpo = Buffer.concat([Buffer.from(tipo, "latin1"), datos]); len.writeUInt32BE(datos.length); crc.writeUInt32BE(crc32(cuerpo)); return Buffer.concat([len, cuerpo, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const filas = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { filas[y * (w * 3 + 1)] = 0; Buffer.from(pix.buffer, pix.byteOffset + y * w * 3, w * 3).copy(filas, y * (w * 3 + 1) + 1); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(filas, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
const rgb8 = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/** A sign picture: lines = [{ texto, escala, color, x? }] on a plain background, a coloured band on the left. */
function letrero(w, h, fondo, banda, lineas) {
  const pix = new Uint8Array(w * h * 3), F = rgb8(fondo), B = rgb8(banda);
  const pon = (x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < h) { const i = (y * w + x) * 3; pix[i] = c[0]; pix[i + 1] = c[1]; pix[i + 2] = c[2]; } };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pon(x, y, x < h * 0.14 || y < h * 0.06 || y >= h * 0.94 ? B : F);
  for (const l of lineas) {
    const e = l.escala, c = rgb8(l.color), ancho = [...l.texto].length * 6 * e - e;
    let x0 = l.x ?? Math.round((w - ancho + h * 0.14) / 2);
    if (l.cuadro) for (let dy = -6; dy < 7 * e + 6; dy++) for (let dx = 0; dx < 7 * e; dx++) pon(x0 - 75 + dx, l.y + dy, rgb8(l.cuadro));
    for (const ch of l.texto) {
      const g = (FUENTE[ch] ?? FUENTE[" "]).split(",");
      for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r][q] === "1") for (let dy = 0; dy < e; dy++) for (let dx = 0; dx < e; dx++) pon(x0 + q * e + dx, l.y + r * e + dy, c);
      x0 += 6 * e;
    }
  }
  const bytes = pngRGB(w, h, pix);
  return { bytes, sha: sha(bytes), w, h };
}
const letreros = []; // {png, nombre, x, y, z, ry, alto}
const imagenes = new Map(); // sha -> png
const ponLetrero = (nombre, png, x, z, ry, alto, tarde = false) => { imagenes.set(png.sha, png); letreros.push({ png, nombre, x, y: 1.6 + alto / 2, z, ry, alto, tarde }); };
for (const s of SECCIONES) {
  const png = letrero(512, 160, "#F7F4EC", s.color, [{ texto: s.en, escala: 6, color: "#1B1B1B", y: 24 }, { texto: s.es, escala: 4, color: s.color, y: 84 }, { texto: s.sub, escala: 2, color: "#444444", y: 126 }]);
  ponLetrero(`Sign: ${s.en.replace("+", " and ").toLowerCase()}`, png, s.sign[0], s.sign[1], s.sign[2], 2);
}
ponLetrero("Sign: distance posts", letrero(512, 160, "#F7F4EC", "#E8892B", [{ texto: "DISTANCE POSTS", escala: 4, color: "#1B1B1B", y: 24 }, { texto: "POSTES DE DISTANCIA", escala: 3, color: "#E8892B", y: 74 }, { texto: "EVERY 10 M UP TO 100 M", escala: 2, color: "#444444", y: 116 }]), POSTES_SIGN[0], POSTES_SIGN[1], POSTES_SIGN[2], 2);
ponLetrero("Sign: place zone", letrero(512, 160, "#FFF6D6", "#F2C230", [{ texto: "PLACE ZONE", escala: 6, color: "#1B1B1B", y: 24 }, { texto: "ZONA PARA COLOCAR", escala: 4, color: "#8A6A00", y: 84 }, { texto: "KEPT EMPTY ON PURPOSE", escala: 2, color: "#444444", y: 126 }]), 0, 66, 180, 2);
for (const l of LUGARES) { // a sign for every other place, at its entry
  const png = letrero(512, 160, "#F7F4EC", l.color, [{ texto: l.en, escala: 6, color: "#1B1B1B", y: 24 }, { texto: l.es, escala: 4, color: l.color, y: 84 }, { texto: l.sub, escala: 2, color: "#444444", y: 126 }]);
  const [x, z, ry] = signDeLugar(l);
  ponLetrero(`Sign: ${l.en.toLowerCase()}`, png, x, z, ry, 2, Boolean(l.tarde)); // a place added later (`tarde`) gets its sign written last: no existing id moves
}
for (const m of MOJONES) { // the signposts round the plaza: what lies that way, how far, in which colour
  const W = 800, H = 118 + m.filas.length * 44 + 44, lineas = [{ texto: m.en, escala: 5, color: "#1B1B1B", y: 20 }, { texto: m.es, escala: 3, color: "#444444", y: 64 }];
  m.filas.forEach(([id], i) => {
    const s = lugarDe(id), d = destinoDe(s), m5 = Math.round(Math.hypot(d[0], d[1]) / 5) * 5;
    lineas.push({ texto: `${s.en} / ${s.es} ${m5} M`, escala: 3, color: "#1B1B1B", y: 108 + i * 44, x: 110, cuadro: s.color });
  });
  lineas.push({ texto: m.pie, escala: 2, color: "#444444", y: H - 32 });
  const a = (m.ang * Math.PI) / 180, w = 3.2 * W / H, lat = w / 2 + 2.2;
  const x = +(Math.sin(a) * m.r + Math.cos(a) * lat * m.lado).toFixed(1), z = +(-Math.cos(a) * m.r + Math.sin(a) * lat * m.lado).toFixed(1);
  ponLetrero(m.nombre, letrero(W, H, "#F7F4EC", "#5C5C5C", lineas), x, z, -m.ang, 3.2);
}
{ // the overview of the arrival plaza: every district, its direction and its colour
  const W = 1024, H = 640, lineas = [{ texto: "QA RANGE - CAMPO DE PRUEBAS", escala: 5, color: "#1B1B1B", y: 30 }, { texto: "YOU ARE HERE - ESTAS AQUI", escala: 3, color: "#444444", y: 84 }];
  SECCIONES.forEach((s, i) => lineas.push({ texto: `${s.dir.padEnd(3, " ")}${s.en} / ${s.es}`, escala: 4, color: "#1B1B1B", y: 140 + i * 66, x: 110, cuadro: s.color }));
  EN_LLEGADA.forEach((id, i) => { const l = lugarDe(id), [x, z] = destinoDe(l), m5 = Math.round(Math.hypot(x, z) / 5) * 5, dir = `${z < -5 ? "N" : z > 5 ? "S" : ""}${x < -5 ? "W" : x > 5 ? "E" : ""}`;
    lineas.push({ texto: `${dir.padEnd(3, " ")}${l.en} / ${l.es} ${m5} M`, escala: 4, color: "#1B1B1B", y: 140 + (SECCIONES.length + i) * 66, x: 110, cuadro: l.color }); });
  const png = letrero(W, H, "#F7F4EC", "#5C5C5C", lineas);
  ponLetrero("Signpost: all districts", png, PLAZA.sign[0], PLAZA.sign[1], PLAZA.sign[2], 3.4);
}

// ---------- marks on the ground: the plaza, a pad under each district, the paths, the ruler line and the «place» squares ----------
// One model of flat coloured pieces a few cm high (no collision); signs stand on thin poles that are part of it.
function marcas() {
  const m = malla(), base = rgb8("#B9B1A3");
  const mezcla = (c, k) => { const q = rgb8(c); return rgb(...q.map((v, i) => Math.round(base[i] * (1 - k) + v * k))); };
  const plano = (x0, z0, x1, z1, y, c) => m.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], c);
  const franja = (a, b, ancho, y, c) => { // a flat strip from a to b
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = (-dz / L) * (ancho / 2), nz = (dx / L) * (ancho / 2);
    const p = [[a[0] + nx, a[1] + nz], [a[0] - nx, a[1] - nz], [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz]];
    const cruz = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]); // want the face to look up
    const q = cruz > 0 ? [p[0], p[3], p[2], p[1]] : p;
    m.quad([q[0][0], y, q[0][1]], [q[1][0], y, q[1][1]], [q[2][0], y, q[2][1]], [q[3][0], y, q[3][1]], [0, 1, 0], c);
  };
  for (const s of SECCIONES) plano(s.pad[0], s.pad[1], s.pad[2], s.pad[3], 0.01, mezcla(s.color, 0.3));
  { // the plaza: a 24-sided disc and a ring
    const N = 24, c = rgb8("#E6E0D2"), cc = rgb(...c), R = PLAZA.r;
    for (let i = 0; i < N; i++) { const a0 = (2 * Math.PI * i) / N, a1 = (2 * Math.PI * (i + 1)) / N; m.tri([0, 0.03, 0], [R * Math.cos(a0), 0.03, -R * Math.sin(a0)], [R * Math.cos(a1), 0.03, -R * Math.sin(a1)], [0, 1, 0], cc); }
    for (let i = 0; i < N; i++) { const a0 = (2 * Math.PI * i) / N, a1 = (2 * Math.PI * (i + 1)) / N, r0 = R - 0.5, r1 = R; // ring, outer then inner
      const P = (r, a) => [r * Math.cos(a), 0.035, -r * Math.sin(a)];
      m.quad(P(r0, a0), P(r1, a0), P(r1, a1), P(r0, a1), [0, 1, 0], rgb(90, 90, 90)); }
  }
  const ruta = (via, c, y) => { // a path of straight strips; a square fills each elbow
    for (let i = 0; i + 1 < via.length; i++) franja(via[i], via[i + 1], 3, y, c);
    for (let i = 1; i + 1 < via.length; i++) plano(via[i][0] - 1.5, via[i][1] - 1.5, via[i][0] + 1.5, via[i][1] + 1.5, y, c);
  };
  for (const s of SECCIONES) { const c = rgb(...rgb8(s.color)), y = s.encima ? 0.043 : 0.04; ruta(s.path, c, y); for (const r of s.ramas ?? []) ruta(r, c, y); }
  for (const l of LUGARES) if (l.via) ruta(l.via, rgb(...rgb8(l.color)), l.rama ? 0.043 : 0.04);
  franja([0, 30], [-100, 30], 1, 0.045, rgb(...rgb8("#E8892B"))); // the ruler line; the games path passes under it
  for (const [x0, z0, x1, z1] of ZONAS_COLOCAR) { const A = 0.4, y = 0.05, c = rgb(...rgb8("#F2C230")); // a yellow frame: 4 bars
    plano(x0, z0, x1, z0 + A, y, c); plano(x0, z1 - A, x1, z1, y, c); plano(x0, z0, x0 + A, z1, y, c); plano(x1 - A, z0, x1, z1, y, c); }
  for (const l of letreros) m.caja(l.x - 0.1, 0, l.z - 0.1, l.x + 0.1, l.y - l.alto / 2, l.z + 0.1, rgb(70, 70, 70)); // poles
  return m;
}
modelos.push({ id: "marcas", nombre: "Ground marks: plaza, pads, paths, place zones", glb: glb("marcas", [{ nombre: "marcas", malla: marcas(), material: mate("marcas", { rough: 0.95 }) }]), colision: "ninguna" });

// ---------- the house library pieces placed too: round figures on the contrast floors, lanterns by the materials ----------
const biblioteca = JSON.parse(readFileSync(join(motor, "features/objetos/biblioteca.json"), "utf8")).modelos;
const casa = (id) => { const m = biblioteca.find((b) => b.id === id); if (!m) throw new Error(`library piece ${id} missing`); return m.modelo; };
// The round figures: every body's lowest point is 0.2353 m under its origin (measured from the .glb) and the contrast floors are 0.02 m thick, so ALL of them
// stand at the same height, y = 0.2353 + 0.02 (live QA 2026-12-10: «todos a esa altura»; at y = 0 they stood half sunk in the floor), turned to the plaza (ry 0 = the
// face looks +z, south, where people come from; at 180 they showed their back). The rich ones carry no mouth in their body file: `boca` adds the shared smile piece
// («<name> boca», the same pose, written at the end of the list so no existing id moves). The black-and-white one has its smile inside its body.
const FIGURA_Y = 0.255;
const sueltos = [
  { modelo: casa("bolita-bn"), nombre: "Round figure, black and white, on black", x: -12, y: FIGURA_Y, ry: 0, z: -49 },
  { modelo: casa("bolita-rica-ambar"), nombre: "Round figure, amber, on white", x: -3.2, y: FIGURA_Y, ry: 0, z: -49, boca: true },
  { modelo: casa("bolita-rica-turquesa"), nombre: "Round figure, turquoise, on mid grey", x: -7.6, y: FIGURA_Y, ry: 0, z: -49, boca: true },
  { modelo: casa("bolita-rica-coral"), nombre: "Round figure, coral, on red", x: -12, y: FIGURA_Y, ry: 0, z: -46.8, boca: true },
  { modelo: casa("bolita-rica-verde"), nombre: "Round figure, green, on green", x: -9.8, y: FIGURA_Y, ry: 0, z: -46.8, boca: true },
  { modelo: casa("bolita-rica-mayor"), nombre: "Big round figure on blue", x: -7.6, y: FIGURA_Y, ry: 0, z: -46.8, boca: true },
  { modelo: casa("farolillo"), nombre: "Lantern 1", x: -72, z: 58, escala: 4 },
  { modelo: casa("farolillo"), nombre: "Lantern 2", x: -68.8, z: 58, escala: 4 },
  { modelo: casa("farolillo"), nombre: "Lantern 3", x: -65.6, z: 58, escala: 4 },
];

// ---------- things to pick up: written as files only (the server draws them where entorno/interacciones.json puts them) ----------
// Each one is a unit shape centred on its origin (what features/cogibles draws: centre half its size above the floor), in its own
// colour so a person tells them apart in a hand. `escala` in the list below is the size in metres. West of the spawn, clear of
// the movement course (which starts at x = -8): the spawn at (0, 2) is 4 m or more from every one.
const piezas = [];
{
  const unidad = (cuerpo, nombre, material) => { const m = malla(); cuerpo(m); return { id: nombre, glb: glb(nombre, [{ nombre, malla: m, material }]) }; };
  piezas.push(unidad((m) => m.caja(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [1, 1, 1]), "cubo-rojo", mate("cubo-rojo", { rough: 0.6, base: [...hex("#C8323C"), 1] })));
  piezas.push(unidad((m) => m.esfera(0, 0, 0, 0.5, [1, 1, 1]), "esfera-azul", mate("esfera-azul", { rough: 0.3, base: [...hex("#2C4FB0"), 1] })));
  piezas.push(unidad((m) => m.caja(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [1, 1, 1]), "cubo-dorado", mate("cubo-dorado", { rough: 0.4, metal: 0.2, base: [...hex("#E6C27A"), 1], emisivo: hex("#6B5524") })));
  piezas.push(unidad((m) => m.esfera(0, 0, 0, 0.5, [1, 1, 1]), "esfera-verde", mate("esfera-verde", { rough: 0.5, base: [...hex("#2E8B3A"), 1], emisivo: hex("#2E8B3A") })));
  piezas.push(unidad((m) => m.caja(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [1, 1, 1]), "caja-grande", mate("caja-grande", { rough: 0.8, base: [...hex("#8A5A33"), 1] }))); // COG1: a two-hand thing
}
const cosas = [
  { id: "cubo-rojo", nombre: "Red cube", x: -4.5, z: -1, modelo: piezas[0].glb.sha, escala: 0.4 },
  { id: "esfera-azul", nombre: "Blue ball", x: -4.5, z: 1.5, modelo: piezas[1].glb.sha, escala: 0.45 },
  { id: "cubo-dorado", nombre: "Gold cube", x: -4.5, z: 4, modelo: piezas[2].glb.sha, escala: 0.3 },
  { id: "esfera-verde", nombre: "Green ball", x: -4.5, z: 6.5, modelo: piezas[3].glb.sha, escala: 0.35 },
  { id: "bloque", nombre: "House block", x: -4.5, z: 9, escala: 0.5 }, // no model: the house block (features/cogibles MODELO_CAJA)
  { id: "caja-grande", nombre: "Big crate", x: -4.5, z: 11.5, modelo: piezas[4].glb.sha, escala: 0.9, manos: 2 }, // COG1: needs both hands
];

// ---------- the template folder ----------
const blank = join(motor, "plantillas/blank-world");
rmSync(join(destino, "datos"), { recursive: true, force: true }); // only what this run makes: an old model never lingers
cpSync(join(blank, "entorno"), join(destino, "entorno"), { recursive: true });
for (const f of ["LICENSE.md"]) cpSync(join(blank, "aventura", f), join(destino, "aventura", f));
mkdirSync(join(destino, "datos/activos"), { recursive: true });
mkdirSync(join(destino, "aventura/idiomas"), { recursive: true });
for (const p of piezas) writeFileSync(join(destino, "datos/activos", `${p.glb.sha}.glb`), p.glb.bytes);
writeFileSync(join(destino, "entorno/interacciones.json"), JSON.stringify({
  schema: "numinia-engine/interacciones@1",
  manos: 2, // COG1: two hands for the things below (a world without this key keeps one thing per person)
  cosas,
  // the MECHANISMS place (THINGS+WIRES district, a branch off its path): a door the server opens and a button that opens it from afar
  puertas: [{ id: "qa-puerta", nombre: "Test door", x: -52, y: 0, z: 72, ry: 0, ancho: 1.2, alto: 2.2, radio: 2.5, cierraEn: 8 }],
  botones: [{ id: "qa-boton", nombre: "Door button", x: -56, y: 1, z: 72, radio: 2, puerta: "qa-puerta" }],
  notas: "Six things to pick up, in a column 4.5 m west of the entry point: E once (keyboard), the action button (phone), the grip or the trigger (headset) or the agent verb `coger`; Q, the Bag's Drop button or /soltar puts it down. Two hands: two small things, one in each, or the big crate with both; taking one more lets go of the oldest. The server decides who holds what. In the MECHANISMS place (south-west, about 90 m): a test door that closes by itself after 8 s and a button 4 m west of it that opens it from afar.",
}, null, 2) + "\n");

const ficha = {
  formato: "ficha@1", nombre: "QA Range", version: "1.0.0", creador: "Numen Games", dueno: "pending",
  descripcion: "A test range to check how the engine looks and moves on every device: a movement course, a parkour circuit, a colour wall, materials, contrast floors, distance posts, video screens, games and wiring pieces, laid out as signposted districts around one arrival plaza. Change the hour of the day to see it at night.",
  notas: "Template qa-range of the engine (MOTOR_PLANTILLA=qa-range), written by tools/plantilla-qa-range.mjs (own work, CC0). Nothing here is a game: it is a ruler.",
};
{ // CAM2: every district and place by name on the minimap and the big map (zone labels), from the same tables as the signs
  const punto = (s, x, z) => ({ nombre: { en: s.en.replace("+", " and "), es: s.es }, tipo: "zona", x: Math.round(x), z: Math.round(z), detalle: s.sub.slice(0, 140) }); // MAP2: the name in both languages
  ficha.mapa = { puntos: [
    ...SECCIONES.map((s) => punto(s, (s.pad[0] + s.pad[2]) / 2, (s.pad[1] + s.pad[3]) / 2)),
    ...LUGARES.map((l) => { const d = destinoDe(l); return punto(l, d[0], d[1]); }),
  ] };
}
writeFileSync(join(destino, "aventura/ficha.json"), JSON.stringify(ficha, null, 2) + "\n");
writeFileSync(join(destino, "aventura/idiomas/es.ficha.json"), JSON.stringify({ ...ficha, nombre: "Campo de pruebas", descripcion: "Un campo para comprobar cómo se ve y cómo se mueve el motor en cada aparato: pista de movimiento, circuito de parkour, pared de colores, materiales, suelos de contraste, postes de distancia, pantallas de vídeo, juegos y piezas de cables, repartidos en distritos con letrero alrededor de una plaza de llegada. Cambia la hora del día para verlo de noche.", notas: "Plantilla qa-range del motor (MOTOR_PLANTILLA=qa-range), escrita por tools/plantilla-qa-range.mjs (obra propia, CC0). Aquí nada es un juego: es una regla de medir." }, null, 2) + "\n");

const entorno = JSON.parse(readFileSync(join(destino, "entorno/entorno.json"), "utf8"));
entorno.hitos = false; entorno.rejilla = true;
entorno.aparicion = { x: 0, z: 2, radio: 1, giro: 0 };
entorno.vuelo = "todos"; // everybody may fly here (/volar, /aterrizar: features/vuelo), so the avatar's floating clip can be seen without the jetpack (the pack keeps its own pose)
entorno.notas = "QA Range: the clear day and plain ground of the blank world, with the 1 m grid on so distances read. People appear on the arrival plaza (the signpost lists the districts); a coloured path leads to each one: movement to the west, view to the north, screens to the east, games to the south, things and wires to the south-west, flight to the north-east. Everybody may fly here: /volar lifts you off the ground and /aterrizar brings you back (the jetpack in the north-east is the other way up).";
entorno.luz.ambienteSinHdr = 0.9; // headset and phone are drawn without HDR light: their fill, apart from the computer's
writeFileSync(join(destino, "entorno/entorno.json"), JSON.stringify(entorno, null, 2) + "\n");

// north-east: the training yard — two dummies that only receive (features/lucha bestiario `entrenamiento`), between the colour wall and the distance posts
writeFileSync(join(destino, "entorno/lucha.json"), JSON.stringify({
  schema: "numinia-engine/lucha@1",
  criaturas: [
    { id: "muneco-1", especie: "muneco-entrenamiento", x: -2, y: 0, z: 62 },
    { id: "muneco-2", especie: "muneco-armadura", x: 1.5, y: 0, z: 62 },
    { id: "guardian-1", especie: "guardian-crisalida", x: -50, y: 0, z: -30 }, // the «downed» station: the only creature that strikes (sees 9 m, leashed to 10 m), 35 m from anything else
  ],
  notas: "Training yard in the GAMES district (south of the arrival plaza): two dummies that only receive (one bare, one with 40 % armour). They never strike back and count the damage of every blow and ability. One guardian stands alone 58 m west-north-west of the arrival spot (-50, -30), clear of every other station: it strikes whoever comes within 9 m and never follows past 10 m, so the downed state can be tried on purpose (derribado.json).",
}, null, 2) + "\n");

// the downed state (features/derribado): a short fall (8 s, nothing is lost) that brings the person back to the arrival spot; only the guardian above can cause it here
writeFileSync(join(destino, "entorno/derribado.json"), JSON.stringify({
  schema: "numinia-engine/derribado@1",
  activa: true,
  reaparicion: { x: 0, y: 0, z: 2 },
  muerteSegura: true,
  tiempoS: 8,
  notas: "QA Range: falling is a third life state. The only creature that strikes is the guardian at (-50, -30); a fall lasts 8 s, loses nothing and ends on the arrival spot (or when a companion lifts you). Without this file the piece is off.",
}, null, 2) + "\n");

// north-east: one jetpack backpack on a plinth, alone in the FLIGHT district (features/jetpack; the QA checklist's `jetpack` test sends testers here)
writeFileSync(join(destino, "entorno/jetpacks.json"), JSON.stringify({
  schema: "numinia-engine/jetpacks@1",
  activa: true,
  sitios: [{ id: "m1", x: 60, y: 0, z: -60, etiqueta: "Jetpack backpack" }],
  notas: "QA Range: one jetpack backpack on a plinth in the FLIGHT district (north-east, about 85 m from where people appear, open sky all round). Put it on with E, fly with Space / Ctrl (no fuel), take it off to land. Without this file the engine has no backpacks.",
}, null, 2) + "\n");

// south, GAMES district: one dartboard and one fishing pond with a wide gap between them (and the two dummies, and two empty squares)
writeFileSync(join(destino, "entorno/dardos.json"), JSON.stringify({
  schema: "numinia-engine/dardos@1",
  sitios: [{ id: "diana", nombre: "Dartboard", x: -20, y: 0, z: 58, radio: 3, remoto: true }],
  notas: "QA Range: one dartboard in the GAMES district, facing the plaza (north).",
}, null, 2) + "\n");
writeFileSync(join(destino, "entorno/canasta.json"), JSON.stringify({
  schema: "numinia-engine/canasta@1",
  sitios: [{ id: "aro", nombre: "Arcade Hoop", x: 0, z: 58, y: 0, radio: 4.5, remoto: true }],
  notas: "QA Range: one basketball arcade hoop in the GAMES district, between darts (x=-20) and fishing (x=20). `remoto: true` lets you play from afar (AR table, flat screen).",
}, null, 2) + "\n");
writeFileSync(join(destino, "entorno/pesca.json"), JSON.stringify({
  schema: "numinia-engine/pesca@1",
  sitios: [{ id: "estanque", nombre: "Pond", x: 20, y: 0, z: 58, radio: 4 }],
  ar: true, // PES2: fishing on your real floor in AR (off in every other world)
  notas: "QA Range: one fishing pond in the GAMES district, 40 m from the dartboard.",
}, null, 2) + "\n");

// ELE1: the chooser «Choose your avatar before entering» is ON in this world (off by default everywhere else; funciones.json «elegir-avatar»)
writeFileSync(join(destino, "entorno/funciones.json"), JSON.stringify({ schema: "numinia-engine/funciones@1", "elegir-avatar": true }, null, 2) + "\n");

// the MECHANISMS place (south-west, THINGS+WIRES district, around (-52, 76)): a countdown and a score everyone sees the same
// (features/contadores), a platform that rides up and down by itself and a panel that slides when used (features/movedores),
// and a campfire (features/elementos). The door and its button are in interacciones.json above.
writeFileSync(join(destino, "entorno/contadores.json"), JSON.stringify({
  schema: "numinia-engine/contadores@1",
  contadores: [
    { id: "qa-cuenta", nombre: "Countdown", tipo: "cuenta_atras", segundos: 60, x: -48, z: 74, donde: "ambos", manda: "todos", radio: 4 },
    { id: "qa-marcador", nombre: "Score", tipo: "contador", inicio: 0, tope: 5, x: -48, z: 79, donde: "ambos", manda: "todos", radio: 4 },
  ],
  notas: "QA Range, MECHANISMS place: a 60 s countdown and a score that stops at 5. Whoever stands within 4 m starts, stops, adds and resets them (E, the panel buttons or /contador); everybody near sees the same value.",
}, null, 2) + "\n");
writeFileSync(join(destino, "entorno/movedores.json"), JSON.stringify({
  schema: "numinia-engine/movedores@1",
  movedores: [
    { id: "qa-plataforma", nombre: "Moving platform", modelo: casa("bloque"), tipo: "vaiven", ax: -56, ay: 0, az: 80, bx: -56, by: 3, bz: 80, duracion: 4, espera: 2 },
    { id: "qa-panel", nombre: "Sliding panel", modelo: casa("bloque"), tipo: "interruptor", ax: -52, ay: 0, az: 83, bx: -50, by: 0, bz: 83, duracion: 2 },
  ],
  notas: "QA Range, MECHANISMS place: a block that rides 3 m up and down by itself (4 s, 2 s rest at each end) and a block that slides 2 m when someone near uses it and back on the next use. The server times both; the page only draws them.",
}, null, 2) + "\n");
writeFileSync(join(destino, "entorno/elementos.json"), JSON.stringify({
  schema: "numinia-engine/elementos@1",
  elementos: [{ tipo: "fuego", x: -46, z: 83, nombre: "QA campfire" }],
  notas: "QA Range, MECHANISMS place: one campfire with its light. Read once, while the zone has no elements saved; a builder may change or remove it live.",
}, null, 2) + "\n");

// the DIRECTING place (south-east, a branch off the SCREENS path, around (41, 31)): the director's staff on its pedestal
// (features/baculo), a voice table where only who sits inside hears each other (features/burbujas), an own space
// (features/espacios) and a world event that starts by itself and comes back (features/sucesos). All four are on here.
writeFileSync(join(destino, "entorno/baculos.json"), JSON.stringify({
  schema: "numinia-engine/baculos@1", activa: true, cantidad: 1, sitios: [{ x: 40, y: 0, z: 27 }],
}, null, 2) + "\n");
writeFileSync(join(destino, "entorno/burbujas.json"), JSON.stringify({
  schema: "numinia-engine/burbujas@1", activa: true,
  burbujas: [{ id: "qa-mesa", x: 47, y: 0, z: 28, radio: 3, modo: "aislada", etiqueta: "QA voice table" }],
}, null, 2) + "\n");
writeFileSync(join(destino, "entorno/espacios.json"), JSON.stringify({
  schema: "numinia-engine/espacios@1", activa: true,
  espacios: [{ id: "qa-rincon", nombre: "QA corner", x: 47, y: 0, z: 37, radio: 3, tope: 12 }],
}, null, 2) + "\n");
writeFileSync(join(destino, "entorno/sucesos.json"), JSON.stringify({
  schema: "numinia-engine/sucesos@1", activa: true,
  sucesos: [{
    id: "qa-estrellas", nombre: "QA star shower", x: 38, y: 0, z: 37, radio: 4,
    anuncio: "Stars begin to fall by the directing place. Stand in the glow to gather them.", aviso: 10, duracion: 60, ayuda: 25, ayudaMax: 6,
    recompensa: { texto: "A green Seed falls from the stars into your bag.", cosa: "semilla-verde", cuanto: 1 },
    final: "The last star lands.", empieza: true, siguiente: [{ id: "qa-estrellas", peso: 1 }],
  }],
}, null, 2) + "\n");
// the mirror of the DIRECTING place (features/espejo): one zone for scheduled tasks published by an outside source. The QA Range
// listens on its own link port (8881, not the house's 8791, so it never meets another world); the workshop's QA tab starts the
// test source (tools/espejo-fuente-qa.mjs) with the key the engine writes once in <world>/enlace.env.
writeFileSync(join(destino, "entorno/espejo.json"), JSON.stringify({
  schema: "numinia-engine/espejo@1", activa: true, funciones: { cron: true }, fuente: { puerto: 8881 },
  zonas: [{ id: "qa-reloj", nombre: "El reloj de QA", centro: { x: 55, z: 32 }, ancho: 8, fondo: 8, alto: 5, tipos: ["cron"], cartel: "EL RELOJ DE QA · tareas de prueba" }],
  acciones: { "cron.pausar": "confirmar" },
}, null, 2) + "\n");

const T = "2026-12-05T00:00:00.000Z", V = 8, lineas = [];
const k = (key, value) => lineas.push(JSON.stringify({ t: T, v: V, op: "k", key, value }));
const s = (key, value) => lineas.push(JSON.stringify({ t: T, v: V, op: "s", key, value }));
const BASE = { rx: 0, rz: 0, sx: 1, sy: 1, sz: 1, decorado: false, fijado: true, animar: true, tipo: "modelo", ext: "glb", oculto: false, volumen: 1, alcance: "burbuja", radio: 8, grupo: "auto", huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "" };
let n = 1;
const BLOQUE_CAJA = [-0.5, -0.5, -0.5, 0.5, 0.5, 0.5];
const resumen = [];
for (const m of [...modelos, ...sueltos]) if (Buffer.byteLength(m.nombre) > 60) throw new Error(`name over 60 bytes: ${m.nombre}`);
for (const m of modelos) {
  writeFileSync(join(destino, "datos/activos", `${m.glb.sha}.glb`), m.glb.bytes);
  const id = `o${(n++).toString(36)}`, solido = m.colision !== "ninguna", [dx, dz, giro = 0] = DESPL[m.id] ?? [0, 0];
  const c = m.glb.caja.map((v, i) => (solido && i % 3 === 0 ? +(v + dx).toFixed(2) : solido && i % 3 === 2 ? +(v + dz).toFixed(2) : v)); // the model's box, in the world (where it is placed)
  s(id, { modelo: m.glb.sha, x: dx, y: 0, z: dz, ry: giro, nombre: m.nombre, ...BASE, solido, colision: m.colision,
    ...(solido ? { bx0: c[0], by0: c[1], bz0: c[2], bx1: c[3], by1: c[4], bz1: c[5] } : { bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 }) });
  if (solido) k(`c:${id}`, m.glb.caja); // the model's OWN box (the server rebuilds the world box from it: scale, turn, place)
  k(`s:${id}`, 0);  // the height over the ground (y = 0 here)
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
  resumen.push(`${m.id}: ${m.glb.tris} triangles, ${m.glb.bytes.length} bytes, ${m.colision}`);
}
for (const o of sueltos) {
  const id = `o${(n++).toString(36)}`;
  s(id, { modelo: o.modelo, x: o.x, y: o.y ?? 0, z: o.z, ry: o.ry ?? 180, nombre: o.nombre, ...BASE, ...(o.escala ? { sx: o.escala, sy: o.escala, sz: o.escala } : {}), solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 });
  k(`s:${id}`, o.y ?? 0); // the height over the ground it stands at (the round figures stand at FIGURA_Y); a change of ground keeps it
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
}
const ponSigno = (l) => { // a sign: a picture, scaled so it is `alto` metres tall (the plane is as wide as the picture is)
  const id = `o${(n++).toString(36)}`;
  writeFileSync(join(destino, "datos/activos", `${l.png.sha}.png`), l.png.bytes);
  // Preserve the facing direction within the object's signed yaw range.
  const turn = l.ry % 360;
  const ry = turn < -180 ? turn + 360 : turn > 180 ? turn - 360 : turn;
  s(id, { modelo: l.png.sha, x: l.x, y: +l.y.toFixed(2), z: l.z, ry, nombre: l.nombre, ...BASE, sx: l.alto, sy: l.alto, sz: l.alto, tipo: "imagen", ext: "png", solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 });
  k(`s:${id}`, +l.y.toFixed(2)); // the height over the ground it stands at (the ground is flat 0 here); a change of ground keeps it
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
};
for (const l of letreros) if (!l.tarde) ponSigno(l);
// TEX1, south of the arrival spot (6-9 m, clear of the judges, who stand east, and of the things to pick up, west): a row of eight
// fabric swatches, a cushion each (a flat block) with a banner (a tall thin block) behind it, one fabric per pair, in the order of
// features/objetos/telas.json. The fabric is the object's `tela`; the house block is 1 m each way, centred on its origin. Not solid:
// people walk through them to look close up. QA step `telas` (qa-pruebas.json) sends testers here.
{
  const TELAS = [["algodon", "Cotton"], ["lino", "Linen"], ["lana", "Wool"], ["vaquero", "Denim"], ["cuero", "Leather"], ["terciopelo", "Velvet"], ["lona", "Canvas"], ["pana", "Corduroy"]];
  TELAS.forEach(([tela, nombre], i) => {
    const x = +(2.4 + 1.1 * i).toFixed(2); // CAM2: behind the signposts of the plaza (they stood in front of the south post and the overview sign), east of the games path
    for (const o of [
      { sufijo: "cushion", y: 0.15, z: 16.5, sx: 0.9, sy: 0.3, sz: 0.9 },
      { sufijo: "banner", y: 1.0, z: 18.5, sx: 1.0, sy: 1.8, sz: 0.06 },
    ]) {
      const id = `o${(n++).toString(36)}`;
      s(id, { modelo: casa("bloque"), x, y: o.y, z: o.z, ry: 0, nombre: `${nombre} ${o.sufijo}`, ...BASE, sx: o.sx, sy: o.sy, sz: o.sz, solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0, tela });
      k(`s:${id}`, o.y); // the height over the ground it stands at (same rule as the signs and blocks: a change of ground keeps it)
      k(`a:${id}`, { autor: null, nombre: null, cuando: T });
    }
  });
}
// the walkway demo (docs/extender/mision-senal.md): three hidden solid pieces of the house block that the quest's signals show, one by one
// (the block is 1 m each way, centred on its origin; the box recorded is the scaled one in world space)
for (const o of [
  { nombre: "Walkway 1", x: -50, y: 0.1, z: 56, sx: 8, sy: 0.2, sz: 4 },
  { nombre: "Walkway 2", x: -50, y: 0.1, z: 60.5, sx: 8, sy: 0.2, sz: 4 },
  { nombre: "Walkway door", x: -50, y: 1.5, z: 65, sx: 6, sy: 3, sz: 0.4, pasable: true }, // a door that shows up: nobody bumps into it hidden
]) {
  const id = `o${(n++).toString(36)}`, c = [o.x - o.sx / 2, o.y - o.sy / 2, o.z - o.sz / 2, o.x + o.sx / 2, o.y + o.sy / 2, o.z + o.sz / 2].map((v) => +v.toFixed(3));
  s(id, { modelo: casa("bloque"), x: o.x, y: o.y, z: o.z, ry: 0, nombre: o.nombre, ...BASE, sx: o.sx, sy: o.sy, sz: o.sz, oculto: true, solido: !o.pasable, colision: o.pasable ? "ninguna" : "caja", ...(o.pasable ? { bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 } : { bx0: c[0], by0: c[1], bz0: c[2], bx1: c[3], by1: c[4], bz1: c[5] }) });
  if (!o.pasable) k(`c:${id}`, BLOQUE_CAJA); // the block's own box, 1 m each way around its origin: scale and place make the world box
  k(`s:${id}`, o.y);
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
}
// the climbing yard (TRE1, next to the reading judge; features/trepar is switched on by the demo data, entorno/trepar.json): two blocks the world
// flags `trepable` (a tall one and a low one), a raised slab people walk UNDER (never flagged: a ceiling) and a plain block that is not flagged
// (pushing against it does nothing; it is also the place to try to end up inside a block). The block is 1 m each way, centred on its origin.
for (const o of [
  { nombre: "Climb block tall", x: -48, y: 3, z: 38, sx: 4, sy: 6, sz: 4, trepable: true },
  { nombre: "Climb block low", x: -42, y: 1.5, z: 38, sx: 4, sy: 3, sz: 4, trepable: true },
  { nombre: "Raised slab (walk under)", x: -48, y: 2.6, z: 44, sx: 6, sy: 0.4, sz: 4 },
  { nombre: "Plain block (not climbable)", x: -42, y: 1.5, z: 44, sx: 4, sy: 3, sz: 4 },
]) {
  const id = `o${(n++).toString(36)}`, c = [o.x - o.sx / 2, o.y - o.sy / 2, o.z - o.sz / 2, o.x + o.sx / 2, o.y + o.sy / 2, o.z + o.sz / 2].map((v) => +v.toFixed(3));
  s(id, { modelo: casa("bloque"), x: o.x, y: o.y, z: o.z, ry: 0, nombre: o.nombre, ...BASE, sx: o.sx, sy: o.sy, sz: o.sz, solido: true, colision: "caja", bx0: c[0], by0: c[1], bz0: c[2], bx1: c[3], by1: c[4], bz1: c[5], ...(o.trepable ? { trepable: true } : {}) });
  k(`c:${id}`, BLOQUE_CAJA);
  k(`s:${id}`, o.y);
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
}
// the smiles of the round figures (see FIGURA_Y): the same pose as the body, named «<body> boca» (the house's convention for a body and its smile), written last
for (const o of sueltos) {
  if (!o.boca) continue;
  const id = `o${(n++).toString(36)}`;
  s(id, { modelo: casa("bolita-rica-boca"), x: o.x, y: o.y, z: o.z, ry: o.ry, nombre: `${o.nombre} boca`, ...BASE, solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 });
  k(`s:${id}`, o.y); // the same height over the ground as its body
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
}
// the dice tower of the games district (features/dados, entorno/dados.json of the demo data: tower at (12, 64), tray 1 m north of it,
// 0.7 m up): a tall block for the tower and a table block whose top is the tray the 3D dice land on. Written after everything else so
// the ids above stay as they were. The block is 1 m each way, centred on its origin.
for (const o of [
  { nombre: "Dice tower", x: 12, y: 0.8, z: 64, sx: 0.7, sy: 1.6, sz: 0.7 },
  { nombre: "Dice tray table", x: 12, y: 0.35, z: 63, sx: 0.9, sy: 0.7, sz: 0.8 },
]) {
  const id = `o${(n++).toString(36)}`, c = [o.x - o.sx / 2, o.y - o.sy / 2, o.z - o.sz / 2, o.x + o.sx / 2, o.y + o.sy / 2, o.z + o.sz / 2].map((v) => +v.toFixed(3));
  s(id, { modelo: casa("bloque"), x: o.x, y: o.y, z: o.z, ry: 0, nombre: o.nombre, ...BASE, sx: o.sx, sy: o.sy, sz: o.sz, solido: true, colision: "caja", bx0: c[0], by0: c[1], bz0: c[2], bx1: c[3], by1: c[4], bz1: c[5] });
  k(`c:${id}`, BLOQUE_CAJA);
  k(`s:${id}`, o.y);
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
}
for (const l of letreros) if (l.tarde) ponSigno(l); // the signs of the places added later (dice, mechanisms), after everything else
// the Mars auditorium (tools/plantilla-qa-range-auditorio/), 130 m east of the plaza: a finished world as a place to test, with its
// adventure. Written after everything else so the ids above stay as they were.
const AUDITORIO_X = 130;
for (const { o, c } of JSON.parse(readFileSync(join(motor, "tools/plantilla-qa-range-auditorio/piezas.json"), "utf8")).piezas) {
  const id = `o${(n++).toString(36)}`, v = { ...o, x: +(o.x + AUDITORIO_X).toFixed(3) };
  if (c) Object.assign(v, { bx0: +(o.bx0 + AUDITORIO_X).toFixed(3), bx1: +(o.bx1 + AUDITORIO_X).toFixed(3) });
  s(id, v);
  if (c) k(`c:${id}`, c);
  k(`s:${id}`, v.y);
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
}
k("siguiente", n);
writeFileSync(join(destino, "datos/objetos.jsonl"), lineas.join("\n") + "\n");
// whoever edits a QA world also directs it (the run above starts datos/ from nothing)
writeFileSync(join(destino, "datos/roles.jsonl"), JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: 1, op: "k", key: "config", value: { editorDirige: true } }) + "\n");
console.log(resumen.join("\n"));
console.log(`${n - 1} things -> ${destino}`);

// the demo data of the pieces (seats, walkway quest, written answer and word lock, book, video screens): plain files kept in
// tools/plantilla-qa-range-demo/ with the same layout as a world folder, copied over the template last
cpSync(join(motor, "tools/plantilla-qa-range-demo"), destino, { recursive: true });
for (const d of ["datos", "aventura"]) cpSync(join(motor, "tools/plantilla-qa-range-auditorio", d), join(destino, d), { recursive: true });
console.log("demo data copied from tools/plantilla-qa-range-demo");
// The template stays the regression range the tests measure (districts, guides, plain adventure titles). The themed-zones world
// for people who test is a separate build made from a COPY of it: tools/qa-rebuild.mjs <folder>. Never zone plantillas/qa-range.
