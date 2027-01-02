// qa-english: last pass over a spread QA Range (tools/qa-spread.mjs): the whole world in English, signs included, and colours that read on the
// white ground. Safe to run again over its own result.
// Usage: node tools/qa-english.mjs <world folder>
import { readFileSync, writeFileSync, readdirSync, existsSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { glb, layout, ZONES, INK, LIGHT } from "./qa-zones.mjs";

const dir = process.argv[2], K = 1.2, act = join(dir, "datos/activos"), read = (f) => JSON.parse(readFileSync(f, "utf8")), write = (f, v) => writeFileSync(f, JSON.stringify(v, null, 2) + "\n");

// ---- texts: no translations, both languages of a two-language field say the English one, the world declares its language
const over = join(dir, "aventura/idiomas");
if (existsSync(over)) for (const n of readdirSync(over)) if (n.startsWith("es.")) rmSync(join(over, n));
const SAY = [["«el navegador entrega…»", "«the browser delivers…»"], ["«E: hablar con…»", "«E: talk to…»"], ["«Este mundo es privado…»", "«This world is private…»"], ["«¡Hola!»", "«Hello!»"], ["«Menú»", "«Menu»"], ["«Acércate…»", "«Come closer…»"], ["with the 1 m grid on so distances read", "white and bare so every piece stands out"],
  ["El reloj de QA", "The QA clock"], ["EL RELOJ DE QA · tareas de prueba", "THE QA CLOCK · test tasks"]];
const walk = (o) => {
  if (typeof o === "string") return SAY.reduce((s, [a, b]) => s.replaceAll(a, b), o);
  if (Array.isArray(o)) return o.map(walk);
  if (!o || typeof o !== "object") return o;
  const out = Object.fromEntries(Object.entries(o).filter(([k]) => k !== "nombres").map(([k, v]) => [k, walk(v)]));
  if (typeof out.es === "string" && typeof out.en === "string") out.es = out.en;
  return out;
};
for (const d of ["entorno", "aventura", "aventura/misiones", "aventura/pnj", "aventura/cosas"]) for (const n of readdirSync(join(dir, d))) if (n.endsWith(".json")) write(join(dir, d, n), walk(read(join(dir, d, n))));
write(join(dir, "aventura/ficha.json"), { ...read(join(dir, "aventura/ficha.json")), idioma: "en" });

const ai = join(dir, "aventura/LEEME-IA.md");
writeFileSync(ai, readFileSync(ai, "utf8").replace("The ground has a 1 m grid.", "The ground is plain white."));
const image = readFileSync(join(dir, "compose.yml"), "utf8").match(/ghcr\.io\/\S+/)?.[0] ?? "see compose.yml";
writeFileSync(join(dir, "LEEME.txt"), `This is a whole Numinia engine world: what was built and uploaded (datos/), the adventures and their people
(aventura/) and the environment (entorno/). To start it on your PC, unzip it into a folder of yours and run one of
these two commands inside it; then open http://localhost:8790
  docker compose up      (or podman compose up; it downloads the exact image of this engine)
  bash arrancar.sh       (no Docker; needs Node 24 or newer and curl)
The first time, the engine makes its keys in claves.env: your administration code is there. Enter the world and type
/dueño <code> in the chat to own it. With that code, http://localhost:8790/mundo downloads a copy of the world (a zip
like this one) to take it to another machine.
Never in the zip: the keys (claves.env), who came in (sesiones/) or who uploaded what. mundo.json lists every file and
its sha256. Engine: ${image}
`);

// ---- the dartboard faces the way in, square to its sign, and stands clear of it
const darts = read(join(dir, "entorno/dardos.json"));
for (const s of darts.sitios) if (s.rumbo !== 180) { s.rumbo = 180; s.x = +(s.x - 2.2).toFixed(2); }
write(join(dir, "entorno/dardos.json"), darts);

// ---- colours: threads, posts and running lights
const lin = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const save = (b, ext) => { const sha = createHash("sha256").update(b).digest("hex"); writeFileSync(join(act, `${sha}.${ext}`), b); return sha; };
const open = (sha) => { const b = Buffer.from(readFileSync(join(act, `${sha}.glb`))), n = b.readUInt32LE(12); return { b, n, j: JSON.parse(b.subarray(20, 20 + n)) }; };
const plan = layout(Object.fromEntries(Object.entries(ZONES).map(([k, v]) => [k, v.map(([box, en, es, sub]) => ({ box, en, es, sub }))])));
const OLD = { interface: "#C98A4B", ai: "#8A7461", view: "#3FA79D" }, swap = Object.keys(ZONES).map((id) => [lin(OLD[id] ?? plan.info[id].color), lin(INK[id])]);
const file = join(dir, "datos/objetos.jsonl"), lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l)), signs = [];
for (const { op, value: o } of lines) {
  if (op !== "s") continue;
  if (o.nombre === "Threads and sign posts") {
    const { b, n, j } = open(o.modelo), a = j.accessors[j.meshes[0].primitives[0].attributes.COLOR_0], at = 28 + n + j.bufferViews[a.bufferView].byteOffset;
    for (let i = 0; i < a.count; i++) {
      const p = at + i * 12, c = [0, 4, 8].map((k) => b.readFloatLE(p + k)), hit = swap.find(([from]) => from.every((v, k) => Math.abs(v - c[k]) < 1e-3));
      if (hit) hit[1].forEach((v, k) => b.writeFloatLE(v, p + k * 4));
    }
    o.modelo = save(b, "glb");
  } else if (o.nombre.startsWith("Running lights")) {
    const { b, n, j } = open(o.modelo), m = j.materials[0];
    m.emissiveFactor = lin(LIGHT).map((v) => v * 0.6); m.pbrMetallicRoughness.baseColorFactor = [...lin(LIGHT), 1];
    let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)]);
    const head = Buffer.alloc(20), rest = b.subarray(20 + n);
    [0x46546c67, 2, 20 + t.length + rest.length, t.length, 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
    o.modelo = save(Buffer.concat([head, t, rest]), "glb");
  } else if (o.nombre === "Sign: all zones") signs.push([o, { kind: "map", color: "#EFA517", zones: Object.values(plan.info).map((z) => ({ ...z, dist: Math.round(z.dist * K) })) }]);
  else if (o.nombre.startsWith("Sign: ")) {
    const s = plan.signs.find((q) => `Sign: ${q.n} ${q.en}` === o.nombre);
    if (!s) throw new Error(`no such sign: ${o.nombre}`);
    signs.push([o, s]);
  } else if (o.nombre === "Auditorium: entrance sign") signs.push([o, { kind: "plate", w: 1536, h: 512, top: "AUDITORIUM ON MARS", title: "The theatre under the stars", text: ["945 seats. Climb to the top row and look for the Earth."] }]);
  else if (o.nombre.startsWith("Auditorium: top walkway sign")) signs.push([o, { kind: "plate", w: 1536, h: 512, top: "TOP WALKWAY · 5.3 M", title: "Look west-southwest", text: ["A blue-green star near the horizon: the Earth."] }]);
  else if (o.nombre === "Auditorium: big screen, free") signs.push([o, { kind: "plate", w: 1536, h: 864, top: "THE SCREEN · 16 × 9 M", title: "An image goes here.", text: ["If you may build: come close and press E (or click", "the screen), choose your JPG, PNG or WebP image", "and it fits whole. Video will come later."] }]);
}
// the palest floor patch is as white as the ground: a dark plate under the patches shows where they end
const floors = lines.find((e) => e.op === "s" && e.value.nombre.startsWith("Contrast floors")), EDGE = "Contrast floors: dark edge";
if (floors && !lines.some((e) => e.op === "s" && e.value.nombre === EDGE)) {
  const { j } = open(floors.value.modelo), { min, max } = j.accessors[j.meshes[0].primitives[0].attributes.POSITION], m = 0.15, y = 0.012;
  const plate = glb([[[min[0] - m, y, min[2] - m], [min[0] - m, y, max[2] + m], [max[0] + m, y, max[2] + m], [max[0] + m, y, min[2] - m], "#1E1A17"]]);
  lines.push({ ...floors, key: `${floors.key}e`, value: { ...floors.value, modelo: save(plate, "glb"), nombre: EDGE } });
}
const todo = join(act, "signs.json");
writeFileSync(todo, JSON.stringify(signs.map(([, s]) => s)));
const r = spawnSync("python3", ["tools/qa-signs.py", todo, act], { encoding: "utf8" }); rmSync(todo);
if (r.status !== 0) throw new Error(r.stderr);
JSON.parse(r.stdout).forEach((sha, i) => { signs[i][0].modelo = sha; });
writeFileSync(file, lines.map((e) => JSON.stringify(e)).join("\n") + "\n");
console.log(`english: ${signs.length} signs redrawn`);
