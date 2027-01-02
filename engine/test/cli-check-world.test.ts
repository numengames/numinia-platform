// A07-M1: one command checks a whole world folder with the server's own readers. Run as a process: exit code and JSON are the contract.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { checkWorld } from "../packages/cli/src/check-world.ts";
import { alDescartar, quedan } from "../packages/feature/src/descartes.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { rolesFeature } from "../packages/server/src/roles-mundo.ts";
import { condicionesFeature } from "../packages/server/src/condiciones-puerta.ts";
import { qaAuto } from "../packages/server/src/qa-auto.ts";
import funciones from "../features/servidor.ts";
import type { ServerPart } from "../packages/feature/src/index.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const run = (folder: string) => {
  const r = spawnSync(process.execPath, ["packages/cli/src/check.ts", folder, "--json"], { encoding: "utf8", timeout: 120_000 });
  return { code: r.status, out: JSON.parse(r.stdout) as { schema: string; folder: string; files: number; manifests: number; assets: number; issues: { path: string; at: string; message: string }[] } };
};
const foto = (d: string): string => readdirSync(d, { recursive: true, encoding: "utf8" }).sort().map((n) => { const p = join(d, n), s = statSync(p); return `${n} ${s.mtimeMs} ${s.isFile() ? readFileSync(p, "base64") : ""}`; }).join("\n");

/** The audit's broken world (A07-H1) plus its silent cases (A07-H2), over a copy of the blank template. */
function roto(): string {
  const d = carpetaTemporal("check-world-");
  cpSync("plantillas/blank-world", d, { recursive: true });
  const w = (f: string, v: unknown) => writeFileSync(join(d, f), typeof v === "string" ? v : JSON.stringify(v));
  mkdirSync(join(d, "aventura", "misiones"), { recursive: true });
  w("entorno/entorno.json", { schema: "numinia-engine/entorno@7", cielo: 123 });
  w("entorno/trampolines.json", { schema: "numinia-engine/trampolines@1", trampolines: [{ id: "a", x: "no" }], sobra: 1 });
  w("entorno/puerta.json", { schema: "numinia-engine/puertas@99", lo: "que sea" });
  w("entorno/asientos.json", { schema: "numinia-engine/asientos@99", asientos: [] });
  w("entorno/lucha.json", { schema: "numinia-engine/lucha@1", criaturas: [{ id: "c1", especie: "no-existe", x: 1, y: 0, z: 1 }] });
  w("entorno/dados.json", "{roto");
  w("aventura/misiones/x.json", { schema: "numinia-engine/mision@2", id: "x" });
  w("mundo.json", { esquema: "numinia-engine/mundo@9" });
  writeFileSync(join(d, "suelto.glb"), "x");
  mkdirSync(join(d, "datos", "activos"), { recursive: true });
  w(`datos/activos/${"a".repeat(64)}.png`, "uploaded"); // covered by the world's own aventura/LICENSE.md
  return d;
}

test("check: a broken world exits 1 and names file and place of every fault, writing nothing", () => {
  const d = roto(), antes = foto(d), { code, out } = run(d);
  assert.equal(code, 1);
  assert.deepEqual(Object.keys(out), ["schema", "folder", "files", "manifests", "assets", "issues", "warnings"]);
  assert.equal(out.schema, "numinia-engine/check@1");
  for (const i of out.issues) assert.deepEqual(Object.keys(i), ["path", "at", "message"]);
  const hay = new Set(out.issues.map((i) => i.path));
  for (const f of ["entorno/entorno.json", "entorno/trampolines.json", "entorno/puerta.json", "entorno/asientos.json", "entorno/lucha.json", "entorno/dados.json", "aventura/misiones/x.json", "mundo.json", "suelto.glb"]) assert.ok(hay.has(f), `${f} missing in ${JSON.stringify(out.issues, null, 1)}`);
  assert.ok(out.issues.some((i) => i.path === "entorno/trampolines.json" && i.at === "trampolines"));
  assert.ok(![...hay].some((p) => p.startsWith("datos/")));
  assert.ok(![...hay].includes("entorno/x.json"), "an adventure file is not reported as an entorno/ one");
  assert.equal(foto(d), antes);
});

for (const p of ["art-gallery", "blank-world", "hermes", "qa-range", "tabletop-rpg-room", "taller"]) {
  test(`check: the template ${p} has no problems`, () => {
    const { code, out } = run(`plantillas/${p}`);
    assert.deepEqual(out.issues, []);
    assert.equal(code, 0);
  });
}

