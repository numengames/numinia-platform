// A10-M4: from a sentence to a playable world. A reference script (no model) runs the `sh` blocks of the recipe as written for
// three requests, starts each world with the server, and breaks one in five typical ways to read what the checker answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..");
const RECETA = "skills/build-a-numinia-world/from-a-sentence.md";
const receta = readFileSync(join(RAIZ, RECETA), "utf8");
const ordenes = [...receta.matchAll(/^```sh\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
const PETICIONES: Record<string, string>[] = [
  {}, // the recipe's own example: a lighthouse with a keeper
  { NAME: "El huerto de la abuela", PERSON: "Abuela Inés", THING: "La regadera de latón", QUEST: "Regar antes de que anochezca", PLACE: "El pozo", GREETING: "¿Me echas una mano con el huerto?" },
  { NAME: "Station Nine", PERSON: "Ada", THING: "Ada", QUEST: "???", PLACE: "Airlock \"B\"", GREETING: "$HOME is far; bring me `ada`." },
];

const limpio = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(MOTOR_|AVENTURA_DIR|DATOS_DIR|MUNDO_DIR|ACTIVOS_DIR|SESIONES_DIR|APPS_DIR|WWW_DIR|JWT_SECRET|ADMIN_CODE)/.test(k)));
const puertaLibre = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
const correr = (cmd: string, args: string[], env: Record<string, string | undefined> = limpio()) => new Promise<{ code: number; out: string; stdout: string }>((ok) => {
  execFile(cmd, args, { cwd: RAIZ, env, encoding: "utf8", timeout: 25_000 }, (e, stdout, stderr) => ok({ code: e ? Number(e.code ?? 1) : 0, out: stdout + stderr, stdout }));
});
const temporal = (t: { after(f: () => void): void }) => {
  const d = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "nuevo-mundo-"));
  t.after(() => rmSync(d, { recursive: true, force: true })); // it holds the keys the server made
  return d;
};

/** Start the server on the world, ask /status, stop it. Returns the name it answers and its log. */
async function arrancar(mundo: string): Promise<{ nombre: string; log: string }> {
  const port = await puertaLibre();
  const srv = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: RAIZ, env: { ...limpio(), MOTOR_MUNDO: mundo, PORT: String(port) }, stdio: ["ignore", "pipe", "pipe"] });
  const fin = new Promise((r) => srv.once("close", r));
  let log = "";
  srv.stdout.on("data", (d) => { log += d; }); srv.stderr.on("data", (d) => { log += d; });
  try {
    for (let i = 0; i < 200 && !log.includes("[instancia]") && srv.exitCode === null; i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(log.includes("[instancia]"), log);
    const estado = await (await fetch(`http://127.0.0.1:${port}/status`)).json() as { nombre: string };
    return { nombre: estado.nombre, log };
  } finally { srv.kill("SIGTERM"); await fin; }
}

test("three requests: the recipe's commands, as written, leave a world that checks, starts closed to building and can be finished", { timeout: 60_000 }, async (t) => {
  assert.equal(ordenes.length, 3, "make, check, play: a new `sh` block needs its place in this test");
  const [crear, comprobar, probar] = ordenes, tmp = temporal(t), t0 = Date.now();
  await Promise.all(PETICIONES.map(async (p, i) => {
    const mundo = join(tmp, `w${i}`), env = { ...limpio(), ...p, WORLD: mundo };
    const sh = (orden: string) => correr("bash", ["-ec", orden], env);
    const hecho = await sh(crear);
    assert.equal(hecho.code, 0, hecho.out);
    const revisado = await sh(comprobar);
    assert.equal(revisado.code, 0, revisado.out);
    assert.equal(JSON.parse(revisado.stdout).issues, 0);
    assert.equal(JSON.parse(revisado.stdout).warnings, 0, revisado.out);
    const jugado = await sh(probar);
    assert.equal(jugado.code, 0, jugado.out);
    assert.match(jugado.out, /COMPLETADA .* 3\/3 pasos/);
    const vivo = await arrancar(mundo);
    assert.equal(vivo.nombre, p.NAME ?? "The lighthouse");
    assert.match(vivo.log, /@todos no construye/, "born closed to building");
  }));
  assert.ok(Date.now() - t0 < 30_000, `${Date.now() - t0} ms`);
});

test("the scaffold never writes over a folder with something in it, nor outside the folder asked for", async (t) => {
  const tmp = temporal(t), lleno = join(tmp, "full");
  mkdirSync(lleno);
  writeFileSync(join(lleno, "mine.txt"), "mine");
  const r = await correr(process.execPath, ["tools/nuevo-mundo.ts", lleno]);
  assert.equal(r.code, 1);
  assert.match(r.out, /not empty \(mine\.txt\)/);
  assert.deepEqual(readdirSync(lleno), ["mine.txt"]);
  const hostil = await correr(process.execPath, ["tools/nuevo-mundo.ts", join(tmp, "a", "world"), "--person=../../escaped", "--thing=/etc/x", "--quest=..\\..\\q"]);
  assert.equal(hostil.code, 0, hostil.out);
  assert.deepEqual(readdirSync(tmp).sort(), ["a", "full"]);
  assert.deepEqual(readdirSync(join(tmp, "a")), ["world"]);
  assert.deepEqual(readdirSync(join(tmp, "a", "world", "aventura", "pnj")), ["escaped.json"]);
  const largo = await correr(process.execPath, ["tools/nuevo-mundo.ts", join(tmp, "long"), `--thing=${"x".repeat(200)}`]);
  assert.equal(largo.code, 1, largo.out);
  assert.ok(!existsSync(join(tmp, "long")), "nothing written when an option does not fit");
});

