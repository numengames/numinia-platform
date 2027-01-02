// The rest of what cannot be made again: seeded and uploaded worlds, imported apps and assets, the gatekeeper's counters.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { copiarDuraderoSync, forzarArbol, forzarArbolSync } from "../packages/server/src/duradero.ts";
import { carpetaMundo, sembrar } from "../packages/server/src/mundo-carpeta.ts";
import { medidas } from "../packages/server/src/portero-medidas.ts";
import { importarHyp } from "../packages/server/src/importar-hyp.ts";
import { exportarMundo, importarMundo } from "../packages/server/src/mundo-zip.ts";
import { carpeta as carpetaTemporal } from "./util/tmp.ts";

const carpeta = () => carpetaTemporal("resto-");
function restaurar(t: TestContext) {
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
}
/** The paths handed to fsync, synchronous or not. */
function fsyncs(t: TestContext): string[] {
  const vistos: string[] = [], abiertos = new Map<number, string>();
  const { openSync, fsyncSync } = fs, open = fsp.open;
  t.mock.method(fs, "openSync", (p: any, ...r: any[]) => { const fd = (openSync as any)(p, ...r); abiertos.set(fd, String(p)); return fd; });
  t.mock.method(fs, "fsyncSync", (fd: number) => { vistos.push(abiertos.get(fd)!); return fsyncSync(fd); });
  t.mock.method(fsp, "open", async (p: any, ...r: any[]) => {
    const h = await (open as any)(p, ...r), sync = h.sync.bind(h);
    h.sync = () => { vistos.push(String(p)); return sync(); };
    return h;
  });
  restaurar(t);
  return vistos;
}
function arbol(): string {
  const d = carpeta();
  fs.mkdirSync(join(d, "sub"));
  fs.writeFileSync(join(d, "a"), "1"); fs.writeFileSync(join(d, "sub", "b"), "2");
  return d;
}

test("a folder is forced to disk whole: every file and every folder, sync and async", async (t) => {
  const d = arbol(), vistos = fsyncs(t);
  const todo = [d, join(d, "a"), join(d, "sub"), join(d, "sub", "b")];
  forzarArbolSync(d);
  assert.deepEqual([...vistos].sort(), todo);
  vistos.length = 0;
  await forzarArbol(d);
  assert.deepEqual([...vistos].sort(), todo);
});

test("an asset copy cut halfway leaves nothing that would pass for the file", (t) => {
  const d = carpeta(), origen = join(d, "origen"), destino = join(d, "destino");
  fs.writeFileSync(origen, "entero");
  t.mock.method(fs, "copyFileSync", (_o: string, p: string) => { fs.writeFileSync(p, "ent"); throw new Error("ENOSPC simulado"); });
  restaurar(t);
  assert.throws(() => copiarDuraderoSync(origen, destino), /ENOSPC/);
  assert.deepEqual(fs.readdirSync(d), ["origen"]);
});

test("a new world's folders are on disk before they take their name", (t) => {
  const base = carpeta(), taller = join(base, "taller"), c = carpetaMundo(join(base, "mundo"));
  for (const p of ["aventura", "entorno"]) { fs.mkdirSync(join(taller, p), { recursive: true }); fs.writeFileSync(join(taller, p, "x.json"), "{}"); }
  const vistos = fsyncs(t);
  sembrar(c, () => {}, join(base, "no-hay"), taller);
  for (const p of ["aventura", "entorno"]) assert.ok(vistos.some((v) => v.includes(`.${p}-nueva-`) && v.endsWith("x.json")), p);
  assert.ok(vistos.includes(c.raiz));
});

test("the gatekeeper's counters are forced to disk on close", (t) => {
  const d = carpeta(), archivo = join(d, "m.json"), vistos = fsyncs(t);
  const m = medidas(archivo);
  m.registrar("despertar", "alfa");
  m.cerrar();
  assert.deepEqual(vistos, [`${archivo}.tmp`, d]);
  assert.deepEqual(fs.readdirSync(d), ["m.json"]);
});

test("an uploaded world is on disk, every file and folder of it, when the import resolves", async (t) => {
  const base = carpeta(), datos = join(base, "datos"), zip = join(base, "m.zip"), destino = join(base, "nuevo");
  fs.mkdirSync(datos);
  fs.writeFileSync(join(datos, "misiones.jsonl"), "");
  const w = fs.createWriteStream(zip);
  await exportarMundo(w, { datos, subidas: join(datos, "activos"), aventura: null, entorno: null }, { build: "x", commit: "x", imagen: "x" });
  await new Promise<void>((ok) => w.end(ok));
  const vistos = fsyncs(t);
  await importarMundo(zip, destino);
  for (const p of [destino, join(destino, "datos"), join(destino, "datos", "misiones.jsonl")]) assert.ok(vistos.includes(p), p);
});

test("an imported app is on disk before it takes its name, and its name too", (t) => {
  const base = carpeta(), hyp = join(base, "a.hyp"), apps = join(base, "apps");
  const cab = Buffer.from(JSON.stringify({ blueprint: { name: "Silla" }, assets: [] })), n = Buffer.alloc(4);
  n.writeUInt32LE(cab.length);
  fs.writeFileSync(hyp, Buffer.concat([n, cab]));
  const vistos = fsyncs(t);
  importarHyp({ hyp, destino: apps, licencia: "CC0-1.0" });
  assert.ok(vistos.some((v) => v.includes(".silla-nueva-") && v.endsWith("app.json")));
  assert.ok(vistos.includes(apps));
});
