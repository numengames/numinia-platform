// A05-M12: the world's zip carries its apps; a cut `importar` never starts as a new, empty world.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { finished } from "node:stream/promises";
import { test } from "node:test";
import { importar } from "../packages/server/src/mundo-cli.ts";
import { cambiarPartes, cambiosDeMundo, CopiaMundo, ESQUEMA, exportarMundo, importarMundo, recuperarCambio } from "../packages/server/src/mundo-zip.ts";
import type { Origen } from "../packages/server/src/mundo-zip.ts";
import { PRESUPUESTO } from "../packages/server/src/presupuesto-glb.ts";
import { escribirZip, ErrorZip } from "../packages/server/src/zip.ts";
import { carpeta } from "./util/tmp.ts";

const MOTOR = { build: "test", commit: null, imagen: null };
const tmp = () => carpeta("zip-apps-");
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
const arbol = (d: string): string[] => (readdirSync(d, { recursive: true }) as string[]).filter((f) => statSync(join(d, f)).isFile()).sort().map((f) => `${f} ${sha(join(d, f))}`);

/** A world with two valid apps. */
function mundo() {
  const raiz = tmp(), apps = join(raiz, "apps");
  mkdirSync(join(raiz, "datos"));
  writeFileSync(join(raiz, "datos", "objetos.json"), "{}");
  for (const id of ["bloque-giratorio", "otro"]) cpSync("plantillas/apps/bloque-giratorio", join(apps, id), { recursive: true });
  const json = join(apps, "otro", "app.json");
  writeFileSync(json, readFileSync(json, "utf8").replace('"bloque-giratorio"', '"otro"'));
  return { raiz, apps };
}
const origen = (raiz: string): Origen => ({ datos: join(raiz, "datos"), subidas: null, aventura: null, entorno: null, apps: join(raiz, "apps") });
async function zip(raiz: string) {
  const ruta = join(tmp(), "m.zip"), w = createWriteStream(ruta);
  const r = await exportarMundo(w, origen(raiz), MOTOR);
  w.end(); await finished(w);
  return { ruta, avisos: r.avisos };
}

test("two apps travel file by file (sha256)", async () => {
  const m = mundo(), z = await zip(m.raiz), nuevo = join(tmp(), "n");
  assert.deepEqual(z.avisos, []);
  assert.ok((await importarMundo(z.ruta, nuevo)).partes.includes("apps"));
  assert.ok(arbol(m.apps).length >= 8);
  assert.deepEqual(arbol(join(nuevo, "apps")), arbol(m.apps));
});

/** A zip as an earlier engine wrote it: every file of `raiz`, broken or not, listed in mundo.json. */
async function zipViejo(files: Record<string, Buffer | string>) {
  const todo = Object.entries(files).map(([ruta, v]) => ({ ruta, b: Buffer.from(v) }));
  const m = { esquema: ESQUEMA, motor: MOTOR, creado: "2026-12-01T00:00:00Z", ficheros: todo.map((f) => ({ ruta: f.ruta, bytes: f.b.length, sha256: createHash("sha256").update(f.b).digest("hex") })) };
  const ruta = join(tmp(), "viejo.zip"), w = createWriteStream(ruta);
  await escribirZip(w, [{ nombre: "mundo.json", datos: Buffer.from(JSON.stringify(m)) }, ...todo.map((f) => ({ nombre: f.ruta, datos: f.b }))], new Date());
  w.end(); await finished(w);
  return ruta;
}
const ficherosDe = (raiz: string, d: string) => Object.fromEntries((readdirSync(join(raiz, d), { recursive: true }) as string[]).filter((f) => statSync(join(raiz, d, f)).isFile()).map((f) => [`${d}/${f}`, readFileSync(join(raiz, d, f))]));

test("1: exporting leaves the broken app out, says why, deletes nothing and the zip imports", async () => {
  const m = mundo();
  writeFileSync(join(m.apps, "otro", "app.json"), "{ broken");
  const antes = arbol(m.apps), z = await zip(m.raiz), nuevo = join(tmp(), "n");
  assert.match(z.avisos.join(), /«otro».*JSON/s);
  const r = await importarMundo(z.ruta, nuevo);
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(readdirSync(join(nuevo, "apps")), ["bloque-giratorio"]);
  assert.ok(existsSync(join(nuevo, "datos", "objetos.json")));
  assert.deepEqual(arbol(m.apps), antes);
});

