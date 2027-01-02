// qa-spread: takes a zoned QA Range (tools/qa-rebuild.mjs), moves everything 20 % further apart around the arrival point without resizing anything,
// leaves the ground white and bare, and draws each way as a fine thread with a light running along it. Not repeatable over its own result.
// Usage: node tools/qa-spread.mjs <world folder>
import { readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { glb, layout, INK, LIGHT, PLACE, ZONES } from "./qa-zones.mjs";

const dir = process.argv[2], K = 1.2, read = (f) => JSON.parse(readFileSync(f, "utf8")), r3 = (v) => +v.toFixed(3);
const env = read(join(dir, "entorno/entorno.json")), O = [env.aparicion.x, env.aparicion.z], far = (x, z) => [O[0] + (x - O[0]) * K, O[1] + (z - O[1]) * K];
// stations whose pieces only work together (steps, jumps, a ruler, a theatre): they move as one block
const WHOLE = new Set(["COURSE", "PARKOUR", "PLATFORMS", "WALKWAY", "MATERIALS", "COLOURS", "CONTRAST", "DISTANCE", "AUDITORIUM", "DICE", "MOVERS + FIRE"]);
const MODELS = [["Movement course", "COURSE"], ["Parkour", "PARKOUR"], ["Colour wall", "COLOURS"], ["Materials", "MATERIALS"], ["Contrast floors", "CONTRAST"], ["Distance posts", "DISTANCE"], ["Auditorium", "AUDITORIUM"]];
const zones = Object.fromEntries(Object.entries(ZONES).map(([k, v]) => [k, v.map(([box, en, es, sub]) => ({ box, en, es, sub }))])), plan = layout(zones), all = Object.values(zones).flat();
const block = (s) => { const [x, z] = far(s.cx, s.cz); return [x - s.cx, z - s.cz]; };
const shift = (x, z, name) => {
  const s = name ? all.find((q) => q.en === name) : all.find((q) => WHOLE.has(q.en) && x >= q.box[0] + q.dx - 0.5 && x <= q.box[2] + q.dx + 0.5 && z >= q.box[1] + q.dz - 0.5 && z <= q.box[3] + q.dz + 0.5);
  if (s && WHOLE.has(s.en)) return block(s);
  const [a, b] = far(x, z); return [a - x, b - z];
};
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk);
  if (!o || typeof o !== "object") return;
  for (const [a, b] of [["x", "z"], ["ax", "az"], ["bx", "bz"]]) if (typeof o[a] === "number" && typeof o[b] === "number") { const [dx, dz] = shift(o[a], o[b]); o[a] = r3(o[a] + dx); o[b] = r3(o[b] + dz); }
  for (const [k, v] of Object.entries(o)) if (k !== "aparicion" && k !== "bandeja") walk(v);
};
for (const d of ["entorno", "aventura", "aventura/misiones", "aventura/pnj", "aventura/cosas", "aventura/idiomas"]) for (const n of readdirSync(join(dir, d))) if (n.endsWith(".json")) {
  const f = join(dir, d, n), data = read(f); walk(data); writeFileSync(f, JSON.stringify(data, null, 2) + "\n");
}

