// What the installer stages runs the example app with its own node_modules only: the sandbox (`ses`) travels with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { APPS_DEPS, stageApp } from "../tools/build-deploy.mjs";
import { carpeta } from "./util/tmp.ts";

const freePort = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });

test("the delivered app starts the example app's script, with no node_modules above it", async () => {
  const base = carpeta("deploy-apps-"), app = join(base, "app"), world = join(base, "world");
  for (let d = base; d !== dirname(d); d = dirname(d)) assert.ok(!existsSync(join(d, "node_modules")), `TMPDIR has an ancestor with node_modules: ${d}`);
  stageApp(app);
  for (const d of APPS_DEPS) assert.ok(existsSync(join(app, "node_modules", d, "LICENSE")), `${d}: licence`);
  mkdirSync(world);
  cpSync("plantillas/apps/bloque-giratorio", join(world, "apps/bloque-giratorio"), { recursive: true });

  const PORT = await freePort();
  const env = { PATH: process.env.PATH, HOME: base, TMPDIR: base, PORT: String(PORT), HOST: "127.0.0.1", MOTOR_MUNDO: world, MOTOR_HABITANTES: "no" };
  const server = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: app, env, stdio: ["ignore", "pipe", "pipe"] });
  const closed = new Promise((r) => server.once("close", r));
  let log = ""; server.stdout.on("data", (d) => { log += d; }); server.stderr.on("data", (d) => { log += d; });
  try {
    let script: { estado?: string } | undefined;
    for (let i = 0; i < 200 && server.exitCode === null && script?.estado !== "viva" && !log.includes("no arranca"); i++) {
      await new Promise((r) => setTimeout(r, 100));
      try { script = ((await (await fetch(`http://127.0.0.1:${PORT}/apps`)).json()) as { apps: { script?: { estado?: string } }[] }).apps[0]?.script; } catch { /* not listening yet */ }
    }
    assert.equal(script?.estado, "viva", log);
  } finally { server.kill("SIGTERM"); await closed; }
});
