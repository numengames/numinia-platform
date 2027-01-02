// The world commands of packages/cli run from what the installer copies, with no tools/ next to them (tools/build-deploy.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OPTIMIZAR_DEPS, serverPackages } from "../tools/build-deploy.mjs";

test("the installed engine makes a world, checks it and plays it", () => {
  const d = mkdtempSync(join(tmpdir(), "cli-instalado-"));
  try {
    const app = join(d, "app");
    for (const p of serverPackages()) cpSync(join("packages", p, "src"), join(app, "packages", p, "src"), { recursive: true });
    for (const f of ["features", "activos", "aventuras", "plantillas", "node_modules/ws"]) cpSync(f, join(app, f), { recursive: true });
    cpSync("package.json", join(app, "package.json"));
    for (const m of OPTIMIZAR_DEPS) cpSync(join("node_modules", m), join(app, "node_modules", m), { recursive: true, dereference: true });
    cpSync("tools/vacio/ndarray-pixels", join(app, "node_modules/ndarray-pixels"), { recursive: true });
    const correr = (orden: string, ...args: string[]) => spawnSync(process.execPath, [`packages/cli/src/${orden}.ts`, ...args], { cwd: app, encoding: "utf8", timeout: 60_000 });
    const mundo = join(d, "mundo");
    for (const [orden, args, dice] of [["nuevo-mundo", [mundo], /World made in/], ["aventura", [join(mundo, "aventura")], /Todo en orden/], ["check", [mundo], /"issues":0/], ["probar-aventura", [mundo], /COMPLETADA/]] as const) {
      const r = correr(orden, ...args);
      assert.equal(r.status, 0, `${orden}: ${r.stdout}${r.stderr}`);
      assert.match(r.stdout, dice, orden);
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});