// the threads: one per station, side by side, never on top of each other; a zone's lights are one model with one looping clip
const lin = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const LOOP = 24, SPEED = 4, W = 0.03, STEP = 0.1; // seconds, m/s, half a thread's width, metres between threads
const curve = (p) => { // rounds every corner
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), cut = Math.min(1.2, la / 2, lc / 2);
    const s = b.map((v, j) => v + (a[j] - v) * cut / la), e = b.map((v, j) => v + (c[j] - v) * cut / lc);
    for (let k = 0; k <= 6; k++) { const t = k / 6; out.push(b.map((v, j) => (1 - t) ** 2 * s[j] + 2 * t * (1 - t) * v + t * t * e[j])); }
  }
  return [...out, p.at(-1)];
};
function threads(id) {
  const at = plan.at[id], list = zones[id], [gx, gz] = PLACE[id], L = Math.hypot(gx, gz), dir2 = [gx / L, gz / L]; // eight ways, 45 degrees apart
  const o = at(0, 0), u1 = at(1, 0), sign = Math.sign(-dir2[1] * (u1[0] - o[0]) + dir2[0] * (u1[1] - o[1])) || 1, perp = [-dir2[1] * sign, dir2[0] * sign];
  return [...list].sort((a, b) => a.v - b.v || b.u - a.u).map((s, i, { length }) => {
    const k = (length - 1) / 2 - i, u = -2.9 + k * STEP / K, v = s.v - 2.9 + (i - (length - 1) / 2) * STEP / K, mid = s.u + s.sw / 2;
    const end = at(mid, s.v - 0.7), d = WHOLE.has(s.en) ? block(s) : null;
    return curve([[0, 1].map((j) => O[j] + dir2[j] * 5 + perp[j] * k * STEP), ...(s.v ? [far(...at(u, -2.9))] : []), far(...at(u, v)), far(...at(mid, v)), d ? [end[0] + d[0], end[1] + d[1]] : far(...end)]);
  });
}
const ribbons = (lines, hex) => lines.flatMap((p) => { // still quads: they share one model with the sign posts
  const side = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l * W, (b[0] - a[0]) / l * W]; return [[q[0] + n[0], 0.045, q[1] + n[1]], [q[0] - n[0], 0.045, q[1] - n[1]]]; });
  return side.slice(1).map(([l, r], i) => [side[i][0], l, r, side[i][1], hex]);
});
function animated(lines) {
  const parts = [], views = [], acc = []; let size = 0;
  const add = (values, type, w, more = {}) => {
    const b = Buffer.from(type === 5125 ? new Uint32Array(values).buffer : new Float32Array(values).buffer);
    views.push({ buffer: 0, byteOffset: size, byteLength: b.length }); parts.push(b); size += b.length;
    const f = values.map(Math.fround), lim = (m, z) => Array.from({ length: w }, (_, i) => f.reduce((a, x, j) => j % w === i ? m(a, x) : a, z));
    acc.push({ bufferView: views.length - 1, componentType: type, count: values.length / w, type: ["", "SCALAR", "", "VEC3", "VEC4"][w], min: lim(Math.min, Infinity), max: lim(Math.max, -Infinity), ...more });
    return acc.length - 1;
  };
  const up = (n) => Array.from({ length: n }, () => [0, 1, 0]).flat(), prim = (p, i, material) => ({ primitives: [{ attributes: { POSITION: add(p, 5126, 3), NORMAL: add(up(p.length / 3), 5126, 3) }, indices: add(i, 5125, 1), material }] });
  // a drop of light, its head forward (+z) and a long tail
  const meshes = [prim([0, 0.06, 0.12, 0.08, 0.06, 0, -0.08, 0.06, 0, 0, 0.12, 0, 0, 0.05, -1.4], [0, 1, 3, 0, 3, 2, 1, 4, 3, 3, 4, 2], 0)];
  const nodes = [], channels = [], samplers = [];
  lines.forEach((p, i) => {
    const d = [0]; for (let j = 1; j < p.length; j++) d.push(d[j - 1] + Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]));
    const len = d.at(-1), laps = Math.max(1, Math.round(LOOP * SPEED / len)), lap = LOOP / laps, from = (i * 0.37) % 1, keys = [];
    const point = (m) => { let j = 1; while (j < d.length - 1 && d[j] < m) j++; const t = (m - d[j - 1]) / (d[j] - d[j - 1] || 1), a = p[j - 1], b = p[j]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])]; };
    for (let n = 0; n <= laps; n++) for (const m of [...new Set([...d, from * len])].sort((a, b) => a - b)) {
      const t = (n - from + m / len) * lap;
      if (t >= -1e-9 && t <= LOOP + 1e-9) keys.push([m === 0 && t > 0 ? t + 0.002 : Math.max(0, t), ...point(m)]);
    }
    const input = add(keys.map((q) => q[0]), 5126, 1), node = nodes.push({ name: `light-${i}`, mesh: 0, translation: [keys[0][1], 0, keys[0][2]] }) - 1;
    samplers.push({ input, output: add(keys.flatMap((q) => [q[1], 0, q[2]]), 5126, 3), interpolation: "LINEAR" }, { input, output: add(keys.flatMap((q) => [0, Math.sin(q[3] / 2), 0, Math.cos(q[3] / 2)]), 5126, 4), interpolation: "LINEAR" });
    channels.push({ sampler: samplers.length - 2, target: { node, path: "translation" } }, { sampler: samplers.length - 1, target: { node, path: "rotation" } });
  });
  const mat = (name, base, e) => ({ name, doubleSided: true, emissiveFactor: e, pbrMetallicRoughness: { baseColorFactor: [...base, 1], metallicFactor: 0, roughnessFactor: 0.6 } }), bin = Buffer.concat(parts);
  let json = Buffer.from(JSON.stringify({ asset: { version: "2.0", generator: "qa-spread" }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials: [mat("light", lin(LIGHT), lin(LIGHT).map((v) => v * 0.6))], animations: [{ name: "run", channels, samplers }], buffers: [{ byteLength: bin.length }], bufferViews: views, accessors: acc }));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const h = (...v) => Buffer.from(new Uint32Array(v).buffer);
  return Buffer.concat([h(0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a), json, h(bin.length, 0x004e4942), bin]);
}

