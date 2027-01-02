// What cannot be made again is forced to disk; what can is written unforced; both are seen whole or not at all, even when
// the write is cut halfway. A cache that cannot be saved says so.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { escribirSinForzar } from "../packages/server/src/duradero.ts";
import { CacheHashes } from "../packages/server/src/manifiesto.ts";
import { guardarCopia } from "../packages/server/src/optimizar-cola.ts";
import { COPIA_FICHERO, RESPUESTA_FORMATO, iniciarFuente } from "../packages/server/src/condiciones-fuente.ts";
import { importarMundoHyperfy } from "../packages/server/src/importar-hyperfy.ts";
import { CONDICIONES } from "../packages/server/src/condiciones.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const carpeta = () => carpetaTemporal("escritura-");
const real = { writeFile: fsp.writeFile, writeFileSync: fs.writeFileSync, fsyncSync: fs.fsyncSync };
const mitad = <T extends string | Uint8Array>(d: T) => d.slice(0, d.length >> 1) as T;
const sinDisco = () => Object.assign(new Error("ENOSPC simulado"), { code: "ENOSPC" });
function restaurar(t: TestContext) {
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
}
/** Every async write stores half of its bytes and fails. */
function cortar(t: TestContext) {
  t.mock.method(fsp, "writeFile", async (p: any, d: any, o: any) => { await real.writeFile(p, mitad(d), o); throw sinDisco(); });
  restaurar(t);
}
/** Synchronous writes whose text holds `marca` store half of it and fail. */
function cortarSync(t: TestContext, marca: string) {
  t.mock.method(fs, "writeFileSync", (p: any, d: any, o: any) => {
    if (typeof d !== "string" || !d.includes(marca)) return real.writeFileSync(p, d, o);
    real.writeFileSync(p, mitad(d), o); throw sinDisco();
  });
  restaurar(t);
}

test("escribirSinForzar: no fsync, and a cut write leaves the previous file and no temporary one", async (t) => {
  const d = carpeta(), f = join(d, "cache");
  const pedidos: unknown[] = [];
  t.mock.method(fsp, "writeFile", async (p: any, x: any, o: any) => { pedidos.push(o); return real.writeFile(p, x, o); });
  restaurar(t);
  await escribirSinForzar(`${f}.tmp`, f, "entero");
  assert.deepEqual(pedidos, [undefined], "no flush asked");
  t.mock.restoreAll(); syncBuiltinESMExports();
  cortar(t);
  await assert.rejects(escribirSinForzar(`${f}.tmp`, f, "otro contenido"), /ENOSPC/);
  assert.equal(fs.readFileSync(f, "utf8"), "entero");
  assert.deepEqual(fs.readdirSync(d), ["cache"]);
});

test("hashes cache: a cut save keeps the old one, is logged with what to do, and is tried again", async (t) => {
  const d = carpeta(), archivo = join(d, "hashes.json"), a = join(d, "a"), log: string[] = [];
  fs.writeFileSync(archivo, "{}"); fs.writeFileSync(a, "hola");
  const c = new CacheHashes(archivo, (l) => log.push(l));
  await c.de(a);
  cortar(t);
  await c.guardar();
  assert.equal(fs.readFileSync(archivo, "utf8"), "{}");
  assert.ok(!fs.existsSync(`${archivo}.tmp`));
  assert.equal(log.length, 1);
  assert.match(log[0], /hashes\.json.*ENOSPC.*revisa que la carpeta/);
  t.mock.restoreAll(); syncBuiltinESMExports();
  await c.guardar();
  assert.ok(JSON.parse(fs.readFileSync(archivo, "utf8"))[a]);
});

test("a lighter copy cut halfway is never served, and leaves no temporary file", async (t) => {
  const d = carpeta(), sha = "a".repeat(64);
  cortar(t);
  await assert.rejects(guardarCopia(d, sha, "glb", { antes: 9, despues: 4, ms: 1, bytes: new Uint8Array([1, 2, 3, 4]) } as any), /ENOSPC/);
  assert.deepEqual(fs.readdirSync(d), []);
});

