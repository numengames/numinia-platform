// A05-M8C: switches, settings, door files, keys and the daily turns survive a power cut: write, fsync, rename, fsync the
// folder. The disk is spied through node:fs itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { basename, join } from "node:path";
import { fallosSync } from "../packages/agent/src/duradero-sync.ts";
import { almacenEnDisco, TURNOS_FICHERO } from "../packages/agent/src/tope-diario.ts";
import { escribirMundo } from "../packages/server/src/mundo.ts";
import { carpetaMundo, claveDeEnlace, claves, escribirManifiesto, sembrarIdioma } from "../packages/server/src/mundo-carpeta.ts";
import { crearHabitantesGestion } from "../packages/server/src/habitantes.ts";
import { crearPuerta } from "../packages/server/src/puerta.ts";
import { startServer } from "../packages/server/src/server.ts";
import { carpeta } from "./util/tmp.ts";

const real = { open: fs.openSync, fsync: fs.fsyncSync, rename: fs.renameSync, link: fs.linkSync };
/** Records the order of the disk calls; `roto` makes the fsync of a "file" or of a "folder" fail. */
function espiar(roto?: "file" | "folder") {
  const pasos: string[] = [], nombres = new Map<number, string>();
  const spy = fs as unknown as Record<string, unknown>;
  spy.openSync = (p: string, ...r: [string, number?]) => { const fd = real.open(p, ...r); nombres.set(fd, p); return fd; };
  spy.fsyncSync = (fd: number) => {
    const p = nombres.get(fd)!, tipo = fs.fstatSync(fd).isDirectory() ? "folder" : "file";
    pasos.push(`fsync ${tipo} ${basename(p)}`);
    if (roto === tipo) throw Object.assign(new Error("disk says no"), { code: "EIO" });
    real.fsync(fd);
  };
  spy.renameSync = (a: string, b: string) => { pasos.push(`rename ${basename(b)}`); real.rename(a, b); };
  spy.linkSync = (a: string, b: string) => { pasos.push(`link ${basename(b)}`); real.link(a, b); };
  syncBuiltinESMExports();
  return { pasos, fin: () => { Object.assign(spy, { openSync: real.open, fsyncSync: real.fsync, renameSync: real.rename, linkSync: real.link }); syncBuiltinESMExports(); } };
}
const nueva = () => carpeta("duradero-");
/** write fsync, then put in place, then folder fsync, for the file `nombre`. */
function enOrden(pasos: string[], nombre: string, paso = "rename") {
  const i = pasos.indexOf(`${paso} ${nombre}`);
  assert.ok(i > 0, `${paso} ${nombre}: ${pasos.join(" | ")}`);
  assert.ok(pasos[i - 1].startsWith(`fsync file ${nombre}`) || pasos[i - 1].startsWith(`fsync file .${nombre}`), pasos.join(" | "));
  assert.ok(pasos[i + 1]?.startsWith("fsync folder "), pasos.join(" | "));
}

test("1: every setting, the language, the keys and the daily turns: fsync, rename, fsync folder", () => {
  const c = carpetaMundo(nueva()), e = espiar();
  try {
    escribirMundo(c.entorno, () => {})("funciones.json", { a: 1 });
    fs.mkdirSync(c.aventura);
    fs.writeFileSync(join(c.aventura, "ficha.json"), "{}");
    assert.equal(sembrarIdioma(c, "en"), true);
    escribirManifiesto(c, {} as Parameters<typeof escribirManifiesto>[1]);
    claves({}, c);
    claveDeEnlace({}, c);
    almacenEnDisco(join(c.raiz, "estado")).escribir("{}");
  } finally { e.fin(); }
  for (const n of ["funciones.json", "ficha.json", "mundo.json", "claves.env", "enlace.env", TURNOS_FICHERO]) enOrden(e.pasos, n);
});

test("1 and 4: the door and the inhabitants' files; permissions as before", () => {
  const aventura = nueva(), c = carpetaMundo(nueva());
  fs.cpSync("aventuras/ejemplo", aventura, { recursive: true });
  const gestion = crearHabitantesGestion({ aventura }), puerta = crearPuerta({ aventura });
  const e = espiar();
  try {
    const lia = JSON.parse(fs.readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Record<string, unknown>;
    assert.equal(gestion.anadir({ ...lia, id: "nora", nombre: "Nora", escalon: 0 }).ok, true);
    assert.equal(puerta.anadir({ formato: "agente@1", id: "visita", nombre: "Visita", responsable: "Test", clave: `ed25519:${"A".repeat(43)}` }), null);
    claves({}, c); claveDeEnlace({}, c); almacenEnDisco(c.raiz).escribir("{}");
  } finally { e.fin(); }
  enOrden(e.pasos, "nora.json");
  enOrden(e.pasos, "visita.json");
  const modo = (p: string) => fs.statSync(p).mode & 0o777;
  assert.equal(modo(c.claves), 0o600);
  assert.equal(modo(join(c.raiz, "enlace.env")), 0o600);
  assert.equal(modo(join(c.raiz, TURNOS_FICHERO)), 0o640 & ~process.umask());
});

test("2: a failed fsync reaches the caller, leaves no temporary file and raises numinia_save_failures_total", async () => {
  const dir = nueva(), escribir = escribirMundo(dir, () => {});
  escribir("funciones.json", { a: 1 });
  const s = await startServer({ port: 0, host: "127.0.0.1", log: () => {} });
  const fallos = async () => Number(/^numinia_save_failures_total (\d+)/m.exec(await (await fetch(`http://127.0.0.1:${s.port}/metrics.prom`)).text())?.[1]);
  try {
    assert.equal(await fallos(), 0);
    for (const roto of ["file", "folder"] as const) {
      const e = espiar(roto);
      try {
        assert.throws(() => escribir("otro.json", { a: 2 }), /disk says no/);
        assert.throws(() => escribir("funciones.json", { a: roto }), /disk says no/);
      } finally { e.fin(); }
      assert.deepEqual(fs.readdirSync(dir), ["funciones.json"], roto);
    }
    assert.equal(await fallos(), 4);
    // file fsync failed: the old content stays; only the folder's failed: the new one is already in place
    assert.deepEqual(JSON.parse(fs.readFileSync(join(dir, "funciones.json"), "utf8")), { a: "folder" });
  } finally { await s.close(); }
});

test("3: `nuevo` never replaces a file, and is durable", () => {
  const dir = nueva(), escribir = escribirMundo(dir, () => {}), antes = fallosSync.n, e = espiar();
  try {
    escribir("naturaleza.json", { a: 1 }, { nuevo: true });
    assert.throws(() => escribir("naturaleza.json", { a: 2 }, { nuevo: true }), /EEXIST/);
  } finally { e.fin(); }
  enOrden(e.pasos, "naturaleza.json", "link");
  assert.deepEqual(JSON.parse(fs.readFileSync(join(dir, "naturaleza.json"), "utf8")), { a: 1 });
  assert.deepEqual(fs.readdirSync(dir), ["naturaleza.json"]);
  assert.equal(fallosSync.n, antes);
});
