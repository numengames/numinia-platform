// MENOR-2 (limits.json `restore_check_block_ms_10000_objects`): checking a restored world of 10 000 objects and 2 000 people must not hold the
// event loop for as long as a tick. Two things are judged, neither by wall-clock time: the check hands the thread back at least once
// per 500 entries (counted), and its longest step costs less than a tick's worth of thread CPU (in calibrated units, util/coste.ts).
//
// Where the time goes: the longest step is the JSON.parse of the snapshot file (3.8 MB; about 16 ms idle), which cannot be cut;
// reading the file and folding it are steps of their own, the other steps (500 entries each) take 2-8 ms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileStorage } from "../packages/server/src/datos.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import chat from "../features/chat/server.ts";
import { calibracion, cpuMs } from "./util/coste.ts";

const OBJETOS = 10000, PERSONAS = 2000, PASADAS = 5;
const PASO_MAX = 50; // CPU units (util/coste.ts) for the longest step; on the dev PC, idle, one unit is about 1 ms and a tick is 50
const TRAMO_MAX = 500; // entries per slice the check promises (datos.ts TRAMO)

/** A restored world of OBJETOS objects and PERSONAS people on disk, with the data version the pieces ask for. */
function montar(dir: string) {
  const state: [string, unknown][] = [], store: [string, unknown][] = [];
  for (let i = 0; i < OBJETOS; i++) {
    const id = `o${i}`;
    state.push([id, { value: { modelo: "bloque", x: i % 100, y: 0, z: Math.floor(i / 100), rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, nombre: `objeto ${i}`, decorado: false, fijado: false, animar: true, tipo: "modelo", ext: "glb", oculto: false, volumen: 1, solido: false, colision: "ninguna" } }]);
    store.push([`a:${id}`, { autor: `persona${i % PERSONAS}`, nombre: `Persona ${i % PERSONAS}`, cuando: "2000-01-01T00:00:00.000Z" }], [`s:${id}`, 0]);
  }
  for (let p = 0; p < PERSONAS; p++) store.push([`e:persona${p}`, { dia: "2000-01-01", n: 1 }]);
  store.push(["siguiente", OBJETOS]);
  const partes = [chat, crearObjetos()];
  // the data's version is the one the pieces ask for: read it from the first refusal (version steps), as the real restore sees it
  let version = 1;
  for (let intento = 0; intento < 3; intento++) {
    writeFileSync(join(dir, "objetos.json"), JSON.stringify({ version, state, store }));
    const r = new FileStorage(dir).preparar(partes);
    if (r.ok) break;
    const m = /→ (\d+)\)/.exec(r.issues[0].message);
    assert.ok(m, `the check refused for another reason: ${JSON.stringify(r.issues)}`);
    version = Number(m[1]);
  }
  return partes;
}

function conMundo(fn: (dir: string, partes: ReturnType<typeof montar>) => Promise<void>) {
  return async () => {
    const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "bloqueo-"));
    try { await fn(dir, montar(dir)); } finally { rmSync(dir, { recursive: true, force: true }); }
  };
}

test("the snapshot file is read, parsed and folded in three different steps (no clock)", async (t) => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "bloqueo-pasos-"));
  try {
    const pieza = crearObjetos(), pasos: string[] = [];
    const parse = JSON.parse;
    writeFileSync(join(dir, "objetos.json"), JSON.stringify({ version: 1, state: [], store: [["siguiente", 0]] }));
    t.mock.method(JSON, "parse", (texto: string) => { if (texto.includes("siguiente")) pasos.push("parse"); return parse(texto); });
    await new FileStorage(dir).prepararPorTramos([pieza], () => { pasos.push("turn"); return Promise.resolve(); });
    const i = pasos.indexOf("parse");
    assert.ok(i > 0 && pasos[i - 1] === "turn", `no hand-back between reading the file and parsing it: ${pasos.join(" ")}`);
    assert.equal(pasos[i + 1], "turn", `no hand-back between parsing and folding: ${pasos.join(" ")}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the check hands the thread back at least once per 500 entries (counted, no clock)", conMundo(async (dir, partes) => {
  // Deterministic: the number of hand-backs only depends on the data. A larger slice means fewer hand-backs, so it fails the same on any machine.
  let cedidas = 0;
  const r = await new FileStorage(dir).prepararPorTramos(partes, () => { cedidas++; return Promise.resolve(); });
  assert.ok(r.ok, "the world is accepted");
  assert.ok(cedidas >= OBJETOS / TRAMO_MAX, `${cedidas} hand-backs for ${OBJETOS} entries: a slice holds more than ${TRAMO_MAX} entries`);
  // and the REAL default hand-back (no argument: the `ceder` default of prepararPorTramos, not a callback of this test) gives the loop a
  // turn each time: an immediate chain must advance at least once per hand-back (`cedidas` is the number of steps counted above)
  let vueltas = 0, vivo = true;
  const girar = (): void => { vueltas++; if (vivo) setImmediate(girar); };
  setImmediate(girar);
  const r2 = await new FileStorage(dir).prepararPorTramos(partes);
  vivo = false;
  assert.ok(r2.ok, "the world is accepted again");
  assert.ok(vueltas >= cedidas, `the loop got ${vueltas} turns for ${cedidas} hand-backs of the default \`ceder\``);
}));

test("the longest step of the check costs the thread less than a tick of CPU (thread CPU time, without the time descheduled)", conMundo(async (dir, partes) => {
  // The clock is this thread's CPU time (a step the OS descheduled for 80 ms still costs its real work), in units of a loop calibrated
  // by this same process (util/coste.ts), so a machine whose cores run slower moves both sides.
  const cpu = cpuMs;
  const correr = async (): Promise<{ max: number; pasos: number }> => {
    let max = 0, pasos = 0, t0 = cpu();
    const ceder = (): Promise<void> => { max = Math.max(max, cpu() - t0); pasos++; return new Promise<void>((ok) => setImmediate(() => { t0 = cpu(); ok(); })); };
    const r = await new FileStorage(dir).prepararPorTramos(partes, ceder);
    max = Math.max(max, cpu() - t0); // the last step, after the final hand-back
    assert.ok(r.ok, "the world is accepted");
    return { max, pasos };
  };
  await correr(); // warm-up
  const res: number[] = [];
  for (let i = 0; i < PASADAS; i++) {
    const antes = calibracion(), { max } = await correr();
    res.push(max / ((antes + calibracion()) / 2));
  }
  const mediana = [...res].sort((a, b) => a - b)[Math.floor(PASADAS / 2)];
  console.log(`restore check CPU per longest step ${res.map((x) => x.toFixed(1)).join(" ")} units, median ${mediana.toFixed(1)}`);
  assert.ok(mediana < PASO_MAX, `the median longest step costs ${mediana.toFixed(1)} CPU units (max ${PASO_MAX}): cut that step into slices`);
}));
