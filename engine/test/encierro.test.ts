// A10-M4B: a person, a thing or a place shut inside solid walls is not completable; with a gap in the wall it is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { objetos } from "../features/objetos/feature.ts";
import { probarMundo } from "../tools/probar-aventura.ts";

/** A world with a person, a thing and a place, each in its own 14 m square walled with 4 m blocks; `puerta` leaves a 1.2 m gap. */
function mundo(puerta: boolean): string {
  const d = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "encierro-"));
  for (const c of ["aventura/misiones", "aventura/pnj", "aventura/cosas", "entorno", "datos"]) mkdirSync(join(d, c), { recursive: true });
  const escribe = (f: string, v: unknown) => writeFileSync(join(d, f), JSON.stringify(v));
  const muros: string[] = [];
  const muro = (x0: number, z0: number, x1: number, z1: number) => muros.push(JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: objetos.version, op: "s", key: `o${muros.length + 1}`,
    value: { modelo: "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588", x: (x0 + x1) / 2, y: 0, z: (z0 + z1) / 2, solido: true, bx0: x0, by0: 0, bz0: z0, bx1: x1, by1: 4, bz1: z1 } }));
  for (const x of [30, 60, 90]) {
    muro(x - 7, -7, x - 6.5, 7); muro(x + 6.5, -7, x + 7, 7); muro(x - 7, 6.5, x + 7, 7);
    if (puerta) { muro(x - 7, -7, x - 0.6, -6.5); muro(x + 0.6, -7, x + 7, -6.5); } else muro(x - 7, -7, x + 7, -6.5);
  }
  writeFileSync(join(d, "datos/objetos.jsonl"), `${muros.join("\n")}\n`);
  const persona = (id: string, x: number, opciones: unknown[]) => escribe(`aventura/pnj/${id}.json`, { formato: "pnj@1", id, nombre: id, posicion: { x, z: 0 }, radio: 3,
    dialogo: { entradas: [{ nodo: "a" }], nodos: { a: { texto: "Yes?", opciones } } } });
  const ids = ["persona", "cosa", "sitio"];
  persona("guia", 3, ids.map((m) => ({ texto: `Take ${m}`, accion: { tipo: "dar_mision", mision: m } })));
  persona("preso", 30, [{ texto: "Bye.", accion: { tipo: "despedir" } }]);
  escribe("aventura/cosas/farol.json", { formato: "cosa@1", id: "farol", nombre: "Farol", aviso: "usar", posicion: { x: 60, z: 0 } });
  const pasos: Record<string, unknown> = { persona: { tipo: "habla_con", pnj: "preso" }, cosa: { tipo: "usa", cosa: "farol" }, sitio: { tipo: "llega_a", x: 90, z: 0, radio: 2, lugar: "patio" } };
  for (const id of ids) escribe(`aventura/misiones/${id}.json`, { formato: "mision@1", id, titulo: id, descripcion: id, pasos: [{ id: "uno", texto: "Go", ...pasos[id] as object }], recompensas: [], textos: { aceptada: "a", completada: "b" } });
  return d;
}

test("A10-M4B: walled in, the person, the thing and the place are not completable and say file, step and fix", { timeout: 120_000 }, async () => {
  const d = mundo(false);
  try {
    const i = await probarMundo(d, { topeMs: 90_000 });
    assert.equal(i.misiones.length, 3, JSON.stringify(i));
    for (const m of i.misiones) {
      assert.equal(m.veredicto, "atascada", JSON.stringify(m));
      assert.ok(m.porque!.includes("encerrado entre paredes") && m.porque!.includes(`aventura/misiones/${m.mision}.json: pasos[0] · arreglo: abre una puerta`), m.porque);
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("A10-M4B: with an open door in each wall the three are completed", { timeout: 120_000 }, async () => {
  const d = mundo(true);
  try {
    const i = await probarMundo(d, { topeMs: 90_000 });
    assert.deepEqual(i.misiones.map((m) => [m.mision, m.veredicto]).sort(), [["cosa", "completada"], ["persona", "completada"], ["sitio", "completada"]], JSON.stringify(i));
  } finally { rmSync(d, { recursive: true, force: true }); }
});
