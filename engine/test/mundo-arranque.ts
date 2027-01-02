// Shared by compat-mundos.test.ts and mundo-windows.test.ts: the world's server and its tools as real processes, the
// way an installed copy runs them (packages/server/src/entrada.ts), with no shell and no POSIX-only paths or signals.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { webSocketClient } from "../packages/net/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";

export const RAIZ = fileURLToPath(new URL("../", import.meta.url));
export const COMPAT = fileURLToPath(new URL("compat/", import.meta.url));
export const ADMIN = "throwaway-test-admin-code";
export const SECRET = "throwaway-test-secret-0001";
export const carpeta = (p: string): string => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const ENTRADA = join(RAIZ, "packages", "server", "src", "entrada.ts");

/** The environment of one world: nothing of the machine's own engine settings leaks in. */
export function entorno(mundo: string): NodeJS.ProcessEnv {
  const limpio = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(MOTOR_|ENGINE_|AVENTURA_|ENTORNO_|DATOS_DIR|JWT_SECRET|ADMIN_CODE|WWW_DIR|INVOCATION_ID)/i.test(k)));
  return { ...limpio, PORT: "0", HOST: "127.0.0.1", STATS_MS: "60000", MOTOR_MUNDO: mundo, MOTOR_SECRET: SECRET, MOTOR_ADMIN: ADMIN, MOTOR_REINICIO: "salir" };
}

export function importar(mundo: string, zip: Uint8Array): string {
  const r = spawnSync(process.execPath, [ENTRADA, "importar"], { input: zip, env: entorno(mundo), encoding: "utf8", timeout: 60_000 });
  assert.equal(r.status, 0, `importar failed:\n${r.stderr}`);
  return r.stdout;
}

export async function hasta(f: () => unknown, que: () => string, ms = 30_000): Promise<void> {
  const fin = Date.now() + ms;
  while (!f()) { assert.ok(Date.now() < fin, que()); await new Promise((r) => setTimeout(r, 20)); }
}

export async function arrancar(mundo: string) {
  let log = "";
  const p = spawn(process.execPath, [ENTRADA], { cwd: RAIZ, env: entorno(mundo), stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (d) => { log += d; });
  p.stderr.on("data", (d) => { log += d; });
  let codigo: number | null | undefined;
  const salida = new Promise<number | null>((r) => p.once("exit", (c) => { codigo = c; r(c); }));
  const puerto = () => Number(/\[instancia\] ws:\/\/127\.0\.0\.1:(\d+)/.exec(log)?.[1] ?? 0);
  await hasta(() => puerto() || codigo !== undefined, () => `the server did not start:\n${log}`);
  assert.ok(puerto(), `the server left with ${codigo}:\n${log}`);
  return {
    url: `http://127.0.0.1:${puerto()}`,
    log: () => log,
    salida,
    async parar() { p.kill(); await salida; },
  };
}

/** A visitor who walks in (with a token of an earlier visit, if given) and receives the world's state. */
export async function entrar(url: string, token: string | null = null) {
  const t = webSocketClient(url.replace("http", "ws"));
  const s = new ClientSession(t, { identity: { load: () => token, save: (x) => { token = x; } } });
  await t.opened;
  await hasta(() => !!s.who && !!token && !!s.features.catalog, () => "no welcome from the server");
  return { s, token: () => token!, state: (f: string) => s.features.stateOf(f), close: () => t.close() };
}
