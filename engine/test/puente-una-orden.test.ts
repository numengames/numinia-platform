// A10-M7: one command connects an AI to a world, with no clone. The program is bundled, copied ALONE to an empty folder, and started with the
// command taken from the documents (packages/agent/README.md and the world's own /llms.txt), word for word, against a real server on a free port.
// Then what it says when something is missing, that no secret is ever written, and the card that tells whether a copy is stale. Keys are made here.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { delimiter, dirname, join } from "node:path";
import { empaquetarPrograma, empaquetarPuente, fichaDe, importsDe } from "../tools/empaquetar-puente.mjs";
import { textoLlms } from "../packages/server/src/llms-mundo.ts";
import { startServer } from "../packages/server/src/server.ts";
import chatServer from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const taller = carpetaTemporal("una-orden-"), PROGRAMA = join(taller, "numinia-mundo.mjs");
const VERSION = JSON.parse(readFileSync("package.json", "utf8")).version as string;
// only what a shell needs, and the `node` of this run: nothing of the machine's own settings gets in
const ENTORNO = { PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH}`, HOME: taller };
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const vacia = () => { const d = carpetaTemporal("vacia-"); copyFileSync(PROGRAMA, join(d, "numinia-mundo.mjs")); return d; };
const lanzar = (cwd: string, args: string[] = [], env: Record<string, string> = {}) =>
  spawnSync(process.execPath, ["numinia-mundo.mjs", ...args], { cwd, env: { ...ENTORNO, ...env }, encoding: "utf8", input: "", timeout: 20_000 });

/** The command as each document gives it. */
const ordenREADME = () => /### One command, without cloning\n[\s\S]*?```sh\n([^\n]+)\n```/.exec(readFileSync("packages/agent/README.md", "utf8"))?.[1];
const ordenLlms = (t: string) => /^- One command, .* run: `([^`]+)`$/m.exec(t)?.[1];

before(async () => { await empaquetarPrograma({ salida: PROGRAMA }); });

test("the documented command, from a folder with only the program and its settings: lists the tools and looks at a real world", { timeout: 60_000 }, async () => {
  const carpeta = vacia(), claves = join(taller, "claves"), aventura = join(taller, "aventura");
  assert.deepEqual(readdirSync(carpeta), ["numinia-mundo.mjs"], "nothing else: no node_modules, no repository");
  const nuevo = lanzar(carpeta, ["nuevo", "ayudante", "--carpeta", claves, "--nombre", "Ayudante"]);
  assert.equal(nuevo.status, 0, nuevo.stderr);
  const clave = join(claves, "ayudante.clave"), pem = readFileSync(clave, "utf8"), secreto = pem.split("\n")[1];
  assert.ok(secreto.length > 20 && !(nuevo.stdout + nuevo.stderr).includes(secreto), "making the key does not print it");
  const publica = /Clave pública: (ed25519:\S+)/.exec(nuevo.stdout)![1];
  mkdirSync(join(aventura, "agentes"), { recursive: true });
  writeFileSync(join(aventura, "agentes", "ayudante.json"), JSON.stringify({ formato: "agente@1", id: "ayudante", nombre: "Ayudante", responsable: "Prueba", clave: publica }));
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, features: [chatServer, crearObjetos()], aventura, admin: "codigo-inventado-largo", secret: "clave-inventada-larga", log: () => {}, version: "prueba" });
  try {
    const orden = ordenREADME();
    assert.ok(orden, "the README gives the command");
    assert.equal(ordenLlms(await (await fetch(`http://127.0.0.1:${srv.port}/llms.txt`)).text()), orden, "the world's /llms.txt gives the same one");
    writeFileSync(join(carpeta, "numinia-mundo.env"), `MUNDO_URL=ws://127.0.0.1:${srv.port}/ws\nAGENTE_ID=ayudante\nAGENTE_CLAVE=${clave}\n`, { mode: 0o600 });
    const hijo = spawn(orden, { shell: true, cwd: carpeta, env: ENTORNO, stdio: ["pipe", "pipe", "pipe"] });
    const salio = new Promise<void>((ok) => hijo.on("exit", () => ok()));
    let salida = "", errores = "";
    hijo.stdout.setEncoding("utf8").on("data", (t: string) => { salida += t; });
    hijo.stderr.setEncoding("utf8").on("data", (t: string) => { errores += t; });
    let n = 0;
    const pedir = async (method: string, params: unknown = {}): Promise<any> => {
      const id = ++n; hijo.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
      for (let i = 0; i < 400; i++) { const r = salida.split("\n").slice(0, -1).map((l) => JSON.parse(l)).find((m) => m.id === id); if (r) return r; await espera(25); }
      throw new Error(`no answer to ${method}: ${errores}`);
    };
    try {
      const ini = await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "prueba", version: "0" } });
      assert.equal(ini.result.serverInfo.version, VERSION, "it says which engine it comes from");
      const nombres = (await pedir("tools/list")).result.tools.map((h: { name: string }) => h.name);
      assert.deepEqual(nombres, JSON.parse(lanzar(carpeta, ["--herramientas"]).stdout).herramientas, "the list it prints is the list it serves");
      for (let i = 0; i < 400 && !(srv.metrics() as { conectados: number }).conectados; i++) await espera(25);
      let mirar: any;
      for (let i = 0; i < 100; i++) { mirar = (await pedir("tools/call", { name: "mirar", arguments: {} })).result; if (!mirar.isError) break; await espera(100); }
      assert.ok(!mirar.isError, mirar.content[0].text);
      assert.match(mirar.content[0].text, /^You are «Ayudante · IA»/);
      const esquema = (await pedir("tools/call", { name: "ver_contenido", arguments: { formato: "pnj" } })).result;
      assert.ok(!esquema.isError && esquema.content[0].text.includes("pnj@1"), "the schemas travel inside the program");
      assert.match(errores, /· [1-9]\d* modelos para colocar/, "and so does the library of models");
      assert.ok(!(salida + errores).includes(secreto), "the key is written nowhere");
    } finally { hijo.stdin.end(); await Promise.race([salio, espera(5000)]); if (hijo.exitCode === null) hijo.kill(); }
  } finally { await srv.close(); }
});

