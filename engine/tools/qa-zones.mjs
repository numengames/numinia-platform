// qa-zones: last step of tools/plantilla-qa-range.mjs. Moves every station of the written QA Range into one of eight themed zones around the
// arrival plaza, and draws the ground, the paths and the signs. Not repeatable over its own result: tools/qa-rebuild.mjs starts from the template before zones.
// A station is a box in the generator's own coordinates; everything inside it moves together, stations keep 6 m between them.
import { readFileSync, writeFileSync, readdirSync, rmSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const P = (x, z, r = 0) => [x - r, z - r, x + r, z + r];
// [box, English, Spanish, what is there]. Small stations first: they end up nearest the plaza.
export const ZONES = {
  move: [[P(60, -60, 1), "JETPACK", "MOCHILA PROPULSORA", "Fly over the range"], [[-51, 36, -40, 46], "CLIMB", "TREPAR", "Two blocks and a slab"], [[-55, 49, -45, 66], "WALKWAY", "PASARELA", "Earned by mission"], [[38, -38, 58, -20], "PLATFORMS", "PLATAFORMAS", "Jump, launch, wardrobe"], [[-66, -11, -38, 15], "COURSE", "PISTA", "Stairs, ramps, ledges"], [[-64, -38, -36, -15], "PARKOUR", "PARKOUR", "Jump, beam, double jump"]],
  view: [[P(-66, 78, 1), "BOOK", "LIBRO", "The journey of a river"], [P(-72, 64, 1), "WORD LOCK", "CERRADURA", "Opens with a written word"], [[-73, 57, -65, 59], "LANTERNS", "FAROLILLOS", "Light by night"], [[2, 16, 11, 19], "FABRICS", "TELAS", "Eight fabrics"], [[-4, -60, 6, -55], "MATERIALS", "MATERIALES", "Plastic, metal, mirror"], [[-14, -69, -6, -67], "COLOURS", "COLORES", "24 patches and greys"], [[-13, -51, 0, -45], "CONTRAST", "CONTRASTE", "Floors and round figures"], [[-100, 29, -10, 31], "DISTANCE", "DISTANCIA", "A post every 10 m"]],
  headset: [[P(38, 7, 2), "HEADSET", "GAFAS", "VR menu, hands, turning"]],
  screens: [[P(-10, 10, 1), "MUSIC", "MÚSICA", "The speaker"], [[46, -7, 66, 7], "SCREENS", "PANTALLAS", "Video and seats"], [[80, -27, 150, 27], "AUDITORIUM", "AUDITORIO", "The Mars theatre"]],
  ai: [[P(44, 33, 1), "HOLOGRAM", "HOLOGRAMA", "Walk up and talk"], [[39, 26, 42, 28], "STAFF", "BÁCULO", "The director's staff"], [P(47, 28, 2), "VOICE TABLE", "MESA DE VOZ", "Private talk"], [P(47, 37, 2), "OWN SPACE", "ESPACIO PROPIO", "The QA corner"], [P(38, 37, 3), "STAR SHOWER", "LLUVIA DE ESTRELLAS", "World event"], [[51, 28, 59, 36], "MIRROR", "ESPEJO", "Scheduled tasks clock"]],
  games: [[P(-20, 58, 2), "DARTS", "DARDOS", "The dartboard"], [[11, 62, 13, 65], "DICE", "DADOS", "The dice tower"], [P(0, 58, 2), "BASKETBALL", "CANASTA", "The hoop"], [P(20, 58, 3), "FISHING", "PESCA", "The pond"], [[-3, 61, 3, 63], "DUMMIES", "MUÑECOS", "Blows and blasts"], [[-60, -40, -40, -20], "GUARDIAN", "GUARDIÁN", "Strikes within 9 m"]],
  // the plot holds nothing on purpose: it is where people build
  build: [[P(500, 500, 6), "BUILD HERE", "CONSTRUYE AQUÍ", "Free plot: place and edit things"], [[-5, -2, -4, 12], "TAKE THINGS", "COGER COSAS", "Pick up and put down"], [[5, 2, 14, 16], "CABLES", "CABLES", "Buttons, blasts, script"], [[-57, 71, -46.5, 79], "MECHANISMS", "MECANISMOS", "Door, counters"], [[-56, 80, -45, 84], "MOVERS + FIRE", "MÓVILES Y FUEGO", "Lift, slider, campfire"]],
  interface: [[P(28, 4, 2), "CONSOLE", "CONSOLA", "Type, listen, record"], [[53, -23, 67, -20.5], "LOOKS", "ASPECTOS", "Dressing zones"]],
};
const GAP = 6, HUB = 13, CORNER = 16; // metres between stations; where the zones on the axes and on the corners start
// which way each zone grows from the plaza (x, z), the widest a row may be, its colour (house palette, look «Nocturno»)
export const PLACE = {
  headset: [0, -1, 24, "#018EA1"], interface: [-1, 0, 24, "#F9EBDC"], ai: [1, 0, 26, "#C4B5A6"], games: [0, 1, 26, "#8FC46B"],
  move: [-1, -1, 60, "#EFA517"], view: [1, -1, 40, "#A6DAD5"], screens: [1, 1, 40, "#D33440"], build: [-1, 1, 32, "#C46A1A"],
};
// the same zones drawn on the white ground: every one at least 4.5:1 against it (the signs keep the bright colour on their dark panel)
export const INK = { move: "#9A6200", view: "#177A70", headset: "#01758A", screens: "#C22A36", ai: "#6B5848", games: "#3F7A22", build: "#8A3B0A", interface: "#3D3530" };
export const LIGHT = "#E0400A"; // the light running along a thread
const deg = (x, z, tx, tz) => +(Math.atan2(tx - x, tz - z) * 180 / Math.PI).toFixed(1);

/** A model of flat coloured quads ([a, b, c, d, "#hex", normal?]), as .glb bytes. */
export function glb(quads) {
  const pos = [], nor = [], col = [], idx = [], lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  for (const [a, b, c, d, hex, n = [0, 1, 0]] of quads) {
    const k = pos.length / 3;
    for (const p of [a, b, c, d]) { pos.push(...p); nor.push(...n); col.push(...[1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)))); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const parts = [new Float32Array(pos), new Float32Array(nor), new Float32Array(col), new Uint32Array(idx)].map((t) => Buffer.from(t.buffer)), bin = Buffer.concat(parts), n = pos.length / 3;
  let at = 0;
  const views = parts.map((p, i) => { const v = { buffer: 0, byteOffset: at, byteLength: p.length, target: i === 3 ? 34963 : 34962 }; at += p.length; return v; });
  const ext = (f, start) => [0, 1, 2].map((i) => pos.filter((_, j) => j % 3 === i).reduce((m, v) => f(m, Math.fround(v)), start));
  const vec = (bufferView, more = {}) => ({ bufferView, componentType: 5126, count: n, type: "VEC3", ...more });
  let json = Buffer.from(JSON.stringify({
    asset: { version: "2.0", generator: "qa-zones" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: "marks" }],
    materials: [{ name: "marks", doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.95 } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, indices: 3, material: 0 }] }],
    buffers: [{ byteLength: bin.length }], bufferViews: views,
    accessors: [vec(0, { min: ext(Math.min, Infinity), max: ext(Math.max, -Infinity) }), vec(1), vec(2), { bufferView: 3, componentType: 5125, count: idx.length, type: "SCALAR" }],
  }));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const u = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  return Buffer.concat([u(0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a), json, u(bin.length, 0x004e4942), bin]);
}

