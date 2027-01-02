// Who gets a thinking wire from which environment (every combination of the three switches), and which key it sends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pensadorDeCable } from "../packages/server/src/cable-ia.ts";
import { ajustesCerebro } from "../packages/agent/src/cerebro.ts";
import { vozDeComando } from "../packages/agent/src/voz-cmd.ts";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { carpeta } from "./util/tmp.ts";

const PROPIA = "a".repeat(30), DE_RESPALDO = "b".repeat(30);
const PEDIDO = { sistema: "s", usuario: "u", herramienta: { name: "t", description: "d", input_schema: { type: "object" as const, properties: {} } } };

test("the wire's thinker: which environments turn it on and which key travels", async () => {
  const claves = [undefined, "", "corta", PROPIA], respaldos = [undefined, "", "corta", DE_RESPALDO];
  for (const eco of [undefined, "0", "1"]) for (const clave of claves) for (const respaldo of respaldos) {
    let enviada = "";
    const f = (async (_u: string, o: { headers: Record<string, string> }) => { enviada = o.headers["x-api-key"]!; return new Response(JSON.stringify({ content: [] })); }) as unknown as typeof fetch;
    const { pensar } = pensadorDeCable({ CEREBRO_ECO: eco, CEREBRO_CLAVE: clave, ANTHROPIC_API_KEY: respaldo }, () => {}, { fetch: f });
    const usada = clave ?? respaldo ?? "", caso = JSON.stringify({ eco, clave, respaldo });
    assert.equal(pensar !== null, eco === "1" || usada.length >= 20, caso);
    await pensar?.(PEDIDO);
    assert.equal(enviada, eco !== "1" && usada.length >= 20 ? usada : "", caso);
  }
});

test("key, model and address are read in one place; the server's wire sends the key to CEREBRO_URL", async () => {
  assert.deepEqual(ajustesCerebro({}), { clave: "", modelo: undefined, url: undefined });
  assert.deepEqual(ajustesCerebro({ CEREBRO_CLAVE: PROPIA, CEREBRO_MODELO: "", CEREBRO_URL: "" }), { clave: PROPIA, modelo: undefined, url: undefined });
  assert.deepEqual(ajustesCerebro({ ANTHROPIC_API_KEY: DE_RESPALDO, CEREBRO_MODELO: "m", CEREBRO_URL: "http://p/v1" }), { clave: DE_RESPALDO, modelo: "m", url: "http://p/v1" });
  const visto: string[] = [];
  const f = (async (u: string) => { visto.push(u); return new Response(JSON.stringify({ content: [] })); }) as unknown as typeof fetch;
  for (const url of [undefined, "http://127.0.0.1:9999/v1/"]) await pensadorDeCable({ CEREBRO_CLAVE: PROPIA, CEREBRO_URL: url }, () => {}, { fetch: f }).pensar!(PEDIDO);
  assert.deepEqual(visto, ["https://api.anthropic.com/v1/messages", "http://127.0.0.1:9999/v1/messages"]);
});

test("an address that holds a password leaves neither it nor the key in an error or the log", async () => {
  const log: string[] = [], url = "http://usuario:secreto-de-la-url@127.0.0.1:9/v1/"; // secretlint-disable-line -- invented credential, local test address
  const { pensar } = pensadorDeCable({ CEREBRO_CLAVE: PROPIA, CEREBRO_URL: url }, (l) => log.push(l));
  await assert.rejects(pensar!(PEDIDO), (e: Error) => !e.message.includes("secreto-de-la-url") && !e.message.includes(PROPIA));
  assert.ok(!log.join("\n").includes("secreto-de-la-url") && !log.join("\n").includes(PROPIA));
});

test("the speech command inherits PATH and HOME but none of the bridge's keys or tokens", async () => {
  const dir = carpeta("voz-env-"), guion = join(dir, "env.mjs"), visto = join(dir, "env.json");
  writeFileSync(guion, `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(visto)}, JSON.stringify(Object.keys(process.env)));\nprocess.stdout.write(Buffer.alloc(3200));\n`);
  const nombres = ["CEREBRO_CLAVE", "ANTHROPIC_API_KEY", "AGENTE_TOKEN", "AGENTE_CLAVE", "MOTOR_SECRET", "MOTOR_AGENTES_SECRET"];
  const antes = nombres.map((n) => [n, process.env[n]] as const);
  for (const n of nombres) process.env[n] = PROPIA;
  try { await vozDeComando(`${JSON.stringify(process.execPath)} ${JSON.stringify(guion)}`)("hola"); }
  finally { for (const [n, v] of antes) if (v === undefined) delete process.env[n]; else process.env[n] = v; }
  const claves = JSON.parse(readFileSync(visto, "utf8")) as string[];
  assert.deepEqual(nombres.filter((n) => claves.includes(n)), []);
  assert.ok(claves.includes("PATH") && claves.includes("HOME"));
});