const copia = (plantilla: string, ficheros: Record<string, unknown>): string => {
  const d = carpetaTemporal("check-plant-");
  cpSync(`plantillas/${plantilla}`, d, { recursive: true });
  for (const [f, v] of Object.entries(ficheros)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), typeof v === "string" ? v : JSON.stringify(v)); }
  return d;
};
const s = (n: string, o: object) => ({ schema: `numinia-engine/${n}@1`, ...o });

/** AUD-06 H1: one wrong type in each of the seven entorno/ files of the blank world. */
const SIETE: Record<string, object> = {
  ancestros: { hologramas: "roto", muros: [] }, dardos: { sitios: "roto" }, entorno: { preset: 7 }, "espacio-base": { activa: "roto" },
  lucha: { criaturas: "roto" }, naturaleza: { activa: "roto" }, pesca: { sitios: "roto" },
};
test("check: the seven broken entorno/ files of the audit all come out, and the command ends in error", () => {
  const d = copia("blank-world", Object.fromEntries(Object.entries(SIETE).map(([n, o]) => [`entorno/${n}.json`, s(n, o)])));
  const { code, out } = run(d);
  assert.equal(code, 1);
  assert.deepEqual([...new Set(out.issues.map((i) => i.path))].sort(), Object.keys(SIETE).map((n) => `entorno/${n}.json`).sort());
});

/** One planted fault per kind of file a world can carry: each comes out under its own name. */
const MALO = [{ id: 7, x: "no", z: 1 }];
const ENTORNO: [string, object][] = [
  ...Object.entries(SIETE),
  ["pesca", { sitios: [{ id: 7, x: 1, z: 1 }] }], ["dardos", { sitios: [{ id: 7, x: 1, z: 1 }] }],
  ["pesca", { sitios: [{ id: "a", x: "no", z: 1 }] }], ["dardos", { sitios: [{ id: "a", x: "no", z: 1 }] }],
  ["lucha", { criaturas: [{ id: "a", especie: "x", x: "no", z: 1 }] }], ["dados", { torres: [{ id: "a", x: "no", z: 1 }] }],
  ["elementos", { elementos: [{ tipo: "fuego", x: "no", z: 1 }] }], ["elementos", { elementos: "roto" }],
  ["interacciones", { puertas: "roto", botones: [] }], ["entorno", { cielo: "roto" }],
  ["altavoces", { altavoces: "roto" }], ["asientos", { sitios: "roto" }], ["aspectos", { aspectos: "roto" }], ["avatares", { avatares: "roto" }],
  ["baculos", { sitios: "roto" }], ["burbujas", { burbujas: "roto" }], ["capsulas", { porPersona: "roto" }], ["claves", { claves: "roto" }],
  ["contadores", { contadores: "roto" }], ["derribado", { tiempoS: "roto" }], ["disparadores", { disparadores: "roto" }], ["espacios", { espacios: "roto" }],
  ["espejo", { fuente: "roto" }], ["fauna", { especies: "roto" }], ["funciones", { dardos: "roto" }], ["jetpacks", { sitios: "roto" }],
  ["lecturas", { lecturas: "roto" }], ["movedores", { movedores: "roto" }], ["sucesos", { sucesos: "roto" }], ["trampolines", { plataformas: MALO }],
  ["trepar", { activa: "roto" }], ["videos", { pantallas: "roto" }], ["voltereta", { activa: "roto" }], ["voz-ia", { activa: "roto" }], ["web", { pantallas: "roto" }],
];
test("check: a planted fault in each kind of entorno/ file is reported under that file", async () => {
  const escapan: string[] = [];
  for (const [n, o] of ENTORNO) {
    const r = await checkWorld(copia("blank-world", { [`entorno/${n}.json`]: s(n, o) }));
    if (!r.issues.some((i) => i.path === `entorno/${n}.json`)) escapan.push(`${n} ${JSON.stringify(o)} → ${JSON.stringify(r.issues)}`);
  }
  assert.deepEqual(escapan, []);
});