test("community rules: the copy is forced to disk, and a cut write keeps the previous one", async (t) => {
  const d = carpeta(), p = join(d, COPIA_FICHERO), log: string[] = [];
  let version = "1", fsyncs = 0;
  const pedir = async () => ({ ok: true as const, estado: 200, cuerpo: new TextEncoder().encode(JSON.stringify({
    schema: RESPUESTA_FORMATO, ok: true, communityId: "numen-games",
    current: { capa: "comunidad", version, publishedAt: `2026-01-0${version}T00:00:00Z`, puntos: [{ id: "norma", titulo: "Norma", texto: "Texto", tipo: "norma", obligatorio: true }] },
    history: [],
  })) });
  t.mock.method(fs, "fsyncSync", (fd: number) => { fsyncs++; return real.fsyncSync(fd); });
  restaurar(t);
  const base = { formato: CONDICIONES, capas: [{ capa: "casa", version: "1", puntos: [{ id: "casa", titulo: "Casa", texto: "Texto", tipo: "norma", obligatorio: true }] }] } as any;
  const f = iniciarFuente({ pedir: pedir as any, dir: d, base, fuente: "https://numinia.com/api/community-terms?comunidad=numen-games", log: (l) => log.push(l), poner: () => {}, intervaloMs: 3_600_000 });
  t.after(() => f.parar());
  assert.equal(await f.actualizar(), "nueva", log.join("\n"));
  assert.ok(fsyncs >= 2, "the file and its folder");
  const antes = fs.readFileSync(p, "utf8");
  t.mock.restoreAll(); syncBuiltinESMExports();
  cortarSync(t, '"fuente"');
  version = "2";
  assert.equal(await f.actualizar(), "nueva");
  assert.equal(fs.readFileSync(p, "utf8"), antes);
  assert.deepEqual(fs.readdirSync(d), [COPIA_FICHERO]);
});

test("import: a write cut halfway leaves each file of the world as it was", (t) => {
  const base = carpeta(), dbPath = join(base, "db.sqlite"), assetsDir = join(base, "assets"), destino = join(base, "mundo");
  fs.mkdirSync(assetsDir);
  const glb = Buffer.from("glTF-fake"), sha = createHash("sha256").update(glb).digest("hex");
  fs.writeFileSync(join(assetsDir, `${sha}.glb`), glb);
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT)");
  db.exec("CREATE TABLE blueprints (id TEXT PRIMARY KEY, data TEXT)");
  db.exec("CREATE TABLE entities (id TEXT PRIMARY KEY, data TEXT)");
  db.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run("spawn", JSON.stringify({ position: [1, 0, 2] }));
  db.prepare("INSERT INTO blueprints (id, data) VALUES (?, ?)").run("b", JSON.stringify({ name: "silla", model: `asset://${sha}.glb` }));
  db.prepare("INSERT INTO entities (id, data) VALUES (?, ?)").run("e", JSON.stringify({ id: "e", blueprint: "b" }));
  db.close();
  importarMundoHyperfy({ dbPath, assetsDir, destino });
  for (const [rel, marca] of [["datos/objetos.json", '"feature":"objetos"'], ["aventura/ficha.json", '"nombre"'], ["entorno/entorno.json", "numinia-engine/entorno@1"]]) {
    const f = join(destino, rel), antes = fs.readFileSync(f, "utf8");
    cortarSync(t, marca);
    assert.throws(() => importarMundoHyperfy({ dbPath, assetsDir, destino }), /ENOSPC/, rel);
    t.mock.restoreAll(); syncBuiltinESMExports();
    assert.equal(fs.readFileSync(f, "utf8"), antes, rel);
    assert.ok(!fs.existsSync(`${f}.tmp`), rel);
  }
});