/** Rows of stations growing away from the plaza: an aisle runs in front of each row and a spine joins the aisles. */
export function layout(zones) {
  const info = {}, at = {}, marks = [], signs = [];
  Object.entries(zones).forEach(([id, list], zi) => {
    const [gx, gz, max, color] = PLACE[id], side = gz === 0, n = zi + 1; // side: rows stack along x
    let u = 0, v = 0, row = 0, w = 0;
    const rows = [0];
    for (const s of list) {
      const sw = side ? s.box[3] - s.box[1] : s.box[2] - s.box[0], sd = side ? s.box[2] - s.box[0] : s.box[3] - s.box[1];
      if (u > 0 && u + sw > max) { u = 0; v += row + GAP; row = 0; rows.push(v); }
      Object.assign(s, { u, v, sw, sd }); u += sw + GAP; row = Math.max(row, sd); w = Math.max(w, u - GAP);
    }
    const depth = v + row;
    const wx = (a, b) => side ? gx * (HUB + 5 + b) : gx ? gx * (CORNER + 5 + a) : a - w / 2;
    const wz = (a, b) => side ? a - w / 2 : gz * ((gx ? CORNER : HUB) + 5 + b);
    const quad = (u0, v0, u1, v1, y, c) => {
      const x = [wx(u0, v0), wx(u1, v1)].sort((p, q) => p - q), z = [wz(u0, v0), wz(u1, v1)].sort((p, q) => p - q);
      marks.push([[x[0], y, z[1]], [x[1], y, z[1]], [x[1], y, z[0]], [x[0], y, z[0]], c]);
    };
    for (const s of list) {
      s.dx = +(Math.min(wx(s.u, s.v), wx(s.u + s.sw, s.v + s.sd)) - s.box[0]).toFixed(2);
      s.dz = +(Math.min(wz(s.u, s.v), wz(s.u + s.sw, s.v + s.sd)) - s.box[1]).toFixed(2);
      s.cx = (s.box[0] + s.box[2]) / 2 + s.dx; s.cz = (s.box[1] + s.box[3]) / 2 + s.dz;
    }
    quad(-4.5, -4.5, w + 2, depth + 2, 0.02, "#2B2520");
    quad(-4.5, -4.5, w + 2, -4.2, 0.03, color); quad(-4.5, -4.5, -4.2, depth + 2, 0.03, color);
    quad(-3.8, -3.8, -2, rows.at(-1) - 2, 0.05, color);
    for (const r of rows) quad(-3.8, r - 3.8, Math.max(...list.filter((s) => s.v === r).map((s) => s.u + s.sw / 2)) + 0.9, r - 2, 0.05, color);
    for (const s of list) {
      quad(s.u + s.sw / 2 - 0.9, s.v - 2.9, s.u + s.sw / 2 + 0.9, s.v - 0.6, 0.05, color);
      if (s.en === "BUILD HERE") for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) quad(s.u + i * 2 + 0.05, s.v + j * 2 + 0.05, s.u + i * 2 + 1.95, s.v + j * 2 + 1.95, 0.05, (i + j) % 2 ? "#3A332D" : "#4A4139");
    }
    // the way in, from the plaza to the zone's gate; the big sign on one side of the gate, the character on the other
    const gate = [wx(-2.9, -2.9), wz(-2.9, -2.9)], L = Math.hypot(...gate), nx = -gate[1] / L, nz = gate[0] / L, a = gate.map((c) => c * 7 / L);
    marks.push([[a[0] + nx * 1.5, 0.045, a[1] + nz * 1.5], [a[0] - nx * 1.5, 0.045, a[1] - nz * 1.5], [gate[0] - nx * 1.5, 0.045, gate[1] - nz * 1.5], [gate[0] + nx * 1.5, 0.045, gate[1] + nz * 1.5], color]);
    const beside = (m) => [+(gate[0] + nx * m).toFixed(2), +(gate[1] + nz * m).toFixed(2)], [sx, sz] = beside(4.6), [px, pz] = beside(-2.6);
    signs.push({ kind: "zone", n, en: NAMES[id][0], es: NAMES[id][1], sub: list.map((s) => s.en).join(" · "), color, x: sx, z: sz, ry: deg(sx, sz, 0, 0), h: 3, y: 2.9 });
    info[id] = { n, en: NAMES[id][0], es: NAMES[id][1], color, x: px, z: pz, giro: deg(px, pz, 0, 0), dist: Math.round(L) };
    at[id] = (a, b) => [wx(a, b), wz(a, b)]; // a zone's own (along, away) metres -> world, for tools/qa-spread.mjs
    for (const s of list) { // small stations carry their sign behind them, big ones at their front corner
      const small = s.sw < 5, a1 = small ? s.u + s.sw / 2 : s.u + 1.7, b1 = small ? s.v + s.sd + 1 : s.v - 1.2;
      signs.push({ kind: "station", n, en: s.en, es: s.es, sub: s.sub, color, x: +wx(a1, b1).toFixed(2), z: +wz(a1, b1).toFixed(2), ry: side ? -90 * gx : gz < 0 ? 0 : 180, h: 1.3, y: small ? 3 : 2.6 });
    }
  });
  return { info, marks, signs, at };
}

