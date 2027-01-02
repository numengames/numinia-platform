// Windows refuses the fsync of a folder with EPERM: importing a world zip (and every swap of a world's parts) must not
// fail for it. Only what duradero.ts syncDir tolerates is tolerated; a failed fsync of a FILE still fails.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { test, type TestContext } from "node:test";
import { exportarMundo, CAMBIO_NOTA, cambiarPartes } from "../packages/server/src/mundo-zip.ts";
import { importar } from "../packages/server/src/mundo-cli.ts";

const real = fsp.open;
/** Makes the fsync of every folder (or of every file) fail with `code`; counts the refusals. */
function rechazar(t: TestContext, que: "carpeta" | "fichero", code: string) {
  const n = { veces: 0 };
  t.mock.method(fsp, "open", async (p: any, f: any, m: any) => {
    const h = await real(p, f, m);
    if ((await h.stat()).isDirectory() === (que === "carpeta")) h.sync = async () => { n.veces++; throw Object.assign(new Error(`${code}: operation not permitted, fsync`), { code }); };
    return h;
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  return n;
}

const tmp = () => mkdtempSync(join(tmpdir(), "fsync-"));
function mundo() {
  const raiz = tmp(), nuevo = join(raiz, ".mundo-nuevo-x");
  for (const [dir, texto] of [[join(raiz, "datos"), "old"], [join(nuevo, "datos"), "new"]]) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "a.json"), texto); }
  return { raiz, cambios: [{ parte: "datos", nuevo: join(nuevo, "datos") }] };
}

test("importar a world zip where folders cannot be fsynced (Windows: EPERM)", async (t) => {
  const datos = tmp(), trozos: Buffer[] = [];
  writeFileSync(join(datos, "cosas.json"), "{}\n");
  await exportarMundo(new Writable({ write(c, _e, cb) { trozos.push(c); cb(); } }), { datos, subidas: null, aventura: null, entorno: null }, { build: "test", commit: null, imagen: null });
  const n = rechazar(t, "carpeta", "EPERM"), raiz = tmp(), dicho: string[] = [];
  const codigo = await importar(Readable.from([Buffer.concat(trozos)]), raiz, { out: new Writable({ write(_c, _e, cb) { cb(); } }), err: (l) => dicho.push(l) });
  assert.equal(codigo, 0, dicho.join("\n"));
  assert.ok(n.veces > 0, "the folder fsync was tried");
  assert.equal(readFileSync(join(raiz, "datos", "cosas.json"), "utf8"), "{}\n");
  assert.ok(!existsSync(join(raiz, CAMBIO_NOTA)));
});

test("a world swap: a folder EPERM is tolerated, a folder EIO and a file EPERM are not", async (t) => {
  for (const [que, code, pasa] of [["carpeta", "EPERM", true], ["carpeta", "EIO", false], ["fichero", "EPERM", false]] as const) {
    await t.test(`${que} ${code}`, async (s) => {
      const m = mundo();
      rechazar(s, que, code);
      if (pasa) await cambiarPartes(m.raiz, m.cambios);
      else await assert.rejects(cambiarPartes(m.raiz, m.cambios), { code });
      assert.equal(readFileSync(join(m.raiz, "datos", "a.json"), "utf8"), pasa ? "new" : "old");
    });
  }
});
