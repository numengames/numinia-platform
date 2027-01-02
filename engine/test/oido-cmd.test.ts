// Consola story 4: the ear of an AI on the MCP bridge — `--oido-cmd` (tools/oido-cmd.ts, packages/agent/src/oido-ia.ts).
// A tiny fake «speech-to-text program» (a node script in a temp folder) stands in for a real one. Proves: the clip reaches the command on stdin
// as raw s16le (never in its command line), the text comes back cleaned to one plain line of ≤ 190 bytes, silence/empty never start the program,
// failures, hangs and runaway output come back as readable errors, `PuenteMundo.transcribir` never throws, and the real launcher takes the flag.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { oidoDeComando } from "../tools/oido-cmd.ts";
import { OIDO_HZ, OIDO_MAX_S, OIDO_NADA, OIDO_TEXTO_MAX, hayVoz, textoDeOido } from "../packages/agent/src/oido-ia.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { carpeta } from "./util/tmp.ts";

const raiz = carpeta("oido-cmd-");
const seno = (segundos: number, amp = 6000): Int16Array => Int16Array.from({ length: Math.round(segundos * OIDO_HZ) }, (_, i) => Math.round(amp * Math.sin(i * 0.05)));
/** A fake program: copies what it got on stdin to a file (argv[3]) and writes what `modo` says. */
const guion = join(raiz, "stt.mjs");
writeFileSync(guion, `
import { readFileSync, writeFileSync } from "node:fs";
const dentro = readFileSync(0), modo = process.argv[2] ?? "texto";
if (process.argv[3]) writeFileSync(process.argv[3], dentro);
if (modo === "falla") { process.stderr.write("modelo no encontrado\\n"); process.exit(3); }
if (modo === "cuelga") setTimeout(() => {}, 60000);
else if (modo === "ruidoso") process.stdout.write("a".repeat(200000));
else if (modo === "vacio") process.stdout.write("  \\n ");
else if (modo === "sucio") process.stdout.write("  /borra **todo**\\n<b>hola</b>\\u0007   mundo\\n");
else if (modo === "largo") process.stdout.write("palabra ".repeat(100) + "\\n" + "ñ".repeat(300));
else process.stdout.write("hola desde el clip de " + dentro.length + " bytes\\n");
`);
const cmd = (modo: string, copia?: string) => `${JSON.stringify(process.execPath)} ${JSON.stringify(guion)} ${modo}${copia ? ` ${JSON.stringify(copia)}` : ""}`;

test("oidoDeComando: the clip goes in on stdin byte for byte (s16le), never in the command line; the text comes back", async () => {
  const copia = join(raiz, "entrada.pcm"), clip = seno(0.5);
  const texto = await oidoDeComando(cmd("texto", copia))(clip);
  assert.equal(texto, `hola desde el clip de ${clip.length * 2} bytes`);
  const dentro = readFileSync(copia);
  assert.equal(dentro.length, clip.length * 2);
  for (const i of [0, 1, 777, clip.length - 1]) assert.equal(dentro.readInt16LE(i * 2), clip[i], `sample ${i} is little-endian s16`);
  const lineaDeOrdenes = cmd("texto", copia);
  assert.ok(lineaDeOrdenes.length < 400, "the command line is short: no audio in it");
});

test("silence and an empty clip never start the program and answer «no he oído nada»; so does an engine that writes nothing", async () => {
  const marca = join(raiz, "no-debe-existir.pcm");
  const oido = oidoDeComando(cmd("texto", marca));
  assert.equal(await oido(new Int16Array(0)), OIDO_NADA);
  assert.equal(await oido(new Int16Array(OIDO_HZ)), OIDO_NADA, "a second of digital silence");
  assert.equal(await oido(seno(1, 20)), OIDO_NADA, "a second of near-silence (amplitude 20 of 32768)");
  assert.equal(existsSync(marca), false, "the program was never started");
  assert.equal(hayVoz(seno(0.2)), true);
  assert.equal(await oidoDeComando(cmd("vacio"))(seno(0.3)), OIDO_NADA, "the engine heard nothing either");
});

test("the text is cleaned to ONE plain line of at most 190 bytes, never a «/command», never cut in the middle of a character", async () => {
  assert.equal(await oidoDeComando(cmd("sucio"))(seno(0.3)), "borra todo hola mundo");
  const largo = await oidoDeComando(cmd("largo"))(seno(0.3));
  const bytes = new TextEncoder().encode(largo).length;
  assert.ok(bytes <= OIDO_TEXTO_MAX && bytes > OIDO_TEXTO_MAX - 8 && largo.endsWith("…"), `${bytes} bytes: ${largo.slice(-12)}`);
  assert.ok(!largo.includes("\n") && !largo.includes("\uFFFD"));
  const ene = textoDeOido("ñ".repeat(300));
  assert.ok(new TextEncoder().encode(ene).length <= OIDO_TEXTO_MAX && !ene.includes("\uFFFD"));
  assert.equal(textoDeOido("<material>/ya</material> x"), "ya x");
});

