// The QA Range is development and regression source (plantillas/qa-range): the installer does not carry it. Its themed
// zones are built from a copy (tools/qa-rebuild.mjs), and it travels as an optional world ZIP (tools/qa-zip.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stageApp } from "../tools/build-deploy.mjs";
import { buildQaZip } from "../tools/qa-zip.mjs";
import { plantillaDeArranque } from "../packages/server/src/mundo-carpeta.ts";
import { plantillas } from "../tools/funciones-motor.ts";
import { carpeta } from "./util/tmp.ts";

const PILLOW = spawnSync("python3", ["-m", "PIL"]).status === 0;
const ZONES = ["ai", "build", "games", "headset", "interface", "move", "screens", "view"];
const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const files = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1));
const freePort = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(MOTOR_|AVENTURA_DIR|DATOS_DIR|MUNDO_DIR|ACTIVOS_DIR|SESIONES_DIR|JWT_SECRET|ADMIN_CODE|WWW_DIR)/.test(k)));

test("the template itself is not zoned: district guides stay and no quest is forced into the book", () => {
  assert.ok(existsSync("plantillas/qa-range/aventura/pnj/guide-qa.json"));
  assert.ok(!readdirSync("plantillas/qa-range/aventura/pnj").some((n) => n.startsWith("zona-")));
  assert.ok(!existsSync("plantillas/qa-range/entorno/misiones.json"));
});

test("an installation without the QA Range: the delivered app carries none of it and takes it as an optional world ZIP", async () => {
  const app = carpeta("qa-app-"), path = process.env.PATH;
  process.env.PATH = ""; // nothing is generated on the way: no child process is within reach
  try { stageApp(app); } finally { process.env.PATH = path; }
  assert.ok(existsSync(join(app, "plantillas/taller/aventura/ficha.json")));
  assert.deepEqual(files(app).filter((f) => /qa-range|qa-rebuild|qa-zones|qa-zip|zona-|qa-juez|qa-aventura\.ts|qa-pruebas\.json|qa-catalog\.ts/.test(f)), []);
  assert.ok(!plantillas().some((p) => p.carpeta === "qa-range"), "the release catalogue only names what is installed");

  const zip = join(carpeta("qa-zip-out-"), "qa-range.zip");
  await buildQaZip(zip);
  const world = join(carpeta("qa-world-"), "mundo");
  mkdirSync(world);
  const PORT = await freePort();
  const env = { ...cleanEnv(), PORT: String(PORT), HOST: "127.0.0.1", MOTOR_MUNDO: world, MOTOR_HABITANTES: "no" };
  const imported = spawnSync(process.execPath, ["packages/server/src/entrada.ts", "importar"], { cwd: app, env, input: readFileSync(zip), encoding: "utf8" });
  assert.equal(imported.status, 0, imported.stderr);

  const all = files(world);
  assert.deepEqual(all.filter((f) => /(^|\/)(claves\.env|sesiones\/|sesion\.jsonl?$|subidas\.jsonl$|\.env$)/.test(f)), [], "no keys, sessions or who uploaded what");
  const quests = readdirSync(join(world, "aventura/misiones"));
  assert.equal(quests.length, 40);
  for (const n of quests) assert.match(json(join(world, "aventura/misiones", n)).titulo, /^[1-8] /, n);
  assert.deepEqual(readdirSync(join(world, "aventura/pnj")).filter((n) => n.startsWith("zona-")).sort(), ZONES.map((z) => `zona-${z}.json`));
  assert.equal(json(join(world, "entorno/misiones.json")).todas_al_entrar, true);

  // the old setting of an existing world keeps starting on the delivered app, which no longer has that template
  const server = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: app, env: { ...env, MOTOR_PLANTILLA: "qa-range" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; server.stdout.on("data", (d) => { log += d; }); server.stderr.on("data", (d) => { log += d; });
  try {
    for (let i = 0; i < 200 && !log.includes("[instancia]") && server.exitCode === null; i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(log.includes("[instancia]"), log);
    assert.doesNotMatch(log, /nace de la plantilla|no se usa|desconocida|falta el modelo|no existe/i);
    const status = await (await fetch(`http://127.0.0.1:${PORT}/status`)).json() as Record<string, unknown>;
    assert.equal(status.nombre, "QA Range");
  } finally { server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 300)); }
});

test("MOTOR_PLANTILLA=qa-range where it is not installed: refused only for a world that would be born from it", () => {
  const base = carpeta("qa-base-"), world = carpeta("qa-new-");
  cpSync("plantillas/taller", join(base, "taller"), { recursive: true });
  const fresh = plantillaDeArranque("qa-range", world, base);
  assert.ok(!fresh.ok && /ZIP/.test(fresh.error));
  mkdirSync(join(world, "datos"));
  for (const root of [world, undefined]) assert.deepEqual(plantillaDeArranque("qa-range", root, base), plantillaDeArranque(undefined, root, base));
  assert.equal(plantillaDeArranque("nope", world, base).ok, false, "a wrong name is still an error");
});

test("the stored sign drawings are the ones qa-signs.py draws today", { skip: PILLOW ? false : "python3 with Pillow draws the zone signs" }, () => {
  const [drawn, stored] = ["drawn", "stored"].map((n) => {
    const d = carpeta(`qa-signs-${n}-`);
    cpSync("plantillas/qa-range", d, { recursive: true });
    const r = spawnSync(process.execPath, ["tools/qa-rebuild.mjs", d, ...(n === "stored" ? ["--stored-signs"] : [])], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return readdirSync(join(d, "datos/activos")).sort();
  });
  assert.deepEqual(stored, drawn, "a sign changed: run qa-rebuild.mjs with --save-signs and commit the drawings"); // files are named by their sha256
});

test("qa-rebuild on a copy: one person per zone, numbered quests, evaluator questions, the whole book on entry", { skip: PILLOW ? false : "python3 with Pillow draws the zone signs" }, () => {
  const d = join(mkdtempSync(join(tmpdir(), "qa-zonas-")), "mundo");
  cpSync("plantillas/qa-range", d, { recursive: true });
  const r = spawnSync(process.execPath, ["tools/qa-rebuild.mjs", d], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /unplaced: none/);
  assert.doesNotMatch(r.stdout, /over the limits/);

  const people = readdirSync(join(d, "aventura/pnj"));
  assert.deepEqual(people.filter((n) => n.startsWith("zona-")).sort(), ZONES.map((z) => `zona-${z}.json`));
  assert.ok(!people.some((n) => n.startsWith("guide-")), "the zone people took over the guides");
  for (const n of readdirSync(join(d, "aventura/misiones"))) assert.match(json(join(d, "aventura/misiones", n)).titulo, /^[1-8] /, n);

  const judges = people.filter((n) => n.startsWith("qa-juez-"));
  assert.ok(judges.length > 0);
  for (const n of judges) assert.ok(Object.keys(json(join(d, "aventura/pnj", n)).dialogo.nodos).some((k) => k.startsWith("d-")), `${n}: difficulty question`);

  assert.equal(json(join(d, "entorno/misiones.json")).todas_al_entrar, true);
});
