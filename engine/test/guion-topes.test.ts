// What a world script leaves behind counts too: queued work, buffers outside the heap, log lines and emits, and restarts in a row.
import { cpSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearEjecutorApps } from "../packages/server/src/apps-ejecutar.ts";
import { leerApps } from "../packages/server/src/apps.ts";
import { Guion, GUION_EMITIR_S, GUION_PAUSA_MAX_MS, GUION_REGISTRO_S } from "../packages/server/src/guion.ts";
import { carpeta } from "./util/tmp.ts";

const nuevo = (op = {}) => new Guion({ topeMs: 150, topeCargaMs: 3000, ...op });

/** The example app with another script, run the way the server runs it, with the published caps. */
async function conApp(codigo: string) {
  const raiz = carpeta("guion-topes-");
  cpSync("plantillas/apps/bloque-giratorio", join(raiz, "bloque-giratorio"), { recursive: true });
  writeFileSync(join(raiz, "bloque-giratorio", "main.ts"), codigo);
  const registro: string[] = [], emitidos: string[] = [];
  const ej = crearEjecutorApps({ apps: leerApps(raiz).apps, log: (l) => registro.push(l), alEmitir: (_id, n) => emitidos.push(n), vigilar: false });
  await ej.arrancar();
  return { ej, registro, emitidos, lanzar: (n: string) => ej.lanzar("bloque-giratorio", n), estado: () => ej.estadoDe("bloque-giratorio")! };
}

test("work queued after the answer is cut, in a call and at load, and the admin reads why", async () => {
  const sinFin = "const f = () => { for (let i = 0; i < 1e4; i++); return Promise.resolve().then(f); };";
  const a = await conApp(`${sinFin} app.on("cola", () => { f(); return 1; }); app.on("ok", () => 2);`);
  const r = await a.lanzar("cola");
  assert.ok(!r.ok && r.motivo === "cpu", JSON.stringify(r));
  assert.equal(a.estado().estado, "cortada");
  assert.match(a.estado().informes.at(-1)!.detalle, /over 50 ms in «cola»/);
  assert.ok(a.registro.some((l) => /cortado por pasarse de CPU/.test(l)));
  const otra = await a.lanzar("ok");
  assert.ok(otra.ok && otra.valor === 2, "a fresh worker answers");
  a.ej.parar();
  const g = nuevo({ topeCargaMs: 200 });
  const c = await g.cargar(`${sinFin} f();`);
  assert.ok(!c.ok && c.motivo === "cpu", JSON.stringify(c));
  g.cerrar();
});

test("short queued work runs before the answer leaves, and calls sent together keep their own answers", async () => {
  const emitidos: unknown[] = [];
  const g = nuevo({ alEmitir: (_n: string, d: unknown) => emitidos.push(d) });
  await g.cargar(`app.on("v", (n) => { Promise.resolve().then(() => app.emit("tarde", n)); return n * 2; })`);
  const rs = await Promise.all([1, 2, 3].map((n) => g.lanzar("v", n)));
  assert.deepEqual(rs.map((r) => r.ok && r.valor), [2, 4, 6]);
  assert.deepEqual(emitidos, [1, 2, 3]);
  g.cerrar();
});

test("200 MB held in buffers is cut and explained; the same amount used and let go is not", async () => {
  const a = await conApp(`const guarda = [];
    app.on("retiene", () => { for (let i = 0; i < 200; i++) guarda.push(new Uint8Array(1e6)); return 1; });`);
  const r = await a.lanzar("retiene");
  assert.ok(!r.ok && r.motivo === "memoria", JSON.stringify(r));
  assert.match(a.estado().informes.at(-1)!.detalle, /MB .*buffers/);
  a.ej.parar();
  const g = nuevo({ topeMs: 5000 });
  await g.cargar(`app.on("usa", () => { let s = 0; for (let i = 0; i < 400; i++) s += new Uint8Array(1e6).fill(1)[5]; return s; })`);
  for (let i = 0; i < 3; i++) { const u = await g.lanzar("usa"); assert.ok(u.ok && u.valor === 400, JSON.stringify(u)); }
  assert.equal(g.cortes.memoria, 0);
  g.cerrar();
});

test("2,000 log lines and 2,000 emits in one call are trimmed to the cap, counted and explained; the script lives", async () => {
  const a = await conApp(`app.on("habla", () => { for (let i = 0; i < 2000; i++) { app.log("linea", i); app.emit("e", i); } return 1; });
    app.on("grande", () => { app.emit("g", "x".repeat(20000)); return 1; });`);
  const r = await a.lanzar("habla");
  assert.ok(r.ok, JSON.stringify(r));
  const lineas = a.registro.filter((l) => /\] linea \d/.test(l)).length;
  // Twice the cap at most: the call may straddle two one-second windows.
  assert.ok(lineas >= GUION_REGISTRO_S && lineas <= 2 * GUION_REGISTRO_S, `${lineas} lines`);
  assert.ok(a.emitidos.length >= GUION_EMITIR_S && a.emitidos.length <= 2 * GUION_EMITIR_S, `${a.emitidos.length} emits`);
  const e = a.estado();
  assert.equal(e.estado, "viva");
  assert.deepEqual(e.recortes, { registro: 2000 - lineas, emitir: 2000 - a.emitidos.length, grandes: 0 });
  assert.equal(e.informes.at(-1)!.motivo, "recorte");
  assert.ok(a.registro.some((l) => /salida recortada por pasarse de su tope/.test(l)));
  a.ej.parar();
});

test("after several cuts in a row each restart waits longer, up to a cap; a calm stretch or new code clears it", async () => {
  let t = 0;
  const informes: string[] = [];
  const g = nuevo({ topeMs: 20, reloj: () => t, alInforme: (_m: string, d: string) => informes.push(d) });
  const codigo = `app.on("bucle", () => { for (;;); }); app.on("ok", () => 1);`;
  await g.cargar(codigo);
  const pausas: number[] = [];
  for (let i = 0; i < 10; i++) {
    const r = await g.lanzar("bucle");
    assert.ok(!r.ok && r.motivo === "cpu", JSON.stringify(r));
    let pausa = 0;
    for (;;) { // the clock moves by hand, so a wait is read, not waited for
      const p = await g.lanzar("ok");
      if (p.ok) break;
      assert.equal(p.motivo, "espera");
      const s = Number(/(\d+) s left/.exec(p.detalle)![1]); pausa += s; t += s * 1000;
    }
    pausas.push(pausa);
  }
  assert.deepEqual(pausas, [0, 0, 1, 2, 4, 8, 16, 32, 60, 60]);
  assert.equal(g.cortes.cpu, 10, "asking during the pause starts nothing");
  assert.match(informes.at(-1)!, /10 cuts in a row: it waits 60 s/);
  await g.lanzar("bucle");
  assert.equal((await g.cargar(codigo)).ok, true, "an admin's edit does not wait");
  assert.equal((await g.lanzar("ok")).ok, true);
  await g.lanzar("bucle"); await g.lanzar("bucle"); await g.lanzar("bucle");
  t += 1000 + GUION_PAUSA_MAX_MS + 1;
  await g.lanzar("bucle");
  assert.equal((await g.lanzar("ok")).ok, true, "a calm minute starts the count again");
  g.cerrar();
});