/** `signsFrom` says where the sign drawings come from: see drawSigns below. */
export function moveIntoZones(dir, signsFrom = "draw") {
  const read = (f) => JSON.parse(readFileSync(f, "utf8")), files = [];
  for (const d of ["entorno", "aventura", "aventura/misiones", "aventura/pnj", "aventura/cosas"]) for (const f of readdirSync(join(dir, d))) if (f.endsWith(".json")) files.push(join(dir, d, f));
  const zones = Object.fromEntries(Object.entries(ZONES).map(([k, v]) => [k, v.map(([box, en, es, sub]) => ({ box, en, es, sub }))]));
  const all = () => Object.values(zones).flat(), holds = (b, x, z) => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3];
  const plan = layout(zones), missing = [];
  const delta = (x, z, what) => {
    if (/pnj|puestos/.test(what)) return [0, 0]; // people are placed by qa-people.mjs
    const s = all().find((q) => holds(q.box, x, z));
    if (!s) { missing.push(`${what} (${x}, ${z})`); return [0, 0]; }
    return [s.dx, s.dz];
  };
  const walk = (o, what) => {
    if (Array.isArray(o)) return o.forEach((v) => walk(v, what));
    if (!o || typeof o !== "object") return;
    for (const [a, b] of [["x", "z"], ["ax", "az"], ["bx", "bz"]]) if (typeof o[a] === "number" && typeof o[b] === "number") { const [dx, dz] = delta(o[a], o[b], what); o[a] = +(o[a] + dx).toFixed(3); o[b] = +(o[b] + dz).toFixed(3); }
    for (const [k, v] of Object.entries(o)) if (k !== "aparicion" && k !== "reaparicion" && k !== "mapa" && k !== "bandeja") walk(v, what);
  };
  for (const f of files) {
    const data = read(f); walk(data, f.slice(dir.length + 1));
    if (data.mapa) {
      const tipo = data.mapa.puntos?.[0]?.tipo ?? "zona";
      data.mapa = { ...data.mapa, puntos: [...Object.values(plan.info).map((z) => ({ nombre: `${z.n} ${z.en}`, nombres: { es: `${z.n} ${z.es}` }, tipo, x: z.x, z: z.z })), ...all().map((s) => ({ nombre: s.en, nombres: { es: s.es }, tipo, x: +s.cx.toFixed(1), z: +s.cz.toFixed(1), detalle: s.sub }))], ocultar: { pnj: ["qa-juez-*"] } };
    }
    writeFileSync(f, JSON.stringify(data, null, 2) + "\n");
  }
  // placed objects: the old signs and ground marks give way to the new ones; the rest moves with its station
  const BY_NAME = [["Movement course", -52, 2], ["Parkour", -50, -26], ["Colour wall", -10, -68], ["Materials", 0, -57], ["Contrast floors", -7, -48], ["Distance posts", -50, 30]];
  const lines = readFileSync(join(dir, "datos/objetos.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)), gone = new Map();
  for (const e of lines) {
    if (e.op !== "s") continue;
    const o = e.value;
    if (/^(Sign|Signpost|Ground marks)/.test(o.nombre ?? "")) { gone.set(e.key, o); continue; }
    const named = BY_NAME.find(([n]) => o.nombre.startsWith(n)), [dx, dz] = named ? delta(named[1], named[2], o.nombre) : delta(o.x, o.z, o.nombre);
    Object.assign(o, { x: +(o.x + dx).toFixed(3), z: +(o.z + dz).toFixed(3) });
    if (o.solido) Object.assign(o, { bx0: +(o.bx0 + dx).toFixed(3), bx1: +(o.bx1 + dx).toFixed(3), bz0: +(o.bz0 + dz).toFixed(3), bz1: +(o.bz1 + dz).toFixed(3) });
  }
  if (missing.length) throw new Error(`no zone station holds: ${missing.join("; ")}. Add or widen its box in ZONES (tools/qa-zones.mjs)`);
  finish(dir, plan, lines.filter((e) => !gone.has(String(e.key).replace(/^[csa]:/, ""))), [...gone.values()], signsFrom);
  console.log(`zones: ${all().length} stations; unplaced: none`);
  return plan.info;
}

// The signs already drawn, committed so that packaging an installer needs Node only (no python3, no Pillow, same bytes anywhere).
// signs.json maps the sha256 of each sign's description to the sha256 of its PNG.
const STORE = "tools/plantilla-qa-range-zonas";
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** Writes one PNG per sign into `act` and returns their sha256, in order.
 *  "draw": python3 + Pillow (tools/qa-signs.py). "save": draw, then keep them in STORE. "stored": copy them from STORE, or fail. */
function drawSigns(signs, act, signsFrom) {
  const index = join(STORE, "signs.json"), kept = join(STORE, "datos/activos");
  if (signsFrom === "stored") {
    const known = JSON.parse(readFileSync(index, "utf8"));
    return signs.map((s) => {
      const sha = known[sha256(JSON.stringify(s))], file = join(kept, `${sha}.png`), png = sha && existsSync(file) ? readFileSync(file) : null;
      if (!png || sha256(png) !== sha) throw new Error(`no stored drawing for the ${s.kind} sign «${s.en ?? "map"}»: run node tools/qa-rebuild.mjs <copy of the template> --save-signs (python3 with Pillow) and commit ${STORE}/`);
      writeFileSync(join(act, `${sha}.png`), png);
      return sha;
    });
  }
  const todo = join(act, "signs.json");
  writeFileSync(todo, JSON.stringify(signs));
  const r = spawnSync("python3", ["tools/qa-signs.py", todo, act], { encoding: "utf8" }); rmSync(todo);
  if (r.status !== 0) throw new Error(r.stderr);
  const shas = JSON.parse(r.stdout);
  if (signsFrom === "save") {
    rmSync(kept, { recursive: true, force: true });
    mkdirSync(kept, { recursive: true });
    for (const sha of shas) copyFileSync(join(act, `${sha}.png`), join(kept, `${sha}.png`));
    writeFileSync(index, JSON.stringify(Object.fromEntries(signs.map((s, i) => [sha256(JSON.stringify(s)), shas[i]])), null, 2) + "\n");
  }
  return shas;
}

/** The new ground, paths and signs, written as placed things that copy the fields of the old ones. */
function finish(dir, { info, marks, signs }, lines, old, signsFrom) {
  const N = 48, disc = (r, y, c) => { for (let i = 0; i < N; i += 2) { const p = (k) => [r * Math.cos(2 * Math.PI * k / N), y, -r * Math.sin(2 * Math.PI * k / N)]; marks.push([[0, y, 0], p(i), p(i + 1), p(i + 2), c]); } };
  disc(9, 0.055, "#EFA517"); disc(8.6, 0.065, "#2B2520"); disc(3, 0.075, "#018EA1"); disc(2.7, 0.085, "#14110F");
  signs.push({ kind: "map", zones: Object.values(info), color: "#EFA517", x: 4.5, z: -7.5, ry: deg(4.5, -7.5, 0, 0), h: 3, y: 2.3 });
  for (const s of signs) {
    const y = s.y - s.h / 2, r = 0.07;
    for (const [ax, az, bx, bz, n] of [[-r, r, r, r, [0, 0, 1]], [r, -r, -r, -r, [0, 0, -1]], [r, r, r, -r, [1, 0, 0]], [-r, -r, -r, r, [-1, 0, 0]]]) marks.push([[s.x + ax, 0, s.z + az], [s.x + bx, 0, s.z + bz], [s.x + bx, y, s.z + bz], [s.x + ax, y, s.z + az], "#3A332D", n]);
  }
  const act = join(dir, "datos/activos");
  const shas = drawSigns(signs, act, signsFrom), body = glb(marks), sha = sha256(body);
  writeFileSync(join(act, `${sha}.glb`), body);
  const next = lines.find((e) => e.key === "siguiente"), { t, v } = lines[0], image = old.find((o) => o.tipo === "imagen"), model = old.find((o) => o.nombre.startsWith("Ground marks"));
  let n = next.value;
  const put = (like, value) => {
    const id = `o${(n++).toString(36)}`, o = { ...like, rx: 0, rz: 0, solido: false, ...value };
    lines.push({ t, v, op: "s", key: id, value: o }, { t, v, op: "k", key: `s:${id}`, value: o.y }, { t, v, op: "k", key: `a:${id}`, value: { autor: null, nombre: null, cuando: t } });
  };
  put(model, { modelo: sha, x: 0, y: 0, z: 0, ry: 0, sx: 1, sy: 1, sz: 1, nombre: "Ground marks: plaza, zones and paths" });
  signs.forEach((s, i) => put(image, { modelo: shas[i], x: s.x, y: s.y, z: s.z, ry: s.ry, sx: s.h, sy: s.h, sz: s.h, nombre: s.kind === "map" ? "Sign: all zones" : `Sign: ${s.n} ${s.en}` }));
  next.value = n;
  writeFileSync(join(dir, "datos/objetos.jsonl"), [...lines.filter((e) => e !== next), next].map((e) => JSON.stringify(e)).join("\n") + "\n");
  const f = join(dir, "entorno/entorno.json"), env = JSON.parse(readFileSync(f, "utf8"));
  if (env.suelo) env.suelo.color = "#1E1A17";
  if (env.luz) env.luz.suelo = "#3A332D";
  env.rejilla = false;
  writeFileSync(f, JSON.stringify(env, null, 2) + "\n");
}

const NAMES = { move: ["Movement and flight", "Movimiento y vuelo"], view: ["See and read", "Ver y leer"], headset: ["Headset", "Gafas"], screens: ["Screens and sound", "Pantallas y sonido"], ai: ["AI and directing", "IA y dirección"], games: ["Games", "Juegos"], build: ["Building and cables", "Construir y cables"], interface: ["Interface and lists", "Interfaz y listas"] };
export const JUDGES = { pista: "move", plataformas: "move", cuerpo: "move", mundo: "view", lectura: "view", vista: "view", gafas: "headset", "pesca-vr": "headset", "manos-vr": "headset", mando: "headset", pantallas: "screens", musica: "screens", voz: "screens", compartir: "screens", direccion: "ai", consola: "ai", efectos: "games", juegos: "games", piezas: "build", mecanismos: "build", espera: "build", edicion: "build", acciones: "interface", continuidad: "interface", ronda3: "interface", ventanas: "interface" };
const OWN = { "cable-": "build", "canasta-": "games", "el-lucero": "screens", "listas-": "interface", pasarela: "move", "script-": "build" };

/** The installed engine only makes the QA checklist with MOTOR_QA=1, so it is written here as plain adventure files; every title starts with its zone. */
export async function writeAdventures(dir, info) {
  const { aventuraQA } = await import("../packages/server/src/qa-aventura.ts");
  const posts = JSON.parse(readFileSync(join(dir, "aventura/qa-puestos.json"), "utf8"));
  for (const [lang, k, folder, prefix] of [["en", 0, "aventura", ""], ["es", 1, "aventura/idiomas", "es."]]) {
    const made = aventuraQA(lang, { x: 0, z: 2 }, posts);
    for (const f of [...made.misiones, ...made.pnj]) { const [d, name] = f.fichero.split("/"); writeFileSync(join(dir, folder, prefix ? `es.${d}.${name}` : f.fichero), JSON.stringify(JSON.parse(f.texto), null, 2) + "\n"); }
    const where = prefix ? join(dir, folder) : join(dir, "aventura/misiones");
    for (const file of readdirSync(where)) {
      if (prefix && !file.startsWith("es.misiones.")) continue;
      const m = JSON.parse(readFileSync(join(where, file), "utf8"));
      const id = file.replace(/^es\.misiones\./, "").replace(/\.json$/, "");
      const zone = JUDGES[id.replace("qa-pruebas-", "")] ?? (id === "qa-pruebas-movimiento" ? "move" : Object.entries(OWN).find(([p]) => id.startsWith(p))?.[1]) ?? "interface";
      const n = Object.keys(NAMES).indexOf(zone) + 1;
      if (m.titulo) m.titulo = `${n} ${NAMES[zone][k]} · ${m.titulo.replace(/^(\d [^·]*· )+/, "").replace(/^QA[^:]*:\s*/, "")}`.slice(0, 60);
      writeFileSync(join(where, file), JSON.stringify(m, null, 2) + "\n");
    }
  }
  (await import("./qa-evaluador.mjs")).addEvaluation(dir);
  (await import("./qa-people.mjs")).onePerZone(dir, info);
  // a translated file is a whole file: its places are the English one's
  for (const file of readdirSync(join(dir, "aventura/idiomas"))) {
    const [, d, name] = file.match(/^es\.(misiones|cosas)\.(.+)$/) ?? [];
    if (!d) continue;
    const f = join(dir, "aventura/idiomas", file), es = JSON.parse(readFileSync(f, "utf8")), en = JSON.parse(readFileSync(join(dir, "aventura", d, name), "utf8"));
    if (en.posicion) es.posicion = en.posicion;
    en.pasos?.forEach((p, i) => { for (const k of ["x", "z", "y"]) if (p[k] !== undefined && es.pasos[i]) es.pasos[i][k] = p[k]; });
    writeFileSync(f, JSON.stringify(es, null, 2) + "\n");
  }
  // the same for the map of the sheet and for the triggers: only their words are translated
  const read = (f) => JSON.parse(readFileSync(join(dir, f), "utf8")), save = (f, d) => writeFileSync(join(dir, f), JSON.stringify(d, null, 2) + "\n");
  const ficha = "aventura/idiomas/es.ficha.json";
  save(ficha, { ...read(ficha), mapa: read("aventura/ficha.json").mapa });
  const places = (en, es) => {
    if (!en || typeof en !== "object" || !es) return;
    for (const [k, v] of Object.entries(en)) if ((k === "x" || k === "y" || k === "z") && typeof v === "number") es[k] = v; else places(v, es[k]);
  };
  const file = "aventura/idiomas/es.entorno.disparadores.json", es = read(file);
  places(read("entorno/disparadores.json"), es);
  save(file, es);
}