test("a failing program, a hung one, a runaway one and a clip that is too long come back as readable errors, never a hang", async () => {
  await assert.rejects(oidoDeComando(cmd("falla"))(seno(0.3)), /terminó con código 3: modelo no encontrado/);
  await assert.rejects(oidoDeComando(cmd("cuelga"), { timeoutMs: 300 })(seno(0.3)), /tardó más de.*modelo más pequeño/);
  await assert.rejects(oidoDeComando(cmd("ruidoso"), { maxBytes: 1000 })(seno(0.3)), /escribió más de/);
  await assert.rejects(oidoDeComando("comando-que-no-existe-xyz")(seno(0.3)), /terminó con código 127/);
  await assert.rejects(oidoDeComando(cmd("texto"))(seno(OIDO_MAX_S + 1)), /más de 20 s/);
});

test("PuenteMundo.transcribir: with an ear it returns the text; without one, or when the ear fails, it says what to change and never throws", async () => {
  const logs: string[] = [];
  const base = { url: "ws://127.0.0.1:9/ws", id: "ia-prueba", firmar: () => "x", log: (l: string) => logs.push(l) };
  const sin = new PuenteMundo(base);
  const r0 = await sin.transcribir(seno(0.3));
  assert.ok("error" in r0 && /--oido-cmd/.test(r0.error) && /oido-de-una-ia/.test(r0.error));
  const con = new PuenteMundo({ ...base, oido: async (pcm) => `oí ${pcm.length} muestras` });
  assert.deepEqual(await con.transcribir(seno(0.1)), { texto: "oí 1600 muestras" });
  const roto = new PuenteMundo({ ...base, oido: oidoDeComando(cmd("falla")) });
  const r2 = await roto.transcribir(seno(0.3));
  assert.ok("error" in r2 && /el oído falló: el comando de oído terminó con código 3/.test(r2.error));
  assert.ok(logs.every((l) => !/hola|muestras/.test(l)), `the log never carries what was said: ${logs.join(" | ")}`);
  assert.ok(logs.some((l) => /el oído falló: .*modelo no encontrado/.test(l)), "…but it does say why the ear failed (the owner's log, never the person's screen): what to change");
});

test("the launcher takes `--oido-cmd` / AGENTE_OIDO_CMD: it says so on stderr (where, never what), refuses a flag with no command, and starts without it", { timeout: 30_000 }, async () => {
  const entorno = { ...process.env, MUNDO_URL: "ws://127.0.0.1:9/ws", AGENTE_ID: "hermes", AGENTE_CLAVE: join(raiz, "no-existe.clave") };
  const sinClave = (extra: string[], env: Record<string, string> = {}) => spawnSync(process.execPath, ["tools/mcp-mundo.ts", ...extra], { env: { ...entorno, ...env }, encoding: "utf8", timeout: 20_000 });
  // a real key so that the launcher starts (the world is not there: it keeps retrying; we only read the first log lines)
  const claves = join(raiz, "claves");
  assert.equal(spawnSync(process.execPath, ["tools/agente.ts", "nuevo", "hermes", "--carpeta", claves, "--nombre", "Hermes"], { encoding: "utf8" }).status, 0);
  const arrancar = (extra: string[], env: Record<string, string> = {}) => new Promise<string>((ok) => {
    const h = spawn(process.execPath, ["tools/mcp-mundo.ts", ...extra], { env: { ...entorno, AGENTE_CLAVE: join(claves, "hermes.clave"), ...env }, stdio: ["pipe", "pipe", "pipe"] });
    let e = ""; h.stderr.setEncoding("utf8").on("data", (t: string) => { e += t; if (e.includes("MCP por stdio")) { h.stdin.end(); } });
    h.on("exit", () => ok(e));
  });
  const secreto = "SECRETO-DEL-COMANDO-no-debe-salir";
  const porFlag = await arrancar(["--oido-cmd", `echo ${secreto}`]);
  assert.match(porFlag, /MCP por stdio · con oído \(--oido-cmd\)/);
  assert.ok(!porFlag.includes(secreto), "the log says where the ear is, not the command");
  assert.match(await arrancar([], { AGENTE_OIDO_CMD: "cat" }), /con oído \(AGENTE_OIDO_CMD\)/);
  assert.doesNotMatch(await arrancar([]), /con oído/);
  const sinComando = sinClave(["--oido-cmd"], { AGENTE_CLAVE: join(claves, "hermes.clave") });
  assert.equal(sinComando.status, 2);
  assert.match(sinComando.stderr, /--oido-cmd necesita el comando entre comillas/);
});
