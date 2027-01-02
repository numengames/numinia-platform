// compat-fixture: makes a world with ANOTHER checkout of the engine (its server, its client, its zip export) and keeps
// the zip in test/compat/, so test/compat-mundos.test.ts can prove the current engine still opens it with its data.
//   node tools/compat-fixture.mjs <engine-checkout> <name>          (the checkout needs `npm ci`; see test/compat/README.md)
// Everything that goes in is made up or from the house library; the throwaway keys below never enter the zip.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [dir, name] = process.argv.slice(2);
if (!dir || !/^[\w.-]+$/.test(name ?? "")) { console.error("usage: node tools/compat-fixture.mjs <engine-checkout> <name>"); process.exit(2); }
const engine = resolve(dir);
const salida = fileURLToPath(new URL("../test/compat/", import.meta.url));
const de = (f) => import(pathToFileURL(join(engine, f)).href);
const { webSocketClient } = await de("packages/net/src/index.ts");
const { ClientSession } = await de("packages/client/src/index.ts");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hasta = async (f, que) => { for (let i = 0; i < 250; i++) { if (f()) return; await sleep(20); } throw new Error(`the old engine never did: ${que}`); };
const ADMIN = "throwaway-compat-admin-code";
const raiz = mkdtempSync(join(tmpdir(), "compat-"));
const env = { ...process.env, PORT: "0", HOST: "127.0.0.1", STATS_MS: "60000", MOTOR_MUNDO: raiz, MOTOR_SECRET: "throwaway-compat-secret-0001", MOTOR_ADMIN: ADMIN, MOTOR_CONSTRUIR: "todos" };

let log = "";
const srv = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: engine, env, stdio: ["pipe", "pipe", "pipe"] });
srv.stdout.on("data", (d) => { log += d; }); srv.stderr.on("data", (d) => { log += d; });
const fin = new Promise((r) => srv.once("exit", r));
try {
  await hasta(() => /\[instancia\] ws:\/\/127\.0\.0\.1:\d+/.test(log), `start\n${log}`);
  const port = Number(log.match(/\[instancia\] ws:\/\/127\.0\.0\.1:(\d+)/)[1]);
  let token = null;
  const t = webSocketClient(`ws://127.0.0.1:${port}`);
  const s = new ClientSession(t, { identity: { load: () => token, save: (x) => { token = x; } } });
  await t.opened;
  await hasta(() => !!s.who && !!token && !!s.features.catalog, "welcome");
  const send = async (f, intent, fields) => {
    const r = s.features.send(f, intent, fields);
    if (!r.ok && /no tiene|has no/.test(r.why)) return console.log(`skipped, this engine has no ${f}.${intent}`);
    if (!r.ok) throw new Error(`${f}.${intent}: ${JSON.stringify(r)}`);
    await sleep(700); // over every rate limit used here
  };
  const state = (f) => s.features.stateOf(f);

  await send("chat", "decir", { texto: `/dueño ${ADMIN}` });
  // a model of the world's own: the house block with one letter of its JSON changed
  const bloque = new Uint8Array(readFileSync(join(engine, "activos/casa/bloque.glb")));
  const i = Buffer.from(bloque).indexOf('"name":"') + 8;
  bloque[i] = bloque[i] === 0x71 ? 0x72 : 0x71;
  const sha = createHash("sha256").update(bloque).digest("hex");
  const put = await fetch(`http://127.0.0.1:${port}/a/${sha}.glb`, { method: "PUT", body: bloque, headers: { authorization: `Bearer ${token}` } });
  if (!put.ok) throw new Error(`upload: ${put.status}`);

  const antes = state("objetos").size;
  await send("objetos", "colocar", { modelo: sha, x: 3, z: 4, ry: 90, nombre: "Old lamp post", decorado: false });
  await send("objetos", "colocar", { modelo: sha, x: -6, z: 2, nombre: "Pinned block", decorado: false });
  await hasta(() => state("objetos").size >= antes + 2, "place two things");
  const id = (n) => [...state("objetos")].find(([, v]) => (v.value ?? v).nombre === n)?.[0];
  await send("objetos", "fijar", { id: id("Pinned block"), fijado: true });
  await send("disparadores", "crearDisparador", { disparador: "old-button", nombre: "Old button", tipo: "boton", x: 2, y: 1, z: 2, radio: 3, frase: "press it", receptores: JSON.stringify([{ accion: "muestra", objeto: "Old lamp post" }]) });
  await hasta(() => state("disparadores").has("old-button"), "create the trigger");
  await send("entorno", "preset", { nombre: "atardecer" });
  await send("inventario", "hueco", { fila: 0, hueco: 3, tipo: "accion", id: "saltar" });
  await sleep(2500); // the engine writes what changed once a second
  t.close();
} finally {
  srv.kill("SIGTERM");
  await fin;
}

mkdirSync(salida, { recursive: true });
const copia = spawnSync(process.execPath, ["packages/server/src/entrada.ts", "copia"], { cwd: engine, env, maxBuffer: 64 * 1048576 });
if (copia.status !== 0) throw new Error(`copia: ${copia.stderr}`);
if (copia.stdout.includes(ADMIN)) throw new Error("the code must never travel");
writeFileSync(join(salida, `${name}.zip`), copia.stdout);
rmSync(raiz, { recursive: true, force: true });
console.log(`${join(salida, `${name}.zip`)}: ${copia.stdout.length} bytes\n${copia.stderr}`);