const act = join(dir, "datos/activos"), save = (b) => { const sha = createHash("sha256").update(b).digest("hex"); writeFileSync(join(act, `${sha}.glb`), b); return sha; };
const file = join(dir, "datos/objetos.jsonl"), lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l)), next = lines.find((e) => e.key === "siguiente"), posts = [];
let marks;
for (const e of lines) {
  if (e.op !== "s") continue;
  const o = e.value, sign = o.nombre.match(/^Sign: (?:\d )?(.+)$/)?.[1];
  if (o.nombre.startsWith("Ground marks")) { marks = e; continue; }
  const [dx, dz] = shift(o.x, o.z, sign ?? MODELS.find(([n]) => o.nombre.startsWith(n))?.[1]);
  o.x = r3(o.x + dx); o.z = r3(o.z + dz);
  if (o.solido) for (const [k, d] of [["bx0", dx], ["bx1", dx], ["bz0", dz], ["bz1", dz]]) o[k] = r3(o[k] + d);
  if (!sign) continue;
  const y = o.y - o.sy / 2, r = 0.07; // the sign's post
  for (const [ax, az, bx, bz, n] of [[-r, r, r, r, [0, 0, 1]], [r, -r, -r, -r, [0, 0, -1]], [r, r, r, -r, [1, 0, 0]], [-r, -r, -r, r, [-1, 0, 0]]]) posts.push([[o.x + ax, 0, o.z + az], [o.x + bx, 0, o.z + bz], [o.x + bx, y, o.z + bz], [o.x + ax, y, o.z + az], "#3A332D", n]);
  if (sign === "all zones") { // same sign, its distances brought up to date
    const todo = join(act, "signs.json"); writeFileSync(todo, JSON.stringify([{ kind: "map", color: "#EFA517", zones: Object.values(plan.info).map((z) => ({ ...z, dist: Math.round(z.dist * K) })) }]));
    const r = spawnSync("python3", ["tools/qa-signs.py", todo, act], { encoding: "utf8" }); rmSync(todo);
    if (r.status !== 0) throw new Error(r.stderr);
    o.modelo = JSON.parse(r.stdout)[0];
  }
}
const base = marks.value, near = [], ground = [];
for (const id of Object.keys(zones)) {
  const way = threads(id), key = `o${(next.value++).toString(36)}`, value = { ...base, modelo: save(animated(way)), animar: true, nombre: `Running lights: ${plan.info[id].n} ${plan.info[id].en}` };
  ground.push(...ribbons(way, INK[id]));
  near.push(way.flatMap((p) => Array.from({ length: 60 }, (_, i) => p[0].map((v, j) => v + (p[1][j] - v) * i / 59))));
  lines.push({ t: marks.t, v: marks.v, op: "s", key, value }, { t: marks.t, v: marks.v, op: "k", key: `s:${key}`, value: 0 }, { t: marks.t, v: marks.v, op: "k", key: `a:${key}`, value: { autor: null, nombre: null, cuando: marks.t } });
}
Object.assign(base, { modelo: save(glb([...posts, ...ground])), nombre: "Threads and sign posts" });
let gap = Infinity; near.forEach((a, i) => near.slice(i + 1).forEach((b) => a.forEach((p) => b.forEach((q) => { gap = Math.min(gap, Math.hypot(p[0] - q[0], p[1] - q[1])); }))));
writeFileSync(file, [...lines.filter((e) => e !== next), next].map((e) => JSON.stringify(e)).join("\n") + "\n");
Object.assign(env.suelo, { tipo: "liso", color: "#FCFCFA" }); // not #FFFFFF: the engine reads that one as "no colour chosen" and paints its own green
 env.luz.suelo = "#7A7064"; env.rejilla = false;
writeFileSync(join(dir, "entorno/entorno.json"), JSON.stringify(env, null, 2) + "\n");
console.log(`spread x${K}; threads of different zones stay ${gap.toFixed(2)} m apart by the plaza`);