test("2: the web page gets the warning: /mundo/estado carries it and the download button asks for it", () => {
  const m = mundo();
  writeFileSync(join(m.apps, "otro", "app.json"), "{ broken");
  const c = new CopiaMundo({ datos: join(m.raiz, "datos"), subidas: null, mundo: m.raiz, version: "t", vaciar: async () => {}, apagar: async () => {}, reiniciar: () => {} });
  assert.match(String(c.estado().avisos), /«otro»/);
  let html = "";
  c.atender("GET", "/mundo", {} as never, { writeHead() {}, end(t: string) { html = t; } } as never);
  assert.match(html, /fetch\("\/mundo\/estado".*r\.avisos/s);
});

test("3: an old zip with a broken app gets in without it; a bad path or a file outside the format still refuses it all", async () => {
  const m = mundo();
  writeFileSync(join(m.apps, "otro", "app.json"), "{ broken");
  const files = { "datos/objetos.json": "{}", ...ficherosDe(m.raiz, "apps") };
  const raiz = tmp();
  let err = "";
  assert.equal(await importar(createReadStream(await zipViejo(files)), raiz, { out: new PassThrough(), err: (l) => { err += l; } }), 0);
  assert.match(err, /«otro»/);
  assert.deepEqual(readdirSync(join(raiz, "apps")), ["bloque-giratorio"]);
  // only the broken one: no empty apps/ that would set the world's apps aside
  const solo = join(tmp(), "n");
  const r = await importarMundo(await zipViejo({ "datos/objetos.json": "{}", "apps/otro/app.json": "{ broken" }), solo);
  assert.equal(r.ficheros, 1);
  assert.ok(!r.partes.includes("apps") && !existsSync(join(solo, "apps")));
  for (const mala of ["apps/otro/.env", "apps/otro/assets/x.exe", "../fuera.txt"]) {
    const destino = join(tmp(), "n");
    await assert.rejects(importarMundo(await zipViejo({ ...files, [mala]: "x" }), destino), (e: unknown) => e instanceof ErrorZip);
    assert.ok(!existsSync(destino));
  }
});

test("4: a model over the hard caps is named and the world gets in", async () => {
  const json = Buffer.from(JSON.stringify({ asset: { version: "2.0" }, accessors: [{ count: (PRESUPUESTO.triangulos.tope + 1) * 3, componentType: 5126, type: "VEC3" }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], nodes: [{ mesh: 0 }] }).padEnd(400));
  const cabeza = Buffer.alloc(20);
  cabeza.write("glTF", 0); cabeza.writeUInt32LE(2, 4); cabeza.writeUInt32LE(20 + json.length + 8, 8); cabeza.writeUInt32LE(json.length, 12); cabeza.write("JSON", 16);
  const bin = Buffer.alloc(8); bin.writeUInt32LE(0x004e4942, 4);
  const glb = Buffer.concat([cabeza, json, bin]), ruta = `datos/activos/${createHash("sha256").update(glb).digest("hex")}.glb`;
  const nuevo = join(tmp(), "n"), r = await importarMundo(await zipViejo({ [ruta]: glb }), nuevo);
  assert.equal(r.avisos.length, 1);
  assert.ok(r.avisos[0].includes(ruta) && /triángulos/.test(r.avisos[0]));
  assert.ok(existsSync(join(nuevo, ruta)));
});

test("a mundo@2 zip without apps leaves the apps that were there", async () => {
  const sin = tmp();
  mkdirSync(join(sin, "datos")); writeFileSync(join(sin, "datos", "objetos.json"), '{"nuevo":1}');
  const z = await zip(sin), m = mundo(), antes = arbol(m.apps), nuevo = join(m.raiz, ".mundo-nuevo-x");
  await importarMundo(z.ruta, nuevo);
  await cambiarPartes(m.raiz, cambiosDeMundo(nuevo));
  assert.deepEqual(arbol(m.apps), antes);
  assert.ok(!readdirSync(m.raiz).some((f) => f.startsWith("apps.antes-")));
  assert.equal(readFileSync(join(m.raiz, "datos", "objetos.json"), "utf8"), '{"nuevo":1}');
});

test("keys, .env files, stray files and links in an app never enter the zip", async () => {
  const m = mundo(), app = join(m.apps, "otro");
  for (const f of [".env", "claves.env", "api.key", "notas.txt", "assets/.env", "assets/secret.pem"]) writeFileSync(join(app, f), "SECRET=do-not-travel");
  writeFileSync(join(m.raiz, "claves.env"), "SECRET=do-not-travel");
  symlinkSync(join(m.raiz, "claves.env"), join(app, "IMPORTADO.md"));
  symlinkSync(m.raiz, join(m.apps, "enlace"));
  const z = await zip(m.raiz), nuevo = join(tmp(), "n");
  await importarMundo(z.ruta, nuevo);
  const rutas = arbol(join(nuevo, "apps")).join("\n");
  assert.doesNotMatch(rutas, /env|key|notas|pem|IMPORTADO|enlace/);
});

test("an importar cut while unpacking does not start as a new world; a finished one with leftovers does", async () => {
  const raiz = tmp();
  mkdirSync(join(raiz, ".importando-7", "datos"), { recursive: true });
  await assert.rejects(recuperarCambio(raiz), /importar.*cortó.*\.importando-7/s);
  assert.ok(existsSync(join(raiz, ".importando-7")));
  mkdirSync(join(raiz, "datos"));
  assert.equal(await recuperarCambio(raiz), null);
});
