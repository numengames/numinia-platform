// A new world is born closed to building: the image and the installer seed «nobody», opening it is an explicit option,
// and a world installed before that keeps what it had.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { webSocketClient } from "../packages/net/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { crearCliente } from "../features/objetos/client.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import { sleep } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";
fijarIdioma("es");

// the house block with one letter of its JSON changed: a file of the guest's own (the library's would be answered 200)
const BLOQUE = new Uint8Array(readFileSync(new URL("../activos/casa/bloque.glb", import.meta.url)));
const nombre = Buffer.from(BLOQUE).indexOf('"name":"');
assert.ok(nombre > 0);
BLOQUE[nombre + 8] = BLOQUE[nombre + 8] === 0x71 ? 0x72 : 0x71;
const SHA = createHash("sha256").update(BLOQUE).digest("hex");
const DOCKERFILE = readFileSync("Dockerfile", "utf8");
const PLANTILLA = readFileSync("deploy/instalar-motor.plantilla.sh", "utf8");
const FABRICA_IMAGEN = DOCKERFILE.match(/^[^#\n]*\bMOTOR_CONSTRUIR=(\w+)/m)?.[1] ?? "";

test("factory value: the image and the installer seed a new world with building closed", () => {
  assert.equal(FABRICA_IMAGEN, "nadie", "Dockerfile");
  assert.equal(PLANTILLA.match(/; CONSTRUIR=(\w+);/)?.[1], "nadie", "installer");
});

/** One start of the real server on `datos` with MOTOR_CONSTRUIR=`construir`: a guest uploads a model and places it. */
async function invitado(datos: string, construir: string) {
  let port = 0; // the server picks a free one and says it
  let log = "";
  const env = { PATH: process.env.PATH, PORT: "0", HOST: "127.0.0.1", STATS_MS: "60000", MOTOR_SECRET: "a-long-test-secret-0001",
    DATOS_DIR: datos, SESIONES_DIR: join(datos, "sesiones"), ACTIVOS_DIR: join(datos, "activos"), MOTOR_CONSTRUIR: construir };
  const srv = spawn(process.execPath, ["packages/server/src/main.ts"], { env, stdio: ["ignore", "pipe", "pipe"] });
  srv.stdout.on("data", (d) => { log += d; }); srv.stderr.on("data", (d) => { log += d; });
  const fin = new Promise((r) => srv.once("exit", r));
  try {
    for (let i = 0; i < 200 && !log.includes("[instancia]"); i++) await sleep(50);
    port = Number(log.match(/\[instancia\] ws:\/\/127\.0\.0\.1:(\d+)/)?.[1]);
    assert.ok(port > 0, log);
    let token: string | null = null;
    const t = webSocketClient(`ws://127.0.0.1:${port}`), cli = crearCliente();
    const s = new ClientSession(t, { features: [cli.part as ClientPart], identity: { load: () => token, save: (x) => { token = x; } } });
    await t.opened;
    const espera = async (f: () => boolean) => { for (let i = 0; i < 150 && !f(); i++) await sleep(20); };
    await espera(() => !!s.who && !!token && !!s.features.catalog);
    const put = await fetch(`http://127.0.0.1:${port}/a/${SHA}.glb`, { method: "PUT", body: BLOQUE as BodyInit, headers: { authorization: `Bearer ${token}` } });
    const antes = s.features.stateOf("objetos").size;
    s.features.send("objetos", "colocar", { modelo: SHA, x: 1, z: 1, nombre: "Farola", decorado: false });
    await espera(() => s.features.stateOf("objetos").size > antes || !!cli.constructor.estado.ultimoRechazo);
    const puesto = s.features.stateOf("objetos").size - antes;
    t.close();
    return { put: put.status, puesto, rechazo: cli.constructor.estado.ultimoRechazo, log };
  } finally { srv.kill("SIGTERM"); await fin; }
}

test("new world with the factory value: a guest gets 403 uploading and a refusal placing; the start log says it is closed", async () => {
  const r = await invitado(carpeta("fabrica-"), FABRICA_IMAGEN);
  assert.equal(r.put, 403);
  assert.equal(r.puesto, 0);
  assert.notEqual(r.rechazo, "");
  assert.match(r.log, /@todos no construye/);
});

test("new world opened explicitly: the guest uploads and places; the start log says it is open", async () => {
  const r = await invitado(carpeta("abierto-"), "todos");
  assert.equal(r.put, 201);
  assert.equal(r.puesto, 1, r.rechazo);
  assert.match(r.log, /@todos construye/);
});

test("updating the engine: a world keeps its permissions whatever the factory value is now", async () => {
  const abierto = carpeta("antes-abierto-"), cerrado = carpeta("antes-cerrado-");
  await invitado(abierto, "todos");
  await invitado(cerrado, "nadie");
  const a = await invitado(abierto, FABRICA_IMAGEN);
  assert.ok(a.put < 300, `open world still takes uploads: ${a.put}`);
  assert.equal(a.puesto, 1, a.rechazo);
  assert.match(a.log, /este mundo guarda que @todos construye/);
  const c = await invitado(cerrado, "todos");
  assert.equal(c.put, 403);
  assert.equal(c.puesto, 0);
});

/** A machine for the option handling of the installer (defaults, arguments, saved options, what it says), run by itself:
 *  nothing is installed. `run` is one attempt; only a finished one writes instalacion.env (the installer's own line). */
function maquina(estado: { guardadas?: string; datos?: string[] } = {}) {
  const trozo = (desde: string, hasta: string) => {
    const a = PLANTILLA.indexOf(desde), b = PLANTILLA.indexOf(hasta, a);
    assert.ok(a >= 0 && b > a, `installer block ${desde}`);
    return PLANTILLA.slice(a, b);
  };
  const dir = carpeta("instalado-"), prefix = join(dir, "prefix"), state = join(dir, "state");
  mkdirSync(prefix); mkdirSync(state);
  if (estado.guardadas !== undefined) writeFileSync(join(prefix, "instalacion.env"), estado.guardadas);
  if (estado.datos) { mkdirSync(join(state, "datos")); for (const f of estado.datos) writeFileSync(join(state, "datos", f), "{}\n"); }
  const guarda = PLANTILLA.match(/^\( umask 077; printf 'DOMAIN=.*instalacion\.env" \)$/m)?.[0];
  assert.ok(guarda, "the installer's line that saves the options");
  const run = (args: string[] = [], termina = false) => {
    const guion = `set -euo pipefail\nPREFIX='${prefix}'; STATE='${state}'\nsay() { :; }; die() { echo "$*" >&2; exit 1; }\n` +
      trozo('DOMAIN=""; MEMORY=', 'if [ -n "$ONLY_EXTRACT" ]') + trozo("# the options of the last install", ". /etc/os-release") +
      (termina ? `${guarda}\n` : "") + 'echo "$CONSTRUIR"; echo "${SOBRE_CONSTRUIR:-}"\n';
    writeFileSync(join(dir, "opciones.sh"), guion);
    const r = spawnSync("bash", [join(dir, "opciones.sh"), ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const [valor, dice] = r.stdout.split("\n");
    return { valor, dice: dice ?? "" };
  };
  return { run, datos: join(state, "datos") };
}

test("installer: a failed first attempt and its repeats stay closed", () => {
  const m = maquina();
  assert.equal(m.run().valor, "nadie", "first attempt");
  mkdirSync(join(m.datos, "activos"), { recursive: true }); // what a server that never got to start leaves: no roles
  for (const vez of ["repeat", "second repeat"]) {
    const r = m.run();
    assert.equal(r.valor, "nadie", vez);
    assert.match(r.dice, /cerrado \(nadie\)/, vez);
  }
  assert.equal(m.run([], true).valor, "nadie", "finished");
  assert.equal(m.run().valor, "nadie", "update after it");
});

test("installer: an old finished install without a saved value keeps building open, also run after run", () => {
  const m = maquina({ guardadas: "MEMORY=1G\n", datos: ["objetos.jsonl"] });
  for (const [vez, termina] of [["failed update", false], ["repeat", true], ["second repeat", true]] as const) {
    const r = m.run([], termina);
    assert.equal(r.valor, "todos", vez);
    assert.match(r.dice, /abierto \(todos\): viene de una instalación anterior y se conserva/, vez);
    assert.doesNotMatch(r.dice, /a petición|cerrado \(/, vez);
  }
});

test("installer: an old install keeps its saved value; options and stored roles", () => {
  const guardado = maquina({ guardadas: "CONSTRUIR=todos\n", datos: ["objetos.json"] });
  assert.equal(guardado.run([], true).valor, "todos", "saved by the old installer");
  assert.equal(guardado.run([], true).valor, "todos", "and again");
  assert.equal(maquina({ guardadas: "CONSTRUIR=nadie\n" }).run().valor, "nadie");
  const pedido = maquina().run(["--construir", "todos"]);
  assert.equal(pedido.valor, "todos");
  assert.match(pedido.dice, /abierto \(todos\), a petición/);
  assert.equal(maquina({ guardadas: "MEMORY=1G\n", datos: ["objetos.json"] }).run(["--construir", "nadie"]).valor, "nadie", "what this run says wins");
  for (const args of [[], ["--construir", "todos"]]) {
    const conRoles = maquina({ guardadas: "CONSTRUIR=nadie\n", datos: ["roles.jsonl"] }).run(args);
    assert.match(conRoles.dice, /ya guarda sus roles/);
    assert.doesNotMatch(conRoles.dice, /abierto|cerrado/);
  }
  assert.match(PLANTILLA, /^say "\$SOBRE_CONSTRUIR"$/m, "said at the end of the install");
});
