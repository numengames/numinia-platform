// A10-M5: a scripted player, no model, plays an adventure on the real server and says where it gets stuck.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codigo, probarMundo, texto } from "../tools/probar-aventura.ts";

/** An adventure of three quests, offered by one person: a sound one, one with an impossible place, one behind a written answer. */
function aventura(): string {
  const d = mkdtempSync(join(tmpdir(), "a10m5-"));
  mkdirSync(join(d, "misiones"));
  mkdirSync(join(d, "pnj"));
  const llega = (id: string, x: number) => ({ id, tipo: "llega_a", texto: "Go", x, z: 4, radio: 2, lugar: id });
  const mision = (id: string, pasos: unknown[]) => writeFileSync(join(d, "misiones", `${id}.json`), JSON.stringify({ formato: "mision@1", id, titulo: id, descripcion: id, pasos, recompensas: [], textos: { aceptada: "a", completada: "b" } }));
  mision("sana", [llega("cerca", 6), { id: "volver", tipo: "habla_con", texto: "Talk", pnj: "guia" }]);
  mision("rota", [llega("cerca", 6), { id: "cable", tipo: "hace", texto: "Press", accion: "dispara_cable", disparador: "no-hay" }]);
  mision("escrita", [llega("cerca", 6)]);
  const da = (m: string) => ({ texto: `Take ${m}`, accion: { tipo: "dar_mision", mision: m } });
  writeFileSync(join(d, "pnj", "guia.json"), JSON.stringify({
    formato: "pnj@1", id: "guia", nombre: "Guide", oficio: "Guide", descripcion: "Guide", apariencia: { modelo: "c".repeat(64), escala: 1 }, posicion: { x: 3, z: 3 }, giro: 0, radio: 3,
    dialogo: { entradas: [{ nodo: "hola" }], nodos: { hola: { texto: "Hello", opciones: [da("sana"), da("rota"), { ...da("escrita"), responde: "palabra" }] } } },
  }));
  return d;
}

test("A10-M5: a sound adventure is completed, a broken step is named with its reason, a written answer is not checkable", { timeout: 120_000 }, async () => {
  const d = aventura();
  try {
    const i = await probarMundo(d, { topeMs: 60_000 });
    const de = Object.fromEntries(i.misiones.map((m) => [m.mision, m]));
    // 1: the server's verdict, the steps, the calls spent, as data and as text
    assert.equal(de.sana.veredicto, "completada", JSON.stringify(de.sana));
    assert.deepEqual(de.sana.pasos.map((p) => p.estado), ["hecho", "hecho"]);
    assert.ok(de.sana.llamadas > 0 && i.llamadas >= de.sana.llamadas);
    assert.match(texto(i), /COMPLETADA {2}sana {2}2\/2 pasos, \d+ llamadas/);
    // 2: the impossible step, and why
    assert.equal(de.rota.veredicto, "atascada", JSON.stringify(de.rota));
    assert.deepEqual(de.rota.atasco, { paso: 2, id: "cable" });
    assert.match(de.rota.porque!, /no existe el cable «no-hay»/);
    // 3: what a script cannot do is neither a pass nor a failure
    assert.equal(de.escrita.veredicto, "no_comprobable", JSON.stringify(de.escrita));
    assert.equal(codigo([i]), 1);
    assert.equal(codigo([{ ...i, misiones: [de.sana, de.escrita] }]), 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("A10-M5: the time limit ends the run, nothing is passed by default and no process is left", { timeout: 60_000 }, async () => {
  const d = aventura();
  const hijos = () => process.getActiveResourcesInfo().filter((r) => r === "ProcessWrap").length;
  try {
    const t0 = Date.now();
    const i = await probarMundo(d, { topeMs: 800 });
    assert.ok(Date.now() - t0 < 15_000);
    assert.equal(i.topeAgotado, true, JSON.stringify(i));
    assert.ok(i.misiones.some((m) => m.porque === "tope de tiempo agotado"));
    assert.ok(i.misiones.every((m) => m.veredicto !== "completada" || m.pasos.every((p) => p.estado === "hecho")));
    await new Promise((ok) => setTimeout(ok, 200));
    assert.equal(hijos(), 0);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
