// A11-M8: `proponer` in the real bridge over stdio, from source and as the one-file program in an empty folder, with --aventura and without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { empaquetarPrograma } from "../tools/empaquetar-puente.mjs";
import { carpeta } from "./util/tmp.ts";

const SECRETO = "the-answer-is-marigold-7731";
const fuente = fileURLToPath(new URL("../tools/mcp-mundo.ts", import.meta.url));

/** One `proponer` call to a bridge started like an owner would start it; no world answers, the tool never enters one. */
async function pedir(programa: string, cwd: string, args: string[], ficheros: unknown): Promise<{ error: boolean; texto: string }> {
  const clave = join(cwd, "probe.clave");
  writeFileSync(clave, generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  const hijo = spawn(process.execPath, [programa, ...args], { cwd, env: { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, MUNDO_URL: "ws://127.0.0.1:9/ws", AGENTE_ID: "probe", AGENTE_CLAVE: clave } });
  try {
    let salida = "", errores = "";
    hijo.stdout.setEncoding("utf8").on("data", (t: string) => { salida += t; });
    hijo.stderr.setEncoding("utf8").on("data", (t: string) => { errores += t; });
    hijo.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "proponer", arguments: { ficheros } } })}\n`);
    for (let i = 0; i < 800; i++) {
      const m = salida.split("\n").slice(0, -1).map((l) => JSON.parse(l)).find((x) => x.id === 1);
      if (m) return { error: m.result.isError === true, texto: m.result.content[0].text };
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`no answer: ${errores}`);
  } finally { hijo.kill(); }
}

test("the bridge over stdio and the one-file program: with --aventura the diff of an existing file, without it nothing of its content", { timeout: 120_000 }, async () => {
  const mundo = carpeta("a11m8-mundo-"), vacia = carpeta("a11m8-vacia-"), programa = join(vacia, "numinia-mundo.mjs");
  cpSync(fileURLToPath(new URL("../plantillas/taller", import.meta.url)), mundo, { recursive: true });
  writeFileSync(join(mundo, "aventura/LEEME-IA.md"), `${SECRETO}\nold line\n`);
  await empaquetarPrograma({ salida: programa });
  const cambio = { "LEEME-IA.md": "new line\n" };
  for (const p of [fuente, programa]) {
    const con = await pedir(p, vacia, ["--aventura", join(mundo, "aventura")], cambio);
    assert.equal(con.error, false, con.texto);
    assert.ok(con.texto.includes("--- a/aventura/LEEME-IA.md") && con.texto.includes(`-${SECRETO}\n-old line\n+new line`), con.texto);
    const sin = await pedir(p, vacia, [], cambio);
    assert.equal(sin.error, false, sin.texto);
    assert.ok(sin.texto.includes("new file mode") && !sin.texto.includes(SECRETO) && !sin.texto.includes("old line"), sin.texto);
  }
  assert.equal(readFileSync(join(mundo, "aventura/LEEME-IA.md"), "utf8"), `${SECRETO}\nold line\n`);
});
