// A06-M11: the guide an AI follows from an empty folder to a running world (skills/build-a-numinia-world). Its `sh`
// blocks are taken from the page and run as written, so that the guide cannot age unnoticed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..");
const RUTA = "skills/build-a-numinia-world/SKILL.md";
const guia = readFileSync(join(RAIZ, RUTA), "utf8");
const ordenes = [...guia.matchAll(/^```sh\n([\s\S]*?)^```$/gm)].map((m) => m[1]);

const puertaLibre = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The reader's shell, without the keys or world settings of whoever runs the tests. */
const limpio = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(MOTOR_|AVENTURA_DIR|DATOS_DIR|MUNDO_DIR|ACTIVOS_DIR|SESIONES_DIR|APPS_DIR|WWW_DIR|JWT_SECRET|ADMIN_CODE)/.test(k)));

test("the guide's commands, as written, take an empty folder to a checked world that answers /status", async () => {
  assert.equal(ordenes.length, 4, "make, check, start, ask: a new `sh` block needs its place in this test");
  const [crear, comprobar, arrancar, preguntar] = ordenes;
  const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "guia-mundo-"));
  const env = { ...limpio(), HOME: tmp, WORLD: join(tmp, "world"), PORT: String(await puertaLibre()) };
  const sh = (orden: string) => spawnSync("bash", ["-ec", orden], { cwd: RAIZ, env, encoding: "utf8", timeout: 30_000 });
  let srv: ReturnType<typeof spawn> | null = null, fin: Promise<unknown> | null = null;
  try {
    const hecho = sh(crear);
    assert.equal(hecho.status, 0, hecho.stderr);
    const revisado = sh(comprobar);
    assert.equal(revisado.status, 0, revisado.stdout + revisado.stderr);
    assert.equal(JSON.parse(revisado.stdout).issues, 0);

    // its own process group: the shell and the server it starts are stopped together, whatever happens
    srv = spawn("bash", ["-ec", arrancar], { cwd: RAIZ, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    fin = new Promise((r) => srv!.once("close", r));
    let log = "";
    srv.stdout!.on("data", (d) => { log += d; }); srv.stderr!.on("data", (d) => { log += d; });
    for (let i = 0; i < 200 && !log.includes("[instancia]") && srv.exitCode === null; i++) await pausa(100);
    assert.ok(log.includes("[instancia]"), log);

    const r = sh(preguntar);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).nombre, "Blank World");
    assert.equal(srv.exitCode, null, "the answer came from the server this test started");
    assert.ok(existsSync(join(env.WORLD, "mundo.json")));

    assert.notEqual(sh(crear).status, 0, "step 1 again: a world with something in it is not overwritten");
  } finally {
    if (srv?.pid) {
      try { process.kill(-srv.pid, "SIGTERM"); } catch { /* already gone */ }
      const duro = setTimeout(() => { try { process.kill(-srv!.pid!, "SIGKILL"); } catch { /* gone */ } }, 3000);
      await fin;
      clearTimeout(duro);
    }
    rmSync(tmp, { recursive: true, force: true }); // it holds the keys the server made
  }
});

test("llms.txt links the guide, it fits one screen, its paths exist and it says what to do with the spawn height warning", () => {
  assert.ok(readFileSync(join(RAIZ, "llms.txt"), "utf8").includes(RUTA), "llms.txt links the guide");
  const lineas = guia.trimEnd().split("\n");
  assert.ok(lineas.length <= 50 && lineas.every((l) => l.length <= 170), `one screen: ${lineas.length} lines`);
  for (const m of guia.matchAll(/(?:docs|skills|packages|plantillas)\/[\w./-]*\w/g)) assert.ok(existsSync(join(RAIZ, m[0])), m[0]);
  const aviso = guia.slice(guia.indexOf("**Spawn height warning**"));
  for (const t of ["[aparicion]", "entorno/entorno.json", "`aparicion`", "`y`", "`radio`"]) assert.ok(aviso.includes(t), t);
  assert.ok(readFileSync(join(RAIZ, "packages/instance/src/suelo-elevado.ts"), "utf8").includes("[aparicion]"), "the engine still says it that way");
});
