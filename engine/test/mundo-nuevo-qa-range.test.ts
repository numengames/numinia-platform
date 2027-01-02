// QA Range · a TYPE of world (plantillas/qa-range), chosen by name with MOTOR_PLANTILLA. A ruler, not a game: a movement
// course, a parkour circuit, a colour wall, materials, contrast floors and distance posts, all written by
// tools/plantilla-qa-range.mjs (own work, CC0, deterministic). Its words are English with the Spanish sheet as a file.
// The movement pieces collide by their triangles (`colision: malla`): this test walks them with the real sim, so a
// change that walls them in again (their box counted as a solid) fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { carpetaMundo, esMundoNuevo, PLANTILLAS, plantillaPorNombre, sembrar } from "../packages/server/src/mundo-carpeta.ts";
import { leerFicha } from "../packages/server/src/aventura.ts";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { createSim, spawnAvatar, step, setMesh, setSolids, setBody, solidsFrom, BTN_JUMP, BTN_RUN } from "../packages/sim/src/index.ts";
import { fx, fxToFloat } from "../packages/core/src/index.ts";

import { objetos as objetosFeature } from "../features/objetos/feature.ts";
import { defineSchema, validate } from "../packages/schema/src/index.ts";
import { carpeta } from "./util/tmp.ts";

test("the server accepts every placed object in the range", () => {
  assert.ok(objetosFeature.state);
  const schema = defineSchema("objetos.state", objetosFeature.version, objetosFeature.state.fields);
  for (const [id, value] of objetos()) {
    const result = validate(schema, value);
    assert.ok(result.ok, `${id}: ${JSON.stringify(result.ok ? [] : result.issues)}`);
  }
});