const RESTO: [string, unknown][] = [
  ["aventura/ficha.json", { formato: "ficha@1", tema: "roto" }], ["aventura/condiciones.json", { formato: "condiciones@1", condiciones: "roto" }],
  ["aventura/misiones/x.json", { formato: "mision@1", id: "x" }], ["aventura/objetos/x.json", { formato: "objeto@1", id: "x" }],
  ["aventura/pnj/x.json", { formato: "pnj@1", id: "x" }], ["aventura/cosas/x.json", { formato: "cosa@1", id: "x" }],
  ["aventura/secuencias/x.json", { formato: "secuencia@1", id: "x" }], ["aventura/habitantes/x.json", { formato: "habitante@1", id: "x" }],
  ["aventura/agentes/x.json", { formato: "agente@1", id: "x" }], ["aventura/escenas/x.json", { nombre: 7 }],
  ["aventura/bienes/confianza.json", { confianza: 7 }], ["aventura/bienes/confianza.json", { formato: "confianza@1", emisores: ["roto", 7] }],
  ["mundo.json", "null"], ["mundo.json", { esquema: "numinia-engine/mundo@9" }],
  ["datos/roto.json", "{roto"], ["datos/lista.json", { schema: "numinia-engine/lista@1", files: [{ file: "no-esta.txt" }] }], ["suelto.glb", "x"],
];
test("check: a planted fault in each other kind of file is reported under that file", async () => {
  const escapan: string[] = [];
  for (const [f, v] of RESTO) {
    const r = await checkWorld(copia("blank-world", { [f]: v }));
    if (!r.issues.some((i) => i.path === f)) escapan.push(`${f} → ${JSON.stringify(r.issues)}`);
  }
  assert.deepEqual(escapan, []);
});

test("check: a broken scene is not blamed on an entorno/ file that does not exist", async () => {
  const r = await checkWorld(copia("art-gallery", { "aventura/escenas/1-visita.json": { ...JSON.parse(readFileSync("plantillas/art-gallery/aventura/escenas/1-visita.json", "utf8")), nombre: 7 } }));
  assert.ok(r.issues.length > 0);
  assert.deepEqual(r.issues.filter((i) => !i.path.startsWith("aventura/")), []);
});

test("check: opens no port and no connection, in it or in the processes it starts", () => {
  const d = carpetaTemporal("check-net-"), guardia = join(d, "guardia.mjs");
  writeFileSync(guardia, 'import net from "node:net";\nimport dgram from "node:dgram";\nimport { writeSync } from "node:fs";\nconst no = (q) => function () { writeSync(2, "NETWORK " + q + "\\n"); process.exit(97); };\nnet.Server.prototype.listen = no("listen");\nnet.Socket.prototype.connect = no("connect");\ndgram.Socket.prototype.bind = no("bind");\ndgram.Socket.prototype.send = no("send");\n');
  const env = { ...process.env, NODE_OPTIONS: `--import ${guardia}` };
  const control = spawnSync(process.execPath, ["-e", 'require("node:net").createServer().listen(0)'], { env, encoding: "utf8" });
  assert.equal(control.status, 97, "the guard itself works");
  for (const p of ["qa-range", "art-gallery"]) {
    const r = spawnSync(process.execPath, ["packages/cli/src/check.ts", `plantillas/${p}`], { env, encoding: "utf8", timeout: 120_000 });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!r.stderr.includes("NETWORK"), r.stderr);
  }
});

/** Every file under datos/ a start reads: snapshot and journal of each piece that keeps something. */
const TODAS = [...funciones, ...[rolesFeature, qaAuto, condicionesFeature].map((feature) => ({ feature }) as unknown as ServerPart)];
const GUARDADOS = TODAS.filter((p) => p.feature.store || p.feature.state?.persist).map((p) => p.feature.id);
test("check: a broken save the server cannot start with ends in error under its own file, writing nothing", async () => {
  assert.ok(GUARDADOS.includes("roles") && GUARDADOS.includes("objetos"));
  const filas: [string, string][] = GUARDADOS.flatMap((id): [string, string][] => [[`datos/${id}.json`, '{"version":1,"state":7}'], [`datos/${id}.jsonl`, "null\n"]]);
  filas.push(["datos/roles.json", '{"version":1,"state":[null],"store":[null]}']);
  const escapan: string[] = [];
  for (const [f, v] of filas) {
    const d = copia("blank-world", { [f]: v }), antes = foto(d);
    assert.equal(new FileStorage(join(d, "datos")).preparar(TODAS).ok, false, `${f}: the server would start`);
    const r = await checkWorld(d);
    // qa-auto and condiciones are off here: the server starts, so their broken save only warns
    const apagada = /qa-auto|condiciones/.test(f), lista = apagada ? r.warnings : r.issues;
    if (!lista.some((i) => i.path === f && i.message.includes(apagada ? "once it is on" : "would not start"))) escapan.push(`${f} → ${JSON.stringify(lista)}`);
    assert.equal(foto(d), antes, `${f}: check wrote`);
  }
  assert.deepEqual(escapan, []);
  const { code, out } = run(copia("art-gallery", { "datos/entorno.jsonl": "null\n", "datos/objetos.json": '{"version":1,"state":7}' }));
  assert.equal(code, 1);
  assert.deepEqual([...new Set(out.issues.map((i) => i.path))].sort(), ["datos/entorno.jsonl", "datos/objetos.json"]);
});