test("something missing: it says what and how to set it, in both languages, and leaves with 2", () => {
  const d = vacia(), todo = { MUNDO_URL: "ws://127.0.0.1:9/ws", AGENTE_ID: "ayudante", AGENTE_CLAVE: "/no/existe.clave" };
  for (const falta of Object.keys(todo) as (keyof typeof todo)[]) {
    const env: Record<string, string> = { ...todo }; delete env[falta];
    const r = lanzar(d, [], env);
    assert.equal(r.status, 2); assert.equal(r.stdout, "", "stdout belongs to the protocol");
    assert.match(r.stderr, new RegExp(`falta · missing ${falta}: `));
    for (const otra of Object.keys(todo)) if (otra !== falta) assert.ok(!r.stderr.includes(`missing ${otra}`), `${otra} is not missing`);
    assert.match(r.stderr, /set it in numinia-mundo\.env, next to this program/);
  }
  assert.match(lanzar(d, [], todo).stderr, /cannot read the key: it must be the PATH of a private key file \(ENOENT\)/);
});

test("an old Node is told before anything else runs", async () => {
  const d = carpetaTemporal("node-viejo-"), minimo = Number(process.versions.node.split(".")[0]) + 1;
  await empaquetarPrograma({ salida: join(d, "numinia-mundo.mjs"), nodeMinimo: minimo });
  const r = lanzar(d);
  assert.equal(r.status, 2); assert.equal(r.stdout, "");
  assert.match(r.stderr, new RegExp(`Node ${minimo} or later is needed and this is ${process.versions.node.replaceAll(".", "\\.")}: install`));
  assert.ok(!r.stderr.includes("missing"), "only that");
  const real = Number(/\d+/.exec(JSON.parse(readFileSync("package.json", "utf8")).engines.node)![0]);
  assert.ok(readFileSync(PROGRAMA, "utf8").slice(0, 400).includes(`< ${real})`), "the real program asks for the engine's own Node");
});

test("a secret in the wrong place is never repeated, and the working directory's settings are not read", () => {
  const d = vacia(), base = { MUNDO_URL: "ws://127.0.0.1:9/ws", AGENTE_ID: "ayudante" };
  const pegada = `inventada-${"Zk9".repeat(14)}`; // somebody pastes the key itself instead of its path
  const r = lanzar(d, [], { ...base, AGENTE_CLAVE: pegada });
  assert.equal(r.status, 2); assert.ok(!(r.stdout + r.stderr).includes(pegada));
  const token = `ntk_${"Q7".repeat(22).slice(0, 43)}`; // made up; without its organization it never reaches the network
  const t = lanzar(d, ["--token", token], base);
  assert.equal(t.status, 2); assert.ok(!(t.stdout + t.stderr).includes(token.slice(4)));
  const s = lanzar(d, ["--token", token], { AGENTE_ID: "ayudante", NUMINIA_URL: "http://127.0.0.1:9", AGENTE_ORG: "org" });
  assert.equal(s.status, 2); assert.match(s.stderr, /shows the token in the process list: use AGENTE_TOKEN/); assert.ok(!s.stderr.includes(token.slice(4)));
  const otra = carpetaTemporal("otra-"); writeFileSync(join(otra, "numinia-mundo.env"), "MUNDO_URL=ws://127.0.0.1:9/ws\n");
  const w = spawnSync(process.execPath, [join(d, "numinia-mundo.mjs")], { cwd: otra, env: ENTORNO, encoding: "utf8", input: "", timeout: 20_000 });
  assert.match(w.stderr, /missing MUNDO_URL/, "a file left in the working directory does not choose the world");
});

test("the card next to each bundle: engine version, tools asked to the bundle itself, and its sha256", async () => {
  const neutral = join(taller, "puente-mundo.mjs"); await empaquetarPuente({ salida: neutral });
  for (const f of [PROGRAMA, neutral]) {
    const ficha = await fichaDe(f), escrita = JSON.parse(readFileSync(f.replace(/\.mjs$/, ".json"), "utf8"));
    assert.deepEqual(escrita, ficha); assert.equal(ficha.motor, VERSION);
    assert.equal(ficha.sha256, createHash("sha256").update(readFileSync(f)).digest("hex"));
    assert.ok(ficha.herramientas.includes("mirar") && new Set(ficha.herramientas).size === ficha.herramientas.length);
  }
  const deMas = (await fichaDe(PROGRAMA)).herramientas.length - (await fichaDe(neutral)).herramientas.length;
  assert.ok(deMas > 0, "the program carries the tools the neutral bundle has no room for");
  assert.ok(importsDe(readFileSync(PROGRAMA, "utf8")).every((i) => i.startsWith("node:")), "only Node's own modules");
  assert.ok(!existsSync(join(taller, "node_modules")));
  assert.equal(ordenLlms(textoLlms({ leemeIA: null })), ordenREADME());
});
