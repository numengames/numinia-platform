// For the screen-sharing legs: their own engine server, on a spare port, with a throwaway world whose setting «who may share» is
// «everyone» (the default, moderators only, would leave the guests of these legs with a private window).
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RAIZ = new URL("../", import.meta.url).pathname;

export async function mundoAbierto(base) {
  const puerto = await new Promise((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const dir = mkdtempSync(join(tmpdir(), "e2e-compartir-"));
  mkdirSync(join(dir, "aventura"));
  writeFileSync(join(dir, "aventura", "ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "Mundo", compartir: "todos" }));
  const servidor = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: RAIZ, stdio: "ignore", env: { ...process.env, PORT: String(puerto), MOTOR_CONSTRUIR: "todos", DATOS_DIR: join(dir, "datos"), SESIONES_DIR: join(dir, "sesiones"), AVENTURA_DIR: join(dir, "aventura") } });
  process.on("exit", () => servidor.kill());
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${puerto}/health`)).ok) break; } catch { /* not yet */ } await new Promise((ok) => setTimeout(ok, 250)); }
  const url = new URL(base);
  url.searchParams.set("server", `ws://127.0.0.1:${puerto}`);
  return { url: url.href, cerrar: () => servidor.kill() };
}