test("check: the files of datos/ a start puts up with are not an error", async () => {
  for (const [f, v] of [["datos/sesion.jsonl", "null\n"], ["datos/activos/subidas.jsonl", "null\n{roto\n"], ["datos/activos/hashes.json", "null"]]) {
    const r = await checkWorld(copia("blank-world", { [f]: v }));
    assert.deepEqual(r.issues.filter((i) => !i.message.startsWith("invalid JSON")), [], f);
  }
});

test("discards: a very deep entry, or a listener that throws, never breaks a load", () => {
  let hondo: unknown = 1;
  for (let i = 0; i < 20_000; i++) hondo = [hondo];
  const lista = [{ id: hondo }, { id: "a".repeat(1_000_000) }, { id: "ok" }], vale = (x: { id: unknown }) => x.id === "ok";
  const dichos: string[] = [];
  try {
    assert.deepEqual(quedan("x.json", "sitios", lista, vale), [{ id: "ok" }]);
    alDescartar((d) => dichos.push(d.motivo));
    assert.deepEqual(quedan("x.json", "sitios", lista, vale), [{ id: "ok" }]);
    assert.equal(dichos.length, 2);
    assert.ok(dichos.every((m) => m.length <= 400));
    alDescartar(() => { throw new Error("listener"); });
    assert.deepEqual(quedan("x.json", "sitios", lista, vale), [{ id: "ok" }]);
  } finally { alDescartar(null); }
});

test("check: a missing model or video is reported, and a piece that fails only under its own file", async () => {
  const falta = "0".repeat(64);
  const qa = (n: string) => JSON.parse(readFileSync(`plantillas/qa-range/entorno/${n}.json`, "utf8"));
  const movedores = qa("movedores"), videos = qa("videos");
  movedores.movedores[0].modelo = falta; videos.pantallas[0].ref = `${falta}.webm`;
  const r = await checkWorld(copia("qa-range", { "entorno/movedores.json": movedores, "entorno/videos.json": videos }));
  assert.deepEqual(r.issues.map((i) => `${i.path} ${i.at}`).sort(), ["entorno/movedores.json movedores[0].modelo", "entorno/videos.json pantallas[0].ref"]);
  const d = await checkWorld(copia("blank-world", { "entorno/dardos.json": s("dardos", { sitios: [{ id: 7, x: 1, z: 1 }] }), "entorno/funciones.json": s("funciones", {}) }));
  assert.deepEqual([...new Set(d.issues.map((i) => i.path))], ["entorno/dardos.json"]);
});

test("check: says in one line what it does not cover", () => {
  const r = spawnSync(process.execPath, ["packages/cli/src/check.ts", "plantillas/blank-world"], { encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /^not covered: .*apps\/.*\n$/);
});

// A07-M1 correction 3: what the server starts with is never a problem; what stops it always is.
const mundo = (): string => { const d = carpetaTemporal("cli-mundo3-"); cpSync("plantillas/blank-world", d, { recursive: true }); return d; };
type Out = { status: number | null; issues: { path: string; message: string }[]; warnings: { path: string; message: string }[]; stderr: string };
const mira = (d: string, env: Record<string, string> = {}): Out => {
  const p = spawnSync(process.execPath, ["packages/cli/src/check.ts", d, "--json"], { encoding: "utf8", timeout: 120_000, env: { ...process.env, ...env } });
  let j = { issues: [], warnings: [] };
  try { j = JSON.parse(p.stdout); } catch { assert.fail(`no report: ${p.stderr.slice(-400)}`); }
  return { status: p.status, stderr: p.stderr, issues: j.issues, warnings: j.warnings ?? [] };
};

test("check world: a model and a video in an app's assets/ are served, so they exist", () => {
  const d = mundo();
  cpSync("plantillas/apps/bloque-giratorio", join(d, "apps", "bloque-giratorio"), { recursive: true });
  const glb = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588";
  const app = JSON.parse(readFileSync(join(d, "apps", "bloque-giratorio", "app.json"), "utf8"));
  const video = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from("not really a video but it starts like one: webm")]), sha = createHash("sha256").update(video).digest("hex");
  app.activos.push({ archivo: `${sha}.webm`, licencia: "CC0-1.0" });
  writeFileSync(join(d, "apps", "bloque-giratorio", "assets", `${sha}.webm`), video);
  writeFileSync(join(d, "apps", "bloque-giratorio", "app.json"), JSON.stringify(app));
  writeFileSync(join(d, "entorno", "movedores.json"), JSON.stringify({ schema: "numinia-engine/movedores@1", movedores: [{ tipo: "vaiven", id: "p", nombre: "plataforma", modelo: glb, ax: 0, ay: 0, az: 0, bx: 4, by: 0, bz: 0, duracion: 4, espera: 2 }] }));
  writeFileSync(join(d, "entorno", "videos.json"), JSON.stringify({ schema: "numinia-engine/videos@1", pantallas: [{ ...JSON.parse(readFileSync("plantillas/qa-range/entorno/videos.json", "utf8")).pantallas[0], proveedor: "local", ref: `${sha}.webm` }] }));
  const o = mira(d);
  assert.deepEqual(o.issues, []);
  assert.equal(o.status, 0);
});