test("five typical mistakes say the file, the place and how to fix it", { timeout: 60_000 }, async (t) => {
  const tmp = temporal(t), base = join(tmp, "base"), F = "aventura/misiones/a-helping-hand.json";
  assert.equal((await correr(process.execPath, ["tools/nuevo-mundo.ts", base])).code, 0);
  type M = { pasos: Record<string, unknown>[] };
  const roto = (nombre: string, cambia: (m: M) => void, texto = (s: string) => s) => {
    const d = join(tmp, nombre), m = (cpSync(base, d, { recursive: true }), JSON.parse(readFileSync(join(d, F), "utf8")) as M);
    cambia(m);
    writeFileSync(join(d, F), texto(JSON.stringify(m, null, 2)));
    return d;
  };
  const casos: [string, string, RegExp][] = [
    [roto("impossible", (m) => { m.pasos.splice(1, 1); }), "pasos[1].cosa", /pon delante un paso coge/],
    [roto("person", (m) => { m.pasos[2].pnj = "nobody"; }), "pasos[2].pnj", /no hay ningún pnj «nobody» \(hay: robin\)/],
    [roto("json", () => {}, (s) => s.replace('"recompensas"', ',"recompensas"')), "", /sobra la coma/],
    [roto("key", (m) => { m.pasos[0].radius = 3; }), "pasos[0].radius", /¿quisiste decir «radio»\?/],
    [roto("far", (m) => { m.pasos[0].x = 5000; }), "pasos[0].x", /entre -2000 y 2000/],
  ];
  await Promise.all(casos.map(async ([d, at, como]) => {
    const r = await correr(process.execPath, ["packages/cli/src/check.ts", d, "--json"]);
    assert.equal(r.code, 1, r.out);
    const issues = (JSON.parse(r.stdout) as { issues: { path: string; at: string; message: string }[] }).issues;
    assert.ok(issues.some((i) => i.path === F && i.at === at && como.test(i.message)), `${d}: ${JSON.stringify(issues)}`);
  }));
  // a place nobody can reach is valid text: only playing it tells
  const alto = await correr(process.execPath, ["tools/probar-aventura.ts", roto("high", (m) => { m.pasos[0].y = 20; })]);
  assert.equal(alto.code, 1, alto.out);
  assert.match(alto.out, /aventura\/misiones\/a-helping-hand\.json: pasos\[0\] · arreglo: pon «x» y «z» en suelo libre/);
  // the same for a thing and for a person the player cannot get to
  // a thing, the person who offers the quest (it never starts) and a person only a later step needs
  for (const [fichero, paso] of [["cosas/lost-lantern.json", 1], ["pnj/robin.json", 2], ["pnj/hermit.json", 3]] as const) {
    const d = join(tmp, `far-${paso}`), f = join(d, "aventura", fichero);
    cpSync(base, d, { recursive: true });
    if (paso === 3) {
      writeFileSync(f, JSON.stringify({ formato: "pnj@1", id: "hermit", nombre: "Hermit", posicion: { x: 12, z: 12 }, radio: 3, dialogo: { entradas: [{ nodo: "a" }], nodos: { a: { texto: "Yes?", opciones: [{ texto: "Bye.", accion: { tipo: "despedir" } }] } } } }));
      const m = JSON.parse(readFileSync(join(d, F), "utf8")) as M;
      m.pasos.push({ id: "visit", tipo: "habla_con", texto: "Visit the hermit", pnj: "hermit" });
      writeFileSync(join(d, F), JSON.stringify(m));
    }
    const v = JSON.parse(readFileSync(f, "utf8")) as { posicion: { y?: number } };
    v.posicion.y = 20;
    writeFileSync(f, JSON.stringify(v));
    const r = await correr(process.execPath, ["tools/probar-aventura.ts", d]);
    assert.equal(r.code, 1, r.out);
    assert.ok(r.out.includes(`aventura/misiones/a-helping-hand.json: pasos[${paso}] · arreglo: en aventura/${fichero} pon «posicion»`), r.out);
  }
});

test("the recipe fits one page, the guide links it and its paths exist", () => {
  assert.ok(readFileSync(join(RAIZ, "skills/build-a-numinia-world/SKILL.md"), "utf8").includes(RECETA));
  const lineas = receta.trimEnd().split("\n");
  assert.ok(lineas.length <= 50 && lineas.every((l) => l.length <= 170), `one page: ${lineas.length} lines`);
  for (const m of receta.matchAll(/(?:docs|skills|packages|tools)\/[\w./-]*\w/g)) assert.ok(existsSync(join(RAIZ, m[0])), m[0]);
});
