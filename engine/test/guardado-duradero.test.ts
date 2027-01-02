// What is uploaded, the sessions and the book survive a power cut: write, fsync, rename, fsync the folder before the
// 201; appended files are fsynced by batch; a failed save is counted and leaves nothing behind; nothing is synchronous.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { readdirSync } from "node:fs";
import { basename } from "node:path";
import { startServer } from "../packages/server/src/server.ts";
import { signer } from "../packages/server/src/secret.ts";
import { emitir, today } from "../packages/instance/src/identidad.ts";
import { Sesiones } from "../packages/server/src/sesiones.ts";
import { crearLibro } from "../packages/server/src/eventos.ts";
import { sha } from "./util/base.ts";
import { carpeta as tmp } from "./util/tmp.ts";

const SECRETO = "una-clave-de-prueba-larga";
const BILLETE = emitir(signer(SECRETO), "abcdefgh2345", today());
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const real = { open: fsp.open, writeFile: fsp.writeFile, rename: fsp.rename, appendFile: fsp.appendFile };

/** Record the disk calls in order. `dir` names the watched folder; `falla` makes its fsync fail. */
function espiar(t: TestContext, dir: string) {
  const pasos: string[] = [];
  const estado = { falla: false };
  const nombre = (p: unknown) => (String(p) === dir ? "carpeta" : basename(String(p)).replace(/^\.subiendo-.*/, "tmp").replace(/^[0-9a-f]{64}/, "hash").replace(/-\d{4}-\d\d-\d\d/, ""));
  t.mock.method(fsp, "writeFile", async (p: any, d: any, o: any) => { if (String(p).startsWith(dir)) pasos.push(`write ${nombre(p)}${o?.flush ? " +fsync" : ""}`); return real.writeFile(p, d, o); });
  t.mock.method(fsp, "appendFile", async (p: any, d: any, o: any) => { if (String(p).startsWith(dir)) pasos.push(`append ${nombre(p)}${o?.flush ? " +fsync" : ""}`); return real.appendFile(p, d, o); });
  t.mock.method(fsp, "rename", async (a: any, b: any) => { if (String(b).startsWith(dir)) pasos.push(`rename ${nombre(b)}`); return real.rename(a, b); });
  t.mock.method(fsp, "open", async (p: any, f: any, m: any) => {
    const h = await real.open(p, f, m);
    if (String(p).startsWith(dir)) {
      const sync = h.sync.bind(h);
      h.sync = async () => { pasos.push(`fsync ${nombre(p)}`); if (estado.falla) throw Object.assign(new Error("disco"), { code: "EIO" }); return sync(); };
    }
    return h;
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  return { pasos, estado };
}

async function servidor(t: TestContext) {
  const dir = tmp("duradero-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, sampleMs: 60_000, secret: SECRETO, construir: "todos", subidas: dir, features: [], log: () => {} });
  t.after(() => srv.close());
  const subir = (b: Uint8Array) => fetch(`http://127.0.0.1:${srv.port}/a/${sha(b)}.png`, { method: "PUT", body: b as BodyInit, headers: { authorization: `Bearer ${BILLETE}` } });
  return { srv, dir, subir };
}

test("1 · an upload answers 201 only after write, fsync, rename and folder fsync", async (t) => {
  const { srv, dir, subir } = await servidor(t);
  const { pasos } = espiar(t, dir);
  assert.equal((await subir(PNG)).status, 201);
  pasos.push("201");
  assert.deepEqual(pasos, ["write tmp +fsync", "rename hash.png", "fsync carpeta", "append subidas.jsonl", "201"]);
  pasos.length = 0;
  await srv.close(); // the record of who uploaded is fsynced with its group (every second, and on close)
  assert.deepEqual(pasos, ["fsync subidas.jsonl", "fsync carpeta"]);
});

test("2 · sessions fsync once per batch; uploads record and book fsync in a group, not per line", async (t) => {
  const dir = tmp("grupo-");
  const { pasos } = espiar(t, dir);
  const s = new Sesiones({ dir });
  s.abrir(1);
  s.informe(1, { k: "entrada", clase: "movil" }); s.informe(1, { k: "pulso", cuadros: 1 });
  await s.vaciar();
  assert.equal(pasos.filter((p) => p.startsWith("append")).join(), "append sesiones.jsonl +fsync");
  assert.ok(pasos.includes("fsync carpeta"), "a new day file is in the folder");

  pasos.length = 0;
  const libro = crearLibro(dir);
  for (let i = 0; i < 3; i++) assert.ok(libro.registrar("persona.cae"));
  assert.deepEqual(pasos, [], "no fsync per line");
  await libro.forzar!();
  assert.deepEqual(pasos, ["fsync eventos.jsonl", "fsync carpeta"]);
  pasos.length = 0;
  await libro.forzar!();
  assert.deepEqual(pasos, [], "nothing new, nothing done");

});

test("3 · a failed save answers an error, is counted and leaves no file", async (t) => {
  const { srv, dir, subir } = await servidor(t);
  const { estado } = espiar(t, dir);
  estado.falla = true;
  assert.equal((await subir(PNG)).status, 500);
  assert.deepEqual(readdirSync(dir), []);
  assert.equal(srv.metrics().guardado.fallos, 1);
  const prom = await (await fetch(`http://127.0.0.1:${srv.port}/metrics.prom`)).text();
  assert.match(prom, /^numinia_save_failures_total 1$/m);
  estado.falla = false;
  assert.equal((await subir(PNG)).status, 201, "the same file can be sent again");
});

test("4 · a slow disk does not stop the tick, and a twin upload waits for the first", async (t) => {
  const { srv, subir } = await servidor(t);
  t.mock.method(fsp, "rename", async (a: any, b: any) => { await new Promise((ok) => setTimeout(ok, 500)); return real.rename(a, b); });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  const antes = srv.inst.sim.tick;
  let primera = 0;
  const a = subir(PNG).then((r) => { primera = r.status; return r; });
  await new Promise((ok) => setTimeout(ok, 100));
  const b = await subir(PNG);
  assert.equal(b.status, 200);
  assert.equal((await a).status, 201);
  assert.equal(primera, 201);
  const ticks = srv.inst.sim.tick - antes;
  t.diagnostic(`${ticks} ticks during a 500 ms write`);
  assert.ok(ticks >= 7, `${ticks} ticks`);
});
