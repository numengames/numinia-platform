// A05-M7: a cut half way through a world swap leaves, at the next start, a whole world — never empty or mixed.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CAMBIO_NOTA, cambiarPartes, recuperarCambio } from "../packages/server/src/mundo-zip.ts";
import { carpeta } from "./util/tmp.ts";

const PARTES = ["datos", "aventura", "entorno"];
const CUANDO = new Date(Date.UTC(2026, 11, 23, 12, 0, 0));
function mundo(traeNuevo = PARTES) {
  const raiz = carpeta("corte-"), nuevo = join(raiz, ".mundo-nuevo-x");
  for (const p of PARTES) { mkdirSync(join(raiz, p)); writeFileSync(join(raiz, p, "a.json"), `old ${p}`); }
  for (const p of traeNuevo) { mkdirSync(join(nuevo, p), { recursive: true }); writeFileSync(join(nuevo, p, "a.json"), `new ${p}`); }
  return { raiz, nuevo, cambios: PARTES.map((p) => ({ parte: p, nuevo: join(nuevo, p) })) };
}
const leer = (raiz: string) => PARTES.map((p) => existsSync(join(raiz, p)) ? readFileSync(join(raiz, p, "a.json"), "utf8") : "-").join("|");
const VIEJO = "old datos|old aventura|old entorno", NUEVO = "new datos|new aventura|new entorno";
/** Runs the swap and abandons it at step `n` (as a dead process would: nothing after it runs). False = it has fewer steps. */
async function cortar(raiz: string, cambios: { parte: string; nuevo: string }[], n: number): Promise<boolean> {
  let i = 0;
  return new Promise((ok, ko) => { void cambiarPartes(raiz, cambios, CUANDO, () => { if (i++ === n) { ok(true); return new Promise(() => {}); } return undefined; }).then(() => ok(false), ko); });
}
const foto = (d: string): string[] => readdirSync(d, { recursive: true }).map(String).sort().map((f) => { const s = statSync(join(d, f)); return `${f} ${s.ino} ${s.mtimeMs}`; });

test("corte after every step: the whole new world, said in the log; recovering twice gives the same", async () => {
  for (const trae of [PARTES, ["datos"]]) { // an @1 zip brings datos/ only: the new world has no other part
    const esperado = trae.length === 3 ? NUEVO : "new datos|-|-";
    let n = 0;
    for (;; n++) {
      const m = mundo(trae);
      if (!(await cortar(m.raiz, m.cambios, n))) break;
      const lineas: string[] = [];
      assert.equal(await recuperarCambio(m.raiz, (l) => lineas.push(l)), "nuevo");
      assert.equal(leer(m.raiz), esperado, `cut at step ${n}`);
      assert.equal(lineas.length, 1); assert.match(lineas[0], /mundo NUEVO/);
      for (const p of PARTES) assert.equal(readFileSync(join(m.raiz, `${p}.antes-20261223T120000Z`, "a.json"), "utf8"), `old ${p}`);
      const antes = foto(m.raiz);
      assert.equal(await recuperarCambio(m.raiz), null);
      assert.deepEqual(foto(m.raiz), antes);
    }
    assert.equal(n, 1 + 3 + trae.length, "the note plus every rename");
  }
});

test("a new part that is gone: the whole earlier world comes back, nothing deleted", async () => {
  for (let n = 0; n < 6; n++) { // cuts before the last new part is in place
    const m = mundo();
    await cortar(m.raiz, m.cambios, n);
    rmSync(join(m.nuevo, "entorno"), { recursive: true });
    const lineas: string[] = [];
    assert.equal(await recuperarCambio(m.raiz, (l) => lineas.push(l)), "anterior");
    assert.equal(leer(m.raiz), VIEJO, `cut at step ${n}`);
    assert.match(lineas[0], /mundo ANTERIOR/);
  }
});

test("a normal start touches nothing, earlier copies included; an unreadable note stops the start and keeps everything", async () => {
  const m = mundo();
  await cambiarPartes(m.raiz, m.cambios, CUANDO);
  const antes = foto(m.raiz), lineas: string[] = [];
  assert.equal(await recuperarCambio(m.raiz, (l) => lineas.push(l)), null);
  assert.deepEqual(foto(m.raiz), antes); assert.deepEqual(lineas, []);
  writeFileSync(join(m.raiz, CAMBIO_NOTA), "{half");
  const conNota = foto(m.raiz);
  await assert.rejects(recuperarCambio(m.raiz), /no toco nada/);
  assert.deepEqual(foto(m.raiz), conNota);
});

test("a swap that fails and is undone leaves no note", async () => {
  const m = mundo();
  let i = 0;
  await assert.rejects(cambiarPartes(m.raiz, m.cambios, CUANDO, () => { if (i++ === 3) throw new Error("disk says no"); }), /disk says no/);
  assert.equal(leer(m.raiz), VIEJO);
  assert.ok(!existsSync(join(m.raiz, CAMBIO_NOTA)));
});