test("check world: an aventura or entorno that is an empty file is told, never thrown", () => {
  for (const n of ["aventura", "entorno"]) {
    const d = mundo();
    rmSync(join(d, n), { recursive: true });
    writeFileSync(join(d, n), "");
    const o = mira(d);
    assert.equal(o.status, 0, JSON.stringify(o.issues));
    assert.ok(o.warnings.some((w) => w.path === n && /expected a folder/.test(w.message)), JSON.stringify(o.warnings));
  }
});

test("check world: a folder where the start reads a file, or a file where it reads a folder, is named", () => {
  for (const [rel, carpeta] of [["datos", false], ["datos/activos", false], ["mundo.json", true], ["claves.env", true]] as const) {
    const d = mundo();
    rmSync(join(d, rel), { recursive: true, force: true });
    if (carpeta) mkdirSync(join(d, rel), { recursive: true });
    else { mkdirSync(join(d, rel, ".."), { recursive: true }); writeFileSync(join(d, rel), ""); }
    const o = mira(d, { MOTOR_SECRET: "", JWT_SECRET: "", MOTOR_ADMIN: "", ADMIN_CODE: "" });
    assert.equal(o.status, 1, rel);
    assert.ok(o.issues.some((i) => i.path === rel && /would not start/.test(i.message)), `${rel}: ${JSON.stringify(o.issues)}`);
  }
});

test("check world: a broken save of a switched-off piece warns; with the switch on it is a problem", () => {
  const d = mundo();
  mkdirSync(join(d, "datos"), { recursive: true });
  for (const p of ["qa-auto", "condiciones"]) writeFileSync(join(d, "datos", `${p}.json`), "{roto");
  const off = mira(d, { MOTOR_QA: "", MOTOR_CONDICIONES_PUERTA: "", MOTOR_CONDICIONES_FUENTE: "" });
  assert.equal(off.status, 0, JSON.stringify(off.issues));
  assert.deepEqual(off.warnings.map((w) => w.path).sort(), ["datos/condiciones.json", "datos/qa-auto.json"]);
  assert.ok(off.warnings.every((w) => /once it is on/.test(w.message)));
  const on = mira(d, { MOTOR_QA: "1", MOTOR_CONDICIONES_PUERTA: "si" });
  assert.equal(on.status, 1);
  assert.deepEqual(on.issues.map((i) => i.path).sort(), ["datos/condiciones.json", "datos/qa-auto.json"]);
});

test("check world: aventura/idiomas/ is covered, so the not-covered line does not list it", () => {
  const d = mundo();
  mkdirSync(join(d, "aventura", "idiomas"), { recursive: true });
  writeFileSync(join(d, "aventura", "idiomas", "es.ficha.json"), "{roto");
  const o = mira(d);
  assert.ok(o.issues.some((i) => i.path.startsWith("aventura/idiomas/")));
  assert.match(o.stderr, /^not covered: /m);
  assert.doesNotMatch(o.stderr, /idiomas/);
});

test("check world: what an unreadable folder leaves missing only warns, the server starts without it", () => {
  for (const n of ["aventura/misiones", "aventura/pnj", "entorno"]) {
    const d = carpetaTemporal("cli-mundo3-");
    cpSync("plantillas/qa-range", d, { recursive: true });
    rmSync(join(d, n), { recursive: true });
    writeFileSync(join(d, n), "");
    const o = mira(d);
    assert.deepEqual(o.issues, [], n);
    assert.ok(o.warnings.some((w) => w.path === n), n);
  }
});