const todos = (d: string) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(d.length + 1)).sort();
const QA = plantillaPorNombre("qa-range");
const ruta = (): string => { assert.ok(QA.ok, "plantillas/qa-range exists"); return QA.ok ? QA.ruta : ""; };
const SPANISH = /[áéíóúñ¿¡]/;
/** Files that carry both languages by design (their own {es, en} words): the English check skips them. */
const BILINGUES = new Set(["entorno/lecturas.json", "entorno/videos.json", "entorno/claves.json"]);
const biblioteca = new Set((JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")) as { modelos: { modelo: string }[] }).modelos.map((m) => m.modelo));
const objetos = (): [string, Record<string, unknown>][] => {
  const vivos = new Map<string, Record<string, unknown>>();
  for (const l of readFileSync(join(ruta(), "datos", "objetos.jsonl"), "utf8").split("\n").filter(Boolean)) {
    const e = JSON.parse(l) as { op: string; key: string; value?: Record<string, unknown> };
    if (e.op === "s" && e.value) vivos.set(e.key, e.value); else if (e.op === "d") vivos.delete(e.key);
  }
  return [...vivos];
};

test("MOTOR_PLANTILLA=qa-range resolves; the default is still the Taller", () => {
  assert.ok(QA.ok); if (QA.ok) assert.equal(QA.ruta, join(PLANTILLAS, "qa-range"));
  const d = plantillaPorNombre(undefined); assert.ok(d.ok); if (d.ok) assert.equal(d.nombre, "taller");
});

test("a new folder is born with the whole range: sheet, environment and the built pieces with their files", () => {
  const c = carpetaMundo(join(carpeta("pv-qa-"), "mundo")), log: string[] = [];
  assert.equal(esMundoNuevo(c), true);
  assert.equal(sembrar(c, (l) => log.push(l), undefined, ruta(), "qa-range"), true);
  assert.deepEqual(todos(c.raiz), todos(ruta()).filter((x) => x !== "REUSE.toml"), "the folder is the template, file for file");
  assert.match(log.join("\n"), /nace de la plantilla «qa-range»/);
  assert.equal(readdirSync(c.activos).length, 45 + 8, "the Mars auditorium (5 models, 3 sign pictures) + 7 models (course, parkour, colour wall, materials, floors, posts, ground marks) + 25 sign pictures (9 + 16 of CAM1: eleven place signs and five signposts round the plaza) + the demo clip and its poster + five things to pick up (the big crate among them) + the speaker's ambient loop; CAM2 swaps the ground marks and the west signpost and adds the guardian's sign (+1); the dice, mechanisms and directing places add their signs (+3); the resident's corner adds its own (+1)");
});

test("the generator is the source: running it again writes the same bytes", () => {
  const antes = todos(ruta()).map((f) => [f, createHash("sha256").update(readFileSync(join(ruta(), f))).digest("hex")]);
  const r = spawnSync(process.execPath, ["tools/plantilla-qa-range.mjs"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(todos(ruta()).map((f) => [f, createHash("sha256").update(readFileSync(join(ruta(), f))).digest("hex")]), antes);
});

test("every file is named by its own sha256; every object points at a file that is there or at the house library", () => {
  const activos = join(ruta(), "datos", "activos"), hay = new Set<string>();
  for (const f of readdirSync(activos)) { assert.equal(createHash("sha256").update(readFileSync(join(activos, f))).digest("hex"), f.replace(/\.\w+$/, ""), f); hay.add(f.replace(/\.\w+$/, "")); }
  const vivos = objetos();
  assert.equal(vivos.length, 76 + 73, "the 73 pieces of the Mars auditorium + 7 range models + 9 library figures and lanterns + 30 signs (9 + 16 of CAM1 + the guardian's of CAM2 + the dice, mechanisms and directing places' + the resident's corner) + the three hidden walkway pieces of the demo + the four blocks of the climbing yard + the five smiles of the round figures + the sixteen fabric swatches (TEX1) + the dice tower and its tray table");
  for (const [, o] of vivos) assert.ok(hay.has(String(o.modelo)) || biblioteca.has(String(o.modelo)), `${String(o.nombre)}: its model is in datos/activos or the library`);
  for (const [, o] of vivos) { assert.doesNotMatch(String(o.nombre), SPANISH); assert.ok(Buffer.byteLength(String(o.nombre)) <= 60, String(o.nombre)); assert.equal(o.fijado, true, `${String(o.nombre)} is pinned`); }
  assert.deepEqual(vivos.filter(([, o]) => o.colision === "malla").map(([, o]) => String(o.nombre).split(":")[0]), ["Movement course", "Parkour circuit"]);
});

test("CAM1: every judge of the range has a sign within 8 m, and the plaza has a signpost for each way out", () => {
  const vivos = objetos(), letreros = vivos.filter(([, o]) => o.tipo === "imagen").map(([, o]) => ({ nombre: String(o.nombre), x: Number(o.x), z: Number(o.z) }));
  const jueces = JSON.parse(readFileSync(join(ruta(), "aventura", "qa-puestos.json"), "utf8")) as Record<string, { x: number; z: number }>;
  assert.ok(Object.keys(jueces).length >= 14, "the judges are listed");
  for (const [juez, p] of Object.entries(jueces)) {
    const cerca = Math.min(...letreros.map((l) => Math.hypot(l.x - p.x, l.z - p.z)));
    assert.ok(cerca <= 8, `${juez}: the nearest sign is ${cerca.toFixed(1)} m away`);
  }
  const mojones = letreros.filter((l) => l.nombre.startsWith("Signpost ") && !l.nombre.includes("all districts"));
  assert.deepEqual(mojones.map((l) => l.nombre.split(":")[0]).sort(), ["Signpost east", "Signpost north", "Signpost north-east", "Signpost south", "Signpost west"]);
  for (const l of mojones) assert.ok(Math.hypot(l.x, l.z) > 10 && Math.hypot(l.x, l.z) < 20, `${l.nombre} stands on the rim of the plaza`);
});

test("CAM2: the guardian has a warning sign outside its sight, the fabric row stands clear of the signposts, and the sheet names every place on the map", () => {
  const vivos = objetos(), cosas = vivos.map(([, o]) => o);
  const lucha = JSON.parse(readFileSync(join(ruta(), "entorno", "lucha.json"), "utf8")) as { criaturas: { id: string; x: number; z: number }[] };
  const g = lucha.criaturas.find((c) => c.id === "guardian-1");
  assert.ok(g, "the guardian is in the template");
  const cartel = cosas.find((o) => o.nombre === "Sign: guardian");
  assert.ok(cartel, "a sign for the guardian");
  const d = Math.hypot(Number(cartel.x) - g.x, Number(cartel.z) - g.z);
  assert.ok(d > 9.5 && d < 14, `the sign stands ${d.toFixed(1)} m from the guardian: outside the 9 m it sees, close enough to read it`);
  // the cloth row used to stand between the arrival spot and the south signpost (z 7 to 9); nothing of it may be nearer than the signposts' rim
  for (const o of cosas.filter((x) => x.tela)) assert.ok(Number(o.z) > 14 && Math.abs(Number(o.x) - 5) < 8, `${String(o.nombre)} stands behind the signposts, out of the way of the games path`);
  const f = leerFicha(join(ruta(), "aventura")); assert.deepEqual(f.problemas, []);
  const mapa = (f.ficha as unknown as { mapa?: { puntos: { nombre: { en: string; es: string }; tipo: string; x: number; z: number }[] } }).mapa;
  assert.ok(mapa && mapa.puntos.length >= 18, "every district and every other place is on the map");
  for (const p of mapa.puntos) { // MAP2: every name in both languages
    assert.ok(Buffer.byteLength(p.nombre.en) <= 60 && Buffer.byteLength(p.nombre.es) <= 60, p.nombre.en); assert.doesNotMatch(p.nombre.en, SPANISH);
    assert.ok(p.nombre.es.length > 0, `${p.nombre.en} has a Spanish name`);
  }
  assert.match(readFileSync("apps/plaza/main.ts", "utf8"), /montarMapaPuerta\(\{[^\n]*mundo: estado\?\.mapa/, "the page hands the world's declared points (/status `mapa`) to the map; without it the map never drew them");
  for (const n of ["MOVEMENT", "GUARDIAN", "PLATFORMS", "EDITING", "FLIGHT"]) assert.ok(mapa.puntos.some((p) => p.nombre.en.startsWith(n)), `${n} is on the map`);
});

test("the sheet: English name and words, semantic version, creator Numen Games, owner pending; the Spanish sheet is a file", () => {
  const f = leerFicha(join(ruta(), "aventura")); assert.deepEqual(f.problemas, []);
  assert.equal(f.ficha?.nombre, "QA Range");
  assert.match(String(f.ficha?.version), /^\d+\.\d+\.\d+$/);
  assert.equal(f.ficha?.creador, "Numen Games"); assert.equal(f.ficha?.dueno, "pending");
  for (const x of todos(ruta()).filter((x) => !x.startsWith("aventura/idiomas/") && !x.endsWith(".glb") && !x.endsWith(".webm") && !x.endsWith(".ogg") && !x.endsWith(".png") && !BILINGUES.has(x))) assert.doesNotMatch(readFileSync(join(ruta(), x), "utf8"), SPANISH, `${x} is English`);
  assert.equal(JSON.parse(readFileSync(join(ruta(), "aventura", "idiomas", "es.ficha.json"), "utf8")).nombre, "Campo de pruebas");
  assert.match(readFileSync(join(ruta(), "aventura", "LICENSE.md"), "utf8"), /CC0 1\.0 Universal/);
  assert.match(readFileSync(join(ruta(), "REUSE.toml"), "utf8"), /CC0-1\.0/);
});

test("the CLI an author uses accepts the shipped template", () => {
  const cli = spawnSync(process.execPath, ["tools/aventura.ts", join(ruta(), "aventura")], { encoding: "utf8" });
  assert.equal(cli.status, 0, cli.stdout + cli.stderr); assert.match(cli.stdout, /Todo en orden/);
});

test("with the real sim, every stair and ramp of the course is climbed and a 1 m ledge is reached with one jump", async () => {
  const vivos = objetos();
  const bvh = await construirMalla((h, ext) => { try { return new Uint8Array(readFileSync(join(ruta(), "datos", "activos", `${h}.${ext}`))); } catch { return null; } })(vivos);
  assert.ok(bvh, "the two malla pieces build the world mesh");
  const solidos = solidsFrom(vivos);
  assert.equal(solidos.length / 6, 10 + 64, "only the 64 blocks of the Mars auditorium, the colour wall, the materials, the two hidden walkway slabs, the four climbing-yard blocks and the dice tower with its tray table are boxes: a malla piece is not walled in by its box");
  const anda = (x: number, z: number, botones: (t: number) => number, mx = 0, mz = -127) => {
    const s = createSim(2, 1), e = spawnAvatar(s, 0); setMesh(s, bvh); setSolids(s, solidos);
    setBody(s, e, { x: fx(x), y: 0, z: fx(z), vy: 0, air: 0, buf: 0 });
    let max = 0;
    for (let t = 0; t < 300; t++) { step(s, new Int32Array([e, mx, mz, botones(t)])); max = Math.max(max, fxToFloat(s.tf.cols.y[e])); }
    return max;
  };
  [0.6, 1.08, 1.5, 2.1].forEach((top, i) => assert.ok(anda(-40 - i * 2.6 + 0.8, -1, () => 0) >= top - 0.02, `stairs ${i + 1} climbed to ${top} m`));
  [15, 25, 35, 45].forEach((g, i) => assert.ok(anda(-40 - (4 + i) * 2.6 + 0.8, -1, () => 0) >= 1.48, `ramp ${g} deg climbed`));
  // a 1 m ledge: one jump at a run gets you on top
  assert.ok(anda(-40 - 1 * 2.6 + 0.8, 6, (t) => BTN_RUN | (t === 2 ? BTN_JUMP : 0)) >= 0.98, "a 1 m ledge with one jump");
});

const puertaLibre = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
const limpio = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(MOTOR_|AVENTURA_DIR|DATOS_DIR|MUNDO_DIR|ACTIVOS_DIR|SESIONES_DIR|JWT_SECRET|ADMIN_CODE)/.test(k)));

test("the real server with MOTOR_PLANTILLA=qa-range on a fresh folder starts the range, English, nothing refused", async () => {
  const raiz = join(carpeta("pv-qa-srv-"), "mundo"), PORT = await puertaLibre();
  const srv = spawn(process.execPath, ["packages/server/src/main.ts"], { env: { ...limpio(), PORT: String(PORT), HOST: "127.0.0.1", MOTOR_MUNDO: raiz, MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; srv.stdout.on("data", (d) => { log += d; }); srv.stderr.on("data", (d) => { log += d; });
  try {
    for (let i = 0; i < 200 && !log.includes("[instancia]"); i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(log.includes("[instancia]"), log);
    for (const re of [/nace de la plantilla «qa-range»/, /\[ficha\] el mundo se llama «QA Range»/]) assert.match(log, re);
    assert.doesNotMatch(log, /sin ficha|no se usa|problema|desconocida|clave desconocida|falta el modelo|no existe/i, "no file of the template is refused by the engine");
    const st = await (await fetch(`http://127.0.0.1:${PORT}/status`)).json() as Record<string, unknown>;
    assert.equal(st.nombre, "QA Range");
    assert.ok(existsSync(join(raiz, "datos", "objetos.jsonl")));
  } finally { srv.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 300)); }
});
