// A10-M4B: the one-file program knows the house library's models: its checker, run from an empty folder, takes and refuses
// the same sequences as the checker in the repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { empaquetarPrograma } from "../tools/empaquetar-puente.mjs";

const BLOQUE = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588";

test("A10-M4B: a sequence naming a house model passes in the program as in the repository; an invented one does not", { timeout: 60_000 }, async () => {
  const d = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "programa-"));
  try {
    const programa = join(d, "vacia", "numinia-mundo.mjs"), aventura = join(d, "mundo", "aventura");
    await empaquetarPrograma({ salida: programa });
    mkdirSync(join(aventura, "secuencias"), { recursive: true });
    const comprobar = (modelo: string) => {
      writeFileSync(join(aventura, "secuencias", "alas.json"), JSON.stringify({ formato: "secuencia@1", id: "alas", duracion: 5, pistas: [{ tipo: "muestra", modelo, x: 1, z: 1 }] }));
      return [[programa, "--comprobar"], [resolve("tools/aventura.ts")]].map((orden) => spawnSync(process.execPath, [...orden, aventura], { cwd: join(d, "vacia"), env: {}, encoding: "utf8", timeout: 20_000 }));
    };
    for (const r of comprobar(BLOQUE)) assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const r of comprobar("ab".repeat(32))) { assert.equal(r.status, 1, r.stdout + r.stderr); assert.match(r.stdout, /no tiene ningún \.glb con ese sha256/); }
  } finally { rmSync(d, { recursive: true, force: true }); }
});
